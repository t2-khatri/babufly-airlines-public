import {test} from "node:test";
import assert from "node:assert/strict";
import {authenticate} from "../src/auth.ts";
const team="https://example.cloudflareaccess.com", aud="test-audience", env={ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud};
const key=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const jwk={...await crypto.subtle.exportKey("jwk",key.publicKey),kid:"test",alg:"RS256"};
const to64=x=>Buffer.from(x).toString("base64url");
const time=Math.floor(Date.now()/1000);
const payload={iss:team,aud:[aud],sub:"tester",email:"tester@example.test",iat:time,exp:time+600};
const token=async(p=payload)=>{const body=to64(JSON.stringify({alg:"RS256",kid:"test"}))+"."+to64(JSON.stringify(p));return body+"."+to64(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key.privateKey,new TextEncoder().encode(body)));};
const req=t=>new Request("https://example.com/api/me",{headers:t?{"Cf-Access-Jwt-Assertion":t}:{"oai-authenticated-user-id":"fake","oai-authenticated-user-email":"fake@example.test"}});
test("Access auth fails closed and validates signature, audience, expiry and subject",async()=>{
 const old=globalThis.fetch;globalThis.fetch=async url=>{assert.equal(url,team+"/cdn-cgi/access/certs");return Response.json({keys:[jwk]})};
 try{
  assert.equal(await authenticate(req(),env),null);
  assert.equal(await authenticate(req(await token()),{}),null);
  const good=await token();const user=await authenticate(req(good),env);
  assert.equal(user.displayName,payload.email);assert.equal(user.userId.length,64);
  assert.equal(await authenticate(req(await token({...payload,aud:["other"]})),env),null);
  assert.equal(await authenticate(req(await token({...payload,exp:time-1})),env),null);
  assert.equal(await authenticate(req(await token({...payload,iss:"https://wrong.cloudflareaccess.com"})),env),null);
  const arr=good.split(".");arr[1]=to64(JSON.stringify({...payload,sub:"forged"}));assert.equal(await authenticate(req(arr.join(".")),env),null);
  const other=await authenticate(req(await token({...payload,sub:"second"})),env);assert.notEqual(other.userId,user.userId);
 }finally{globalThis.fetch=old;}
});
