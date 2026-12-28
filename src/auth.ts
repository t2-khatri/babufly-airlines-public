import type { Env, Identity } from "./types";
const decoder=new TextDecoder();
const decode=(part:string)=>Uint8Array.from(atob(part.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(part.length/4)*4,"=")),c=>c.charCodeAt(0));
const parse=(part:string)=>JSON.parse(decoder.decode(decode(part)));
let cached: {issuer:string,expires:number,keys:JsonWebKey[]} | undefined;
export async function authenticate(request:Request, env:Env):Promise<Identity|null> {
 try {
  const issuer=env.ACCESS_TEAM_DOMAIN?.replace(/\/$/,"");
  if(!issuer||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!env.ACCESS_AUD)return null;
  const jwt=request.headers.get("Cf-Access-Jwt-Assertion");
  if(!jwt||jwt.length>16000)return null;
  const parts=jwt.split(".");if(parts.length!==3)return null;
  const [head,body,sig]=parts, h=parse(head),p=parse(body), now=Math.floor(Date.now()/1000);
  if(h.alg!=="RS256"||typeof h.kid!=="string"||p.iss!==issuer||!Array.isArray(p.aud)||!p.aud.includes(env.ACCESS_AUD)||typeof p.exp!=="number"||p.exp<=now||typeof p.iat!=="number"||p.iat>now+60|| (p.nbf!==undefined&&(typeof p.nbf!=="number"||p.nbf>now))||typeof p.sub!=="string"||!p.sub||typeof p.email!=="string"||!p.email)return null;
  if(!cached||cached.issuer!==issuer||cached.expires<Date.now()||!cached.keys.some((k:any)=>k.kid===h.kid)){
   const res=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"error",headers:{Accept:"application/json"}});
   if(!res.ok)return null;const data=await res.json() as {keys:JsonWebKey[]};
   if(!Array.isArray(data.keys))return null;cached={issuer,expires:Date.now()+300000,keys:data.keys};
  }
  const jwk=cached.keys.find((k:any)=>k.kid===h.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256"));if(!jwk)return null;
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode(sig),new TextEncoder().encode(head+"."+body)))return null;
  const stable=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(issuer+"\0"+p.sub));
  return {userId:Array.from(new Uint8Array(stable),b=>b.toString(16).padStart(2,"0")).join(""),displayName:p.email};
 }catch{return null;}
}
