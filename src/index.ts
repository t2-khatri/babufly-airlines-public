import {authenticate} from "./auth";
import {handle} from "./api";
import type {Env} from "./types";
export default {
 async fetch(request:Request, env:Env):Promise<Response> {
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/")){
   if(!["GET","POST","PATCH","DELETE"].includes(request.method))return new Response("Method not allowed",{status:405});
   return handle(request,env,await authenticate(request,env));
  }
  return env.ASSETS.fetch(request);
 }
};
