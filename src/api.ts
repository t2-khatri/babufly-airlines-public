import { z } from "zod";
import type { Env, Identity } from "./types";
const AIRPORTS = ["LHR","KTM","SIN","DXB","DEL","BKK","DOH","BRS"] as const;
const rates:Record<string,number> = {KTM:315,LHR:295,SIN:390,DXB:250,DEL:290,BKK:365,DOH:255,BRS:190};
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>{const d=new Date(x+"T00:00:00Z");return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===x;});
const itinerarySchema=z.object({from:z.enum(AIRPORTS),to:z.enum(AIRPORTS),t:z.enum(["return","oneway","multi"]),from2:z.enum(AIRPORTS),to2:z.enum(AIRPORTS),depart:dateString,returnDate:dateString,date2:dateString,pax:z.number().int().min(1).max(4),children:z.number().int().min(0).max(3),infants:z.number().int().min(0).max(2),cabin:z.enum(["Economy","Premium Economy","Business","First Class"]),flex:z.enum(["Standard","Flexible"]),promo:z.boolean(),points:z.boolean()}).superRefine((i,c)=>{const today=new Date().toISOString().slice(0,10);const issue=(s:string)=>c.addIssue({code:z.ZodIssueCode.custom,message:s});if(i.from===i.to)issue("Choose different airports.");if(i.depart<today)issue("Departure must not be in the past.");if(i.t==="return"&&i.returnDate<i.depart)issue("Return date must follow departure.");if(i.t==="multi"&&(i.from2!==i.to||i.from2===i.to2||i.date2<i.depart))issue("Invalid second leg.");if(i.infants>i.pax)issue("Each infant must have an accompanying adult.");});
const extrasSchema=z.object({seat:z.enum(["No preference","Window","Aisle"]),meal:z.enum(["Standard","Vegetarian","Vegan","Other special meal"]),baggage:z.number().int().refine(x=>[0,35,70].includes(x)),assistance:z.boolean()});
const bookingRequest=extrasSchema.extend({quoteId:z.string().uuid(),idempotencyKey:z.string().uuid()});
const updateSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("cancel"),version:z.number().int().positive()}),
 z.object({action:z.literal("checkin"),version:z.number().int().positive()}),
 z.object({action:z.literal("edit"),version:z.number().int().positive(),depart:dateString,seat:extrasSchema.shape.seat,meal:extrasSchema.shape.meal,baggage:extrasSchema.shape.baggage})
]);
const caseSchema=z.object({bookingRef:z.string().trim().max(12).optional().default(""),topic:z.enum(["Flight changes and refunds","Horizons membership","Baggage and lost property","Special assistance","General enquiry","Feedback"]),category:z.enum(["Question","Change request","Problem report","Suggestion"]),message:z.string().trim().min(1).max(500)});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
class ApiError extends Error{constructor(public status:number,message:string){super(message)}}
const now=()=>Date.now();
const rand=(prefix:string)=>prefix+Array.from(crypto.getRandomValues(new Uint8Array(8))).map(x=>("0"+x.toString(16)).slice(-2)).join("").toUpperCase().slice(0,8);
const refPattern=/^BF[A-F0-9]{8}$/;
const casePattern=/^BFH-[A-F0-9]{8}$/;
export async function handle(req: Request, env: Env, user: Identity | null) {
function db(){if(!env.DB)throw new ApiError(503,"Database unavailable.");return env.DB}
function query(sql:string,...args:any[]){return db().prepare(sql).bind(...args)}
async function body(req:Request){if(!req.headers.get("content-type")?.startsWith("application/json"))throw new ApiError(415,"Expected JSON.");const raw=await req.text();if(raw.length>16000)throw new ApiError(413,"Request too large.");try{return JSON.parse(raw)}catch{throw new ApiError(400,"Invalid JSON.")}}
function routeBase(from:string,to:string){return Math.round((rates[from]+rates[to])/2)}
function price(i:z.infer<typeof itinerarySchema>,n:number){const factor=i.cabin==="First Class"?4.5:i.cabin==="Business"?2.8:i.cabin==="Premium Economy"?1.5:1;return Math.round(((routeBase(i.from,i.to)+n*64)*(i.t==="return"?1.8:1)+(i.t==="multi"?routeBase(i.from2,i.to2):0))*(i.pax+i.children*.75+i.infants*.15)*factor*(i.flex==="Flexible"?1.2:1)*(i.promo?.9:1))*100}
function audit(owner:string,kind:string,entity:string){return query("INSERT INTO audit_events(id,owner_id,kind,entity,created_at) VALUES(?,?,?,?,?)",crypto.randomUUID(),owner,kind,entity,now())}
function displayBooking(r:any){return {reference:r.reference,...JSON.parse(r.itinerary),flight:r.flight,price:r.base_pence/100,total:r.total_pence/100,seat:r.seat,meal:r.meal,baggage:r.baggage,assistance:Boolean(r.assistance),status:r.status==="cancelled"?"Cancelled (test)":r.status==="checked_in_test"?"Checked in (test)":"Reserved (test)",version:r.version,createdAt:r.created_at,updatedAt:r.updated_at}}
function displayCase(r:any){return {reference:r.reference,booking:r.booking_ref,topic:r.topic,category:r.category,message:r.message,status:r.status==="closed"?"Closed (test)":"Open (test)",date:new Date(r.created_at).toISOString().slice(0,10),createdAt:r.created_at}}
 try{
 const url=new URL(req.url),path=url.pathname.replace(/^\/api\/?/,"").replace(/\/$/,"").split("/"),method=req.method;
 if(path[0]==="health"&&method==="GET"){await db().prepare("SELECT 1").first();return json({status:"ok",storage:"D1",mode:"test-inventory"})}
 if(!user)throw new ApiError(401,"Sign in to access your account.");const owner=user.userId;
 if(method!=="GET"&&method!=="HEAD"){
 const origin=req.headers.get("origin");if(origin&&origin!==url.origin)throw new ApiError(403,"Cross-origin write denied.");
 if(req.headers.get("sec-fetch-site")==="cross-site")throw new ApiError(403,"Cross-site write denied.");
 }
 await query("INSERT INTO accounts(id,created_at,updated_at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING",owner,now(),now()).run();
 if(path[0]==="me"&&method==="GET")return json({authenticated:true,displayName:user.displayName,mode:"test-inventory"});
 if(path[0]==="quotes"&&method==="POST"){
 const it=itinerarySchema.parse(await body(req));const created=now(),expiry=created+15*60*1000;
 const flights=["BF101","BF202","BF303"],times=["08:20","13:45","19:10"],arr=["19:40","01:05 +1","06:30 +1"];
 const results=flights.map((flight,n)=>({id:crypto.randomUUID(),flight,time:times[n],arrival:arr[n],price:price(it,n)/100,expiresAt:expiry}));
 await db().batch(results.map(q=>query("INSERT INTO quotes(id,owner_id,itinerary,flight,amount_pence,currency,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?)",q.id,owner,JSON.stringify(it),q.flight,q.price*100,"GBP",created,expiry)));
 return json({quotes:results,mode:"test-inventory",currency:"GBP"},201)
 }
 if(path[0]==="bookings"&&path.length===1&&method==="POST"){
 const d=bookingRequest.parse(await body(req));
 const existing=await query("SELECT * FROM bookings WHERE owner_id=? AND idempotency_key=?",owner,d.idempotencyKey).first();if(existing)return json(displayBooking(existing));
 const q:any=await query("SELECT * FROM quotes WHERE id=? AND owner_id=?",d.quoteId,owner).first();if(!q)throw new ApiError(404,"Quote not found.");if(q.expires_at<now())throw new ApiError(409,"Quote expired. Search again.");
 const it=JSON.parse(q.itinerary),ref=rand("BF"),time=now(),total=q.amount_pence+d.baggage*100*it.pax;
 try{await db().batch([query("INSERT INTO bookings(reference,owner_id,quote_id,idempotency_key,itinerary,flight,base_pence,total_pence,status,seat,meal,baggage,assistance,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",ref,owner,q.id,d.idempotencyKey,q.itinerary,q.flight,q.amount_pence,total,"reserved_test",d.seat,d.meal,d.baggage,d.assistance?1:0,1,time,time),audit(owner,"reservation.created",ref)])}
 catch(e){const duplicate=await query("SELECT * FROM bookings WHERE owner_id=? AND quote_id=?",owner,d.quoteId).first();if(duplicate)return json(displayBooking(duplicate));throw e;}
 const r=await query("SELECT * FROM bookings WHERE reference=? AND owner_id=?",ref,owner).first();return json(displayBooking(r),201)
 }
 if(path[0]==="bookings"&&path.length===2&&refPattern.test(path[1])){
 const ref=path[1];const r:any=await query("SELECT * FROM bookings WHERE reference=? AND owner_id=?",ref,owner).first();if(!r)throw new ApiError(404,"Reservation not found.");
 if(method==="GET")return json(displayBooking(r));
 if(method==="PATCH"){
 const d=updateSchema.parse(await body(req));if(r.version!==d.version)throw new ApiError(409,"Reservation changed. Refresh and try again.");
 if(r.status!=="reserved_test")throw new ApiError(409,"This reservation can no longer be changed.");
 let status=r.status,it=JSON.parse(r.itinerary),seat=r.seat,meal=r.meal,baggage=r.baggage;
 if(d.action==="edit"){it={...it,depart:d.depart};itinerarySchema.parse(it);seat=d.seat;meal=d.meal;baggage=d.baggage}
 else status=d.action==="cancel"?"cancelled":"checked_in_test";
 const time=now(),total=r.base_pence+baggage*100*it.pax;
 const result=await db().batch([query("UPDATE bookings SET status=?,itinerary=?,seat=?,meal=?,baggage=?,total_pence=?,version=version+1,updated_at=? WHERE reference=? AND owner_id=? AND version=? AND status='reserved_test'",status,JSON.stringify(it),seat,meal,baggage,total,time,ref,owner,d.version),query("INSERT INTO audit_events(id,owner_id,kind,entity,created_at) SELECT ?,?,?,?,? WHERE changes()=1",crypto.randomUUID(),owner,"reservation."+d.action,ref,time)]);
 if(!result[0].meta.changes)throw new ApiError(409,"Reservation changed. Refresh and try again.");
 return json(displayBooking(await query("SELECT * FROM bookings WHERE reference=? AND owner_id=?",ref,owner).first()))
 }
 }
 if(path[0]==="cases"&&path.length===1&&method==="POST"){
 const d=caseSchema.parse(await body(req));if(d.bookingRef&&!await query("SELECT reference FROM bookings WHERE owner_id=? AND reference=?",owner,d.bookingRef.toUpperCase()).first())throw new ApiError(404,"Booking reference not found in your account.");
 const ref=rand("BFH-"),time=now();await db().batch([query("INSERT INTO support_cases(reference,owner_id,booking_ref,topic,category,message,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",ref,owner,d.bookingRef.toUpperCase()||null,d.topic,d.category,d.message,"open",time,time),audit(owner,"case.created",ref)]);return json(displayCase(await query("SELECT * FROM support_cases WHERE owner_id=? AND reference=?",owner,ref).first()),201)
 }
 if(path[0]==="cases"&&path.length===2&&casePattern.test(path[1])&&method==="GET"){const r=await query("SELECT * FROM support_cases WHERE owner_id=? AND reference=?",owner,path[1]).first();if(!r)throw new ApiError(404,"Support case not found.");return json(displayCase(r))}
 if(path[0]==="member"){
 if(method==="GET"){const r=await query("SELECT member_number,status FROM members WHERE owner_id=?",owner).first();return json({member:r?.status==="active"?r.member_number:null})}
 if(method==="POST"){const ref=rand("BH-"),time=now();await db().batch([query("INSERT INTO members(owner_id,member_number,status,created_at) VALUES(?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET status='active'",owner,ref,"active",time),audit(owner,"membership.activated",owner)]);const r=await query("SELECT member_number FROM members WHERE owner_id=?",owner).first();return json({member:r?.member_number},201)}
 if(method==="DELETE"){await db().batch([query("UPDATE members SET status='inactive' WHERE owner_id=?",owner),audit(owner,"membership.deactivated",owner)]);return json({member:null})}
 }
 if(path[0]==="dashboard"&&method==="GET"){
 const [rs,cs,events,member]=await Promise.all([query("SELECT * FROM bookings WHERE owner_id=? ORDER BY created_at DESC LIMIT 100",owner).all(),query("SELECT * FROM support_cases WHERE owner_id=? ORDER BY created_at DESC LIMIT 100",owner).all(),query("SELECT kind,entity,created_at FROM audit_events WHERE owner_id=? ORDER BY created_at DESC LIMIT 50",owner).all(),query("SELECT member_number,status FROM members WHERE owner_id=?",owner).first()]);
 return json({bookings:rs.results.map(displayBooking),cases:cs.results.map(displayCase),events:events.results.map((e:any)=>({kind:e.kind,entity:e.kind.startsWith("membership.")?"Membership":e.entity,createdAt:e.created_at})),membership:member?.status==="active"?member.member_number:null,mode:"test-inventory"})
 }
 if(path[0]==="data"&&method==="DELETE"){
 await db().batch([query("DELETE FROM support_cases WHERE owner_id=?",owner),query("DELETE FROM bookings WHERE owner_id=?",owner),query("DELETE FROM quotes WHERE owner_id=?",owner),query("DELETE FROM members WHERE owner_id=?",owner),query("DELETE FROM audit_events WHERE owner_id=?",owner)]);return json({cleared:true})
 }
 throw new ApiError(404,"Endpoint not found.");
 }catch(e){if(e instanceof ApiError)return json({error:e.message},e.status);if(e instanceof z.ZodError)return json({error:e.issues[0]?.message||"Invalid input."},400);console.error("Babufly backend operation failed",e instanceof Error?e.name:"Unknown");return json({error:"Request could not be completed. Try again."},500)}
}

