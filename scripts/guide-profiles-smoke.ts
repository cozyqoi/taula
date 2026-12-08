import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID,createHash } from "node:crypto";
import { readFile,writeFile,mkdir,readdir,unlink,open } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";

const marker=".auth-test/guide-profile-test.json",base="http://localhost:3001";
const mainUrl=process.env.DATABASE_URL!;
if(!["localhost","127.0.0.1"].includes(new URL(mainUrl).hostname))throw new Error("Guide checks require a local PostgreSQL database");
type State={schema:string;pid:number;users:Record<string,{id:string;cookie:string}>;hikeId?:string;publicFingerprint:string};
const sql=new Client({connectionString:mainUrl});await sql.connect();
const fingerprint=async()=>{
  const rows=[];
  for(const name of ["User","Account","Peak","Route","Hike","HikeBooking","BookingEvent","RouteCompletion","GuideProfile","UploadAsset"])
    rows.push((await sql.query(`SELECT * FROM public."${name}" ORDER BY 1`)).rows);
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
};
let state:State={schema:"taula_guides_test_"+randomUUID().replaceAll("-",""),pid:0,users:{},publicFingerprint:await fingerprint()};
let checks=0;
function check(value:unknown,label:string){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function req(url:string,cookie="",method="GET",body?:unknown,origin=base){return fetch(base+url,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:"manual"});}
async function json(url:string,cookie:string,method:string,body?:unknown,status=200){const r=await req(url,cookie,method,body),v=await r.json();check(r.status===status,`${method} ${url} -> ${status} (${v?.code??"ok"})`);return v;}
async function visible(id:string,name:string,cookie=""){const r=await req("/guides/"+id,cookie),html=await r.text();return html.includes(name)&&!html.includes("NEXT_HTTP_ERROR_FALLBACK;404");}
async function cleanup(){
  if(!/^taula_guides_test_[a-f0-9]{32}$/.test(state.schema))throw new Error("Unsafe test schema");
  // Only stop the process started for this isolated fixture, and only if its fixture is still readable.
  if(state.pid){try{const r=await req("/api/guide-profiles/"+state.users.guide.id,state.users.admin.cookie);if(r.ok)process.kill(state.pid);}catch{}}
  const assets=(await sql.query(`SELECT "storageKey" FROM "${state.schema}"."UploadAsset"`)).rows;
  await sql.query(`DROP SCHEMA "${state.schema}" CASCADE`);
  for(const a of assets){if(!/^[a-f0-9-]{36}\.webp$/.test(a.storageKey))throw new Error("Unexpected fixture file");await unlink(path.resolve("storage/uploads",a.storageKey)).catch(()=>{});}
  check(await fingerprint()===state.publicFingerprint,"public data unchanged after isolated tests");
  await unlink(marker).catch(()=>{});
}
if(process.argv.includes("cleanup")){
  state=JSON.parse(await readFile(marker,"utf8"));try{await cleanup();}finally{await sql.end();}
}else if(process.argv.includes("restart")){
  state=JSON.parse(await readFile(marker,"utf8"));
  try {
    if(!/^taula_guides_test_[a-f0-9]{32}$/.test(state.schema))throw new Error("Unsafe test schema");
    check((await req("/api/guide-profiles/"+state.users.guide.id,state.users.admin.cookie)).ok,"target is the isolated server");
    process.kill(state.pid);
    for(let n=0;n<40;n++){try{await fetch(base+"/api/guides");}catch{break;}await new Promise(r=>setTimeout(r,100));}
    const testUrl=new URL(mainUrl);testUrl.searchParams.set("schema",state.schema);
    const log=await open(".auth-test/guide-test-server.log","a");
    const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--port","3001","--hostname","127.0.0.1"],{env:{...process.env,DATABASE_URL:testUrl.toString(),BETTER_AUTH_URL:base,PORT:"3001"},windowsHide:true,detached:true,stdio:["ignore",log.fd,log.fd]});
    state.pid=child.pid!;child.unref();await log.close();await writeFile(marker,JSON.stringify(state));
    let ready=false;for(let n=0;n<80;n++){try{if((await req("/api/guide-profiles/"+state.users.guide.id,state.users.guide.cookie)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
    check(ready,"profile and session persisted after isolated server restart");
  }finally{await sql.end();}
}else{
  let db:PrismaClient|undefined,keep=false;
  try{
    try{await readFile(marker);throw new Error("Finish or clean up the existing isolated fixture first");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
    await mkdir(".auth-test",{recursive:true});
    await sql.query(`CREATE SCHEMA "${state.schema}"`);await sql.query(`SET search_path TO "${state.schema}"`);
    for(const folder of (await readdir("prisma/migrations")).filter(v=>/^\d/.test(v)).sort())await sql.query(await readFile(`prisma/migrations/${folder}/migration.sql`,"utf8"));
    await sql.query("SET search_path TO public");
    const testUrl=new URL(mainUrl);testUrl.searchParams.set("schema",state.schema);
    db=new PrismaClient({adapter:new PrismaPg({connectionString:testUrl.toString(),options:`-c search_path=${state.schema}`},{schema:state.schema})});
    const credentials:Record<string,{email:string;password:string}>={};
    for(const [label,role] of [["guide","Guide"],["other","Guide"],["tourist","Tourist"],["admin","Admin"]] as const){
      const id=randomUUID(),password=randomUUID()+"Aa!8",email=`isolated-${label}-${randomUUID()}@example.invalid`;
      await db.user.create({data:{id,name:"ISOLATED TEST "+label,email,role,accounts:{create:{id:randomUUID(),accountId:id,providerId:"credential",password:await hashPassword(password)}}}});
      state.users[label]={id,cookie:""};credentials[label]={email,password};
    }
    const log=await open(".auth-test/guide-test-server.log","w");
    const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--port","3001","--hostname","127.0.0.1"],{env:{...process.env,DATABASE_URL:testUrl.toString(),BETTER_AUTH_URL:base,PORT:"3001"},windowsHide:true,detached:true,stdio:["ignore",log.fd,log.fd]});
    state.pid=child.pid!;child.unref();await log.close();
    await writeFile(marker,JSON.stringify(state));
    let started=false;for(let n=0;n<80;n++){try{const r=await fetch(base+"/api/guides");if(r.ok){started=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}check(started,"isolated server started");
    for(const [i,label] of Object.keys(credentials).entries()){
      if(i)await new Promise(r=>setTimeout(r,11000));
      const response=await req("/api/auth/sign-in/email","","POST",credentials[label]);check(response.ok,"login "+label);
      state.users[label].cookie=response.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
    }
    await writeFile(marker,JSON.stringify(state));
    const {guide,other,tourist,admin}=state.users,p=`/api/guide-profiles/${guide.id}`;
    const body={publicName:"ISOLATED TEST Guide A",descriptionKk:"Isolated test description Kk",descriptionRu:"Isolated test description Ru",descriptionEn:"Isolated test description En",languages:["kk","ru"],phone:"",whatsapp:"",telegram:"",photo:null,status:"DRAFT"};
    await json(p,"","PUT",body,401);await json(p,tourist.cookie,"PUT",body,403);
    for(const method of ["GET","PUT"]){await json(p,other.cookie,method,method==="GET"?undefined:body,403);}
    await json(p,guide.cookie,"PUT",body);check(!await visible(guide.id,body.publicName),"draft unavailable by direct URL");check(await visible(guide.id,body.publicName,guide.cookie),"owner can preview draft");check(await visible(guide.id,body.publicName,admin.cookie),"administrator can preview draft");
    check((await req(p,guide.cookie,"PUT",body,"https://untrusted.example")).status===403,"cross-origin write blocked");await json(p,guide.cookie,"PUT",{...body,status:"PUBLISHED"},422);
    async function upload(id:string,cookie:string,bytes:Uint8Array,expected:number){const form=new FormData();form.set("file",new File([new Uint8Array(bytes)],"test.jpg",{type:"image/jpeg"}));const r=await fetch(base+`/api/guide-profiles/${id}/photo`,{method:"POST",headers:{Cookie:cookie,Origin:base},body:form});const v=await r.json();check(r.status===expected,"photo upload "+expected);return v;}
    const bytes=await readFile("public/images/furmanov.jpg");
    await upload(guide.id,other.cookie,bytes,403);await upload(guide.id,tourist.cookie,bytes,403);await upload(guide.id,guide.cookie,Buffer.from("invalid image"),422);
    const asset=await upload(guide.id,guide.cookie,bytes,201);
    check((await req(asset.url)).status===404,"unattached guide photo private");check((await req(asset.url,guide.cookie)).ok,"owner sees uploaded photo before saving");check((await req(asset.url,other.cookie)).status===404,"another guide cannot read private photo");
    const photo={assetId:asset.id,url:asset.url,origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""};
    await json(p,guide.cookie,"PUT",{...body,photo:{...photo,origin:"EXTERNAL"}},422);
    const published={...body,photo,status:"PUBLISHED",phone:"+12025550123",whatsapp:"+12025550123",telegram:"isolated_test_fixture",contactsPublic:true};
    await json(p,guide.cookie,"PUT",{...published,contactsPublic:false},422);await json(p,guide.cookie,"PUT",{...published,telegram:"https://untrusted.example"},422);
    await json(p,guide.cookie,"PUT",published);
    const list=await json("/api/guides","","GET");check(list.length===1&&list[0].userId===guide.id,"published guide with no hikes listed");check(!JSON.stringify(list).includes("@example.invalid")&&!JSON.stringify(list).includes('"email"'),"account email absent from public DTO");
    check((await json("/api/guides?q=guide%20a&language=ru","","GET")).length===1,"case-insensitive name and language search");check((await json("/api/guides?language=en","","GET")).length===0,"communication language filter excludes mismatch");
    const html=await(await req(`/guides/${guide.id}`)).text();check(html.includes("tel:+12025550123")&&html.includes("https://wa.me/12025550123")&&html.includes("https://t.me/isolated_test_fixture"),"only supplied public contact links rendered");check(!html.includes(guide.id+"@")&&!html.includes(credentials.guide.email),"account email absent from profile HTML");check((await req(asset.url)).ok,"published profile photo publicly readable");
    await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",{...published,photo},422);
    await json(p,admin.cookie,"PUT",{...published,descriptionEn:"Administrator clarification"});check((await json(p,guide.cookie,"GET")).descriptionEn==="Administrator clarification","admin edit preserved for owner");
    await json(p,guide.cookie,"PUT",{...published,status:"DRAFT"});check(!await visible(guide.id,body.publicName),"unpublish hides direct URL");check((await req(asset.url)).status===404,"unpublish makes photograph private");await json(p,guide.cookie,"PUT",published);
    await db.user.update({where:{id:guide.id},data:{role:"Tourist"}});check((await json("/api/guides","","GET")).length===0,"role revocation hides catalogue profile");check(!await visible(guide.id,body.publicName),"role revocation hides direct URL");check((await req(asset.url)).status===404,"role revocation hides photo");await json(p,guide.cookie,"PUT",published,403);await db.user.update({where:{id:guide.id},data:{role:"Guide"}});
    const otherAsset=await upload(other.id,admin.cookie,bytes,201),otherPhoto={...photo,assetId:otherAsset.id,url:otherAsset.url};
    const otherProfile={...body,publicName:"ISOLATED TEST Guide B",languages:["en"],photo:otherPhoto,status:"PUBLISHED"};
    await json(`/api/guide-profiles/${other.id}`,admin.cookie,"PUT",otherProfile);await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",otherProfile);check((await req(otherAsset.url,other.cookie)).ok,"guide can retain photo uploaded by administrator");
    const route=await db.route.create({data:{slug:"isolated-guide-test-route",nameKk:"Isolated route",nameRu:"Isolated route",nameEn:"Isolated route",descriptionKk:"Test",descriptionRu:"Test",descriptionEn:"Test",districtKk:"Test",districtRu:"Test",districtEn:"Test",status:"PUBLISHED"}});
    const hike:Record<string,unknown>={routeId:route.id,startsAt:new Date(Date.now()+7*86400000).toISOString(),priceKzt:12000,capacity:5,status:"PUBLISHED"};for(const field of ["name","description","meeting","included","bring"])for(const suffix of ["Kk","Ru","En"])hike[field+suffix]="Isolated hike "+field;
    state.hikeId=(await json("/api/hikes",other.cookie,"POST",hike)).id;
    const hikeHtml=await(await req(`/hikes/${state.hikeId}`)).text();check(hikeHtml.includes(`href="/guides/${other.id}"`),"hike guide links to published profile");
    const profileHtml=await(await req(`/guides/${other.id}`)).text();check(profileHtml.includes(`/hikes/${state.hikeId}`)&&profileHtml.includes("12000"),"profile lists upcoming hike and price");
    await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",{...otherProfile,status:"DRAFT"});check(!(await(await req(`/hikes/${state.hikeId}`)).text()).includes(`href="/guides/${other.id}"`),"unpublished profile is not linked from hike");await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",otherProfile);
    // Exercise the actual Server Actions over HTTP, using the already open sessions.
    const manifest=JSON.parse(await readFile(".next/server/server-reference-manifest.json","utf8"));
    async function roleAction(name:"assignGuide"|"makeTourist",cookie:string,userId:string,origin=base){
      const entry=Object.entries(manifest.node).find(([,v])=>(v as {exportedName?:string}).exportedName===name);
      assert.ok(entry,`${name} is in the production manifest`);
      const form=new FormData();form.set("_1_userId",userId);form.set("0",JSON.stringify(["","$K1"]));
      const response=await fetch(base+"/admin",{method:"POST",headers:{Origin:origin,Cookie:cookie,"Next-Action":entry[0]},body:form,redirect:"manual"});
      return {status:response.status,text:await response.text()};
    }
    for(const action of ["assignGuide","makeTourist"] as const){
      for(const [label,cookie] of [["guest",""],["tourist",tourist.cookie],["guide",guide.cookie]]){
        check((await roleAction(action,cookie,other.id)).text.includes('"forbidden"'),`${label} cannot invoke ${action}`);
      }
      check((await roleAction(action,admin.cookie,admin.id)).text.includes('"roleInvalid"'),`${action} cannot change Admin`);
    }
    const crossRole=await roleAction("makeTourist",admin.cookie,other.id,"https://untrusted.example");
    check(crossRole.status>=400&&(await db.user.findUniqueOrThrow({where:{id:other.id}})).role==="Guide","cross-origin role mutation denied without changing role");
    const bookingPath=`/api/hikes/${state.hikeId}/bookings`;
    const booking=await json(bookingPath,tourist.cookie,"POST",{action:"join"});
    check((await roleAction("makeTourist",admin.cookie,other.id)).text.includes('"activeHikes"'),"pending future request blocks demotion");
    await json(bookingPath,other.cookie,"POST",{action:"confirm",bookingId:booking.id});
    check((await roleAction("makeTourist",admin.cookie,other.id)).text.includes('"activeHikes"'),"confirmed future request blocks demotion");
    check((await db.user.findUniqueOrThrow({where:{id:other.id}})).role==="Guide"&&(await db.guideProfile.findUniqueOrThrow({where:{userId:other.id}})).status==="PUBLISHED","blocked demotion preserves role and profile publication");
    await json(`/api/hikes/${state.hikeId}`,admin.cookie,"PUT",{...hike,status:"CANCELLED"});
    const future=(await json("/api/hikes",other.cookie,"POST",hike)).id;
    const draft=(await json("/api/hikes",other.cookie,"POST",{...hike,status:"DRAFT"})).id;
    const past=await db.hike.create({data:{...(await db.hike.findUniqueOrThrow({where:{id:future}})),id:randomUUID(),startsAt:new Date(Date.now()-86400000),status:"COMPLETED"}});
    const cancelledBefore=await db.hikeBooking.findUniqueOrThrow({where:{id:booking.id},include:{events:{orderBy:{id:"asc"}}}});
    const accountBefore=await db.account.findMany({where:{userId:other.id},orderBy:{id:"asc"}});
    const userBefore=await db.user.findUniqueOrThrow({where:{id:other.id}});
    const profileBefore=await db.guideProfile.findUniqueOrThrow({where:{userId:other.id}});
    const hikeIdsBefore=(await db.hike.findMany({where:{guideId:other.id},select:{id:true},orderBy:{id:"asc"}})).map(v=>v.id);
    const sessionsBefore=await db.session.findMany({where:{userId:other.id},select:{id:true,token:true},orderBy:{id:"asc"}});
    check((await roleAction("makeTourist",admin.cookie,other.id)).text.includes('"touristSaved"'),"Admin demotes Guide after cancellation");
    const userAfter=await db.user.findUniqueOrThrow({where:{id:other.id}});
    check(userAfter.role==="Tourist"&&userAfter.id===userBefore.id&&userAfter.name===userBefore.name&&userAfter.email===userBefore.email&&userAfter.createdAt.getTime()===userBefore.createdAt.getTime(),"account identity retained with Tourist role");
    check(JSON.stringify(await db.account.findMany({where:{userId:other.id},orderBy:{id:"asc"}}))===JSON.stringify(accountBefore),"authentication accounts and password hash unchanged");
    check(JSON.stringify(await db.session.findMany({where:{userId:other.id},select:{id:true,token:true},orderBy:{id:"asc"}}))===JSON.stringify(sessionsBefore),"existing session tokens retained");
    const profileAfter=await db.guideProfile.findUniqueOrThrow({where:{userId:other.id}});
    const {status:beforeStatus,updatedAt:beforeUpdated,...beforeFields}=profileBefore;
    const {status:afterStatus,updatedAt:afterUpdated,...afterFields}=profileAfter;
    check(beforeStatus==="PUBLISHED"&&afterStatus==="DRAFT"&&afterUpdated>=beforeUpdated&&JSON.stringify(beforeFields)===JSON.stringify(afterFields),"profile, photo and contacts retained as draft");
    check(JSON.stringify(await db.hikeBooking.findUniqueOrThrow({where:{id:booking.id},include:{events:{orderBy:{id:"asc"}}}}))===JSON.stringify(cancelledBefore),"existing request, payment fields and full event history preserved");
    check(JSON.stringify((await db.hike.findMany({where:{guideId:other.id},select:{id:true},orderBy:{id:"asc"}})).map(v=>v.id))===JSON.stringify(hikeIdsBefore),"all hike records retained");
    for(const [id,status] of [[future,"DRAFT"],[draft,"DRAFT"],[state.hikeId,"CANCELLED"],[past.id,"COMPLETED"]])check((await db.hike.findUniqueOrThrow({where:{id}})).status===status,"retained hike state "+status);
    check((await json("/api/profile",other.cookie,"GET")).role==="Tourist","open session sees Tourist without login");
    await json("/api/hikes",other.cookie,"GET",undefined,403);await json("/api/hikes",other.cookie,"POST",hike,403);
    await json(`/api/hikes/${future}`,other.cookie,"PUT",hike,403);await json(`/api/hikes/${future}`,other.cookie,"DELETE",{confirm:future},403);
    await json(`/api/guide-profiles/${other.id}`,other.cookie,"GET",undefined,403);
    await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",otherProfile,403);
    await upload(other.id,other.cookie,bytes,403);
    for(const page of ["/guide","/guide/hikes","/guide/profile"]){const response=await req(page,other.cookie),html=await response.text();check(response.headers.get("location")?.includes("notice=forbidden")||html.includes("notice=forbidden"),"old guide session denied "+page);}
    check(!(await json("/api/guides","","GET")).some((v:{userId:string})=>v.userId===other.id),"demoted profile absent from public catalogue");
    check(!await visible(other.id,otherProfile.publicName),"demoted profile hidden by direct URL");check((await req(otherAsset.url)).status===404,"demoted profile photo private");
    await json(`/api/hikes/${future}/bookings`,tourist.cookie,"POST",{action:"join"},409);
    await json(`/api/hikes/${future}`,admin.cookie,"PUT",hike,403);
    const touristHike=(await json("/api/hikes",guide.cookie,"POST",hike)).id;
    await json(`/api/hikes/${touristHike}/bookings`,other.cookie,"POST",{action:"join"});
    check((await req("/account",other.cookie)).ok,"former guide keeps Tourist account access");
    check((await roleAction("assignGuide",admin.cookie,other.id)).text.includes('"saved"'),"Admin can reassign Guide");
    check((await db.guideProfile.findUniqueOrThrow({where:{userId:other.id}})).status==="DRAFT"&&(await db.hike.findUniqueOrThrow({where:{id:future}})).status==="DRAFT","reassignment does not republish profile or hikes");
    check(!await visible(other.id,otherProfile.publicName),"reassigned profile remains hidden until manual publication");
    check((await json("/api/hikes",other.cookie,"GET")).length===hikeIdsBefore.length,"reassigned guide can manage retained hikes with same session");
    await json(`/api/guide-profiles/${other.id}`,other.cookie,"PUT",otherProfile);
    await json(`/api/hikes/${future}`,other.cookie,"PUT",hike);
    const race=await Promise.all([roleAction("makeTourist",admin.cookie,other.id),req(`/api/hikes/${future}/bookings`,tourist.cookie,"POST",{action:"join"})]);
    const finalRole=(await db.user.findUniqueOrThrow({where:{id:other.id}})).role;
    check(finalRole==="Tourist"?race[0].text.includes('"touristSaved"')&&race[1].status===409:race[0].text.includes('"activeHikes"')&&race[1].ok,"concurrent booking and demotion cannot leave an active request for a demoted guide");
    if(finalRole==="Guide"){
      await json(`/api/hikes/${future}`,admin.cookie,"PUT",{...hike,status:"CANCELLED"});
      check((await roleAction("makeTourist",admin.cookie,other.id)).text.includes('"touristSaved"'),"demotion succeeds after concurrent request is cancelled");
    }
    await db.user.update({where:{id:admin.id},data:{role:"Tourist"}});
    check((await roleAction("assignGuide",admin.cookie,other.id)).text.includes('"forbidden"'),"stale Admin session cannot assign roles");
    check((await roleAction("makeTourist",admin.cookie,guide.id)).text.includes('"forbidden"'),"stale Admin session cannot demote Guide");
    await db.user.update({where:{id:admin.id},data:{role:"Admin"}});
    check(await fingerprint()===state.publicFingerprint,"existing public accounts, hikes, requests and catalogue unchanged");
    await writeFile(marker,JSON.stringify(state));keep=true;
    console.log(`Completed ${checks} checks. Isolated fixtures retained on localhost:3001 for browser checks; run test:guides -- cleanup afterwards.`);
  }finally{await db?.$disconnect();if(!keep&&state.pid)await cleanup();await sql.end();}
}
