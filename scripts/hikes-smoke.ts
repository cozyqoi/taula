import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID,createHash } from "node:crypto";
import { mkdir,readFile,writeFile,unlink } from "node:fs/promises";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { almatyDay } from "../lib/hike-shared";
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
const base=process.env.BETTER_AUTH_URL??"http://localhost:3000";
const marker=".auth-test/hikes-restart.json";
let checks=0;
function check(value:unknown,label:string){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function req(path:string,cookie="",method="GET",body?:unknown,origin=base){return fetch(base+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:"manual"});}
async function json(path:string,cookie:string,method:string,body:unknown,status=200){const r=await req(path,cookie,method,body);const data=await r.json();check(r.status===status,`${method} ${path} -> ${status} (${data?.code??"ok"})`);return data;}
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function baseline(exclude:string[]=[]){return hash([await db.user.findMany({where:{id:{notIn:exclude}},orderBy:{id:"asc"}}),await db.route.findMany({orderBy:{id:"asc"}}),await db.peak.findMany({orderBy:{id:"asc"}})]);}
type State={users:string[];cookies:Record<string,string>;hikes:string[];routeId:string;slug:string;body:Record<string,unknown>;fingerprint:string;completionId?:string};
let state:State={users:[],cookies:{},hikes:[],routeId:"",slug:"",body:{},fingerprint:""};
let keep=false;
async function cleanup(){
  await db.bookingEvent.deleteMany({where:{booking:{hikeId:{in:state.hikes}}}});
  await db.hikeBooking.deleteMany({where:{hikeId:{in:state.hikes}}});
  await db.hike.deleteMany({where:{id:{in:state.hikes}}});
  await db.routeCompletion.deleteMany({where:{touristId:{in:state.users}}});
  await db.user.deleteMany({where:{id:{in:state.users}}});
}
try{
  if(process.argv.includes("after-restart")){
    state=JSON.parse(await readFile(marker,"utf8"));
    check(await db.hike.count({where:{id:{in:state.hikes}}})===state.hikes.length,"hikes persisted after restart");
    check(await db.routeCompletion.count({where:{id:state.completionId}})===1,"completion persisted after restart");
    const h=await db.hikeBooking.findFirstOrThrow({where:{hikeId:state.hikes[0],status:"CANCELLED_HIKE"}});
    check(h.status==="CANCELLED_HIKE"&&h.paymentStatus==="UNPAID","cancelled booking and separate unpaid status persisted");
    check(await db.bookingEvent.count({where:{bookingId:h.id}})>=2,"booking history persisted");
    check((await req(`/hikes/${state.hikes[1]}`)).ok,"persisted published hike readable after restart");
    check((await req(`/api/completions/${state.routeId}`,state.cookies.tourist)).ok,"own completion readable after restart");
    await json(`/api/hikes/${state.hikes[0]}`,state.cookies.guide,"PUT",{...state.body,status:"CANCELLED",priceKzt:13000},409);
    check(await baseline(state.users)===state.fingerprint,"pre-existing users and catalogue unchanged");
    await cleanup();await unlink(marker);
  }else{
    state.fingerprint=await baseline();
    const route=await db.route.findFirstOrThrow({where:{status:"PUBLISHED"}});state.routeId=route.id;state.slug=route.slug;
    for(const [label,role] of [["guide","Guide"],["otherGuide","Guide"],["tourist","Tourist"],["otherTourist","Tourist"],["admin","Admin"]] as const){
      if(state.users.length)await new Promise(r=>setTimeout(r,11000));
      const res=await req("/api/auth/sign-up/email","","POST",{name:"Hike test "+label,email:`hikes-${randomUUID()}@example.com`,password:randomUUID()+"Aa1!"});
      const data=await res.json();check(res.ok,"test identity "+label);state.users.push(data.user.id);
      if(role!=="Tourist")await db.user.update({where:{id:data.user.id},data:{role}});
      state.cookies[label]=res.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
    }
    const {guide,otherGuide,tourist,otherTourist,admin}=state.cookies;
    const body:Record<string,unknown>={routeId:route.id,startsAt:new Date(Date.now()+7*86400000).toISOString().slice(0,16)+":00Z",priceKzt:12000,capacity:1,status:"DRAFT"};
    for(const field of ["name","description","meeting","included","bring"])for(const suffix of ["Kk","Ru","En"])body[field+suffix]="Test "+field+" "+suffix;
    state.body=body;
    await json("/api/hikes","","POST",body,401);await json("/api/hikes",tourist,"POST",body,403);
    const created=await json("/api/hikes",guide,"POST",{...body,guideId:state.users[1]});state.hikes.push(created.id);
    check(created.guideId===state.users[0],"server assigns current guide as owner");
    const id=created.id,path=`/api/hikes/${id}`;
    for(const c of [tourist,otherGuide]){await json(path,c,"GET",undefined,403);await json(path,c,"PUT",body,403);await json(path,c,"DELETE",{confirm:id},403);}
    const draft=await req(`/hikes/${id}`);check(!(await draft.text()).includes('"nameRu":"Test name Ru"'),"draft hidden by direct URL");
    await json(path,admin,"GET",undefined);
    check((await req(path,guide,"PUT",body,"https://untrusted.example")).status===403,"cross-origin mutation blocked");
    for(const patch of [{startsAt:new Date(Date.now()-86400000).toISOString()},{priceKzt:0},{capacity:0},{startsAt:"2027-01-01T10:00"}]){
      const r=await req(path,guide,"PUT",{...body,status:"PUBLISHED",...patch});check(r.status===409||r.status===422,"invalid publication blocked");
    }
    const published={...body,status:"PUBLISHED"};await json(path,guide,"PUT",published);state.body=published;
    check(await db.guideProfile.count({where:{userId:state.users[0]}})===0,"creating a hike does not create or publish a guide profile");
    check((await (await req(`/routes/${route.slug}`)).text()).includes(id),"published hike on route page");
    const race=await Promise.all([req(path+"/bookings",tourist,"POST",{action:"join"}),req(path+"/bookings",otherTourist,"POST",{action:"join"})]);
    check(race.filter(r=>r.status===200).length===1&&race.filter(r=>r.status===409).length===1,"parallel requests for last place never overbook");
    const winnerIndex=race[0].ok?0:1,winner=winnerIndex===0?tourist:otherTourist,loser=winnerIndex===0?otherTourist:tourist;
    const b=await db.hikeBooking.findFirstOrThrow({where:{hikeId:id}});
    await Promise.all(Array.from({length:5},()=>json(path+"/bookings",winner,"POST",{action:"join",paymentStatus:"PAID"})));
    check(await db.hikeBooking.count({where:{hikeId:id}})===1,"duplicate requests are idempotent");
    check((await db.hikeBooking.findUniqueOrThrow({where:{id:b.id}})).paymentStatus==="UNPAID","client cannot change payment state");
    await json(path+"/bookings",otherGuide,"POST",{action:"confirm",bookingId:b.id},403);
    await json(path+"/bookings",loser,"POST",{action:"cancel",bookingId:b.id},403);
    for(const patch of [{capacity:0},{priceKzt:13000},{startsAt:new Date(Date.now()+8*86400000).toISOString()},{meetingEn:"Different place"}]){
      const r=await req(path,guide,"PUT",{...published,...patch});check(r.status===409||r.status===422,"active booking locks capacity and conditions");
    }
    await json(path,guide,"PUT",{...published,descriptionEn:"Clarification"});
    await json(path,guide,"DELETE",{confirm:id},409);
    await json(path+"/bookings",guide,"POST",{action:"confirm",bookingId:b.id});
    check((await db.hikeBooking.findUniqueOrThrow({where:{id:b.id}})).priceKzt===12000,"booking snapshots price");
    await json(path+"/bookings",winner,"POST",{action:"cancel",bookingId:b.id});
    await json(path+"/bookings",winner,"POST",{action:"join"});
    check(await db.hikeBooking.count({where:{hikeId:id}})===1,"rejoining updates same unique booking");
    await json(path+"/bookings",guide,"POST",{action:"reject",bookingId:b.id});
    const second=await json(path+"/bookings",loser,"POST",{action:"join"});
    await json(path,admin,"PUT",{...published,status:"CANCELLED"});
    check((await db.hikeBooking.findUniqueOrThrow({where:{id:second.id}})).status==="CANCELLED_HIKE","hike cancellation updates active requests");
    check((await db.hikeBooking.findUniqueOrThrow({where:{id:b.id}})).status==="REJECTED","cancellation preserves inactive status");
    await json(path,guide,"PUT",{...published,status:"CANCELLED",priceKzt:13000},409);
    await json(path+"/bookings",winner,"POST",{action:"join"},409);
    check((await (await req(`/hikes/${id}`)).text()).includes(id),"cancelled hike retains public detail and history link");
    const next=await json("/api/hikes",guide,"POST",published);state.hikes.push(next.id);
    for(const status of ["DRAFT","COMPLETED"] as const){await db.hike.update({where:{id:next.id},data:{status}});await json(`/api/hikes/${next.id}/bookings`,tourist,"POST",{action:"join"},409);}
    await db.hike.update({where:{id:next.id},data:{status:"PUBLISHED",startsAt:new Date(Date.now()-86400000)}});await json(`/api/hikes/${next.id}/bookings`,tourist,"POST",{action:"join"},409);
    await db.hike.update({where:{id:next.id},data:{startsAt:new Date(String(body.startsAt))}});
    const cp=`/api/completions/${route.id}`;
    await json(cp,"","PUT",{completedOn:almatyDay()},401);await json(cp,guide,"PUT",{completedOn:almatyDay()},403);
    await json(cp,tourist,"PUT",{completedOn:"2099-01-01"},422);await json(cp,tourist,"PUT",{completedOn:"2026-02-30"},422);
    const marks=await Promise.all(Array.from({length:5},()=>json(cp,tourist,"PUT",{completedOn:almatyDay(),touristId:state.users[3]})));
    check(new Set(marks.map(m=>m.id)).size===1,"parallel completion upserts are unique");
    const changed=await json(cp,tourist,"PUT",{completedOn:"2026-01-01"});check(changed.completedOn.startsWith("2026-01-01"),"completion date updates");
    const foreign=await json(cp,otherTourist,"GET",undefined);check(foreign===null,"another tourist cannot read completion");
    await json(cp,otherTourist,"DELETE",{touristId:state.users[2]});check(await db.routeCompletion.count({where:{id:changed.id}})===1,"another tourist cannot delete completion");
    check((await (await req("/routes?completed=1",tourist)).text()).includes(route.id),"completed filter shows own route");
    await json(cp,tourist,"DELETE",{});check(await db.routeCompletion.count({where:{id:changed.id}})===0,"completion removed");
    const mark=await json(cp,tourist,"PUT",{completedOn:almatyDay()});state.completionId=mark.id;
    check(await db.routeCompletion.count({where:{touristId:state.users[3]}})===0,"guided booking does not create route or summit completion");
    const publicHtml=await (await req(`/hikes/${next.id}`)).text();check(!publicHtml.includes("@example.com")&&!publicHtml.includes(b.touristId),"public hike does not disclose participant contacts or IDs");
    check(await baseline(state.users)===state.fingerprint,"existing users and catalogue data preserved");
    await mkdir(".auth-test",{recursive:true});await writeFile(marker,JSON.stringify(state));keep=true;
    console.log("Restart the app, then run test:hikes -- after-restart. Temporary fixtures are retained for browser checks.");
  }
  console.log(`Completed ${checks} checks.`);
}finally{if(!keep&&!process.argv.includes("after-restart"))await cleanup();await db.$disconnect();}
