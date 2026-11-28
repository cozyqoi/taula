import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { readFile,writeFile,mkdir,unlink } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
const base=process.env.BETTER_AUTH_URL??"http://localhost:3000";
const marker=".auth-test/catalog-restart.json";
const prefix="catalog-test-"+randomUUID();
const ownedUsers:string[]=[],ownedPeaks:string[]=[],ownedRoutes:string[]=[];
let checks=0,keepRestart=false;
function check(value:unknown,label:string){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function request(path:string,cookie="",method="GET",body?:unknown,origin=base){return fetch(base+path,{method,redirect:"manual",headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body!==undefined?JSON.stringify(body):undefined});}
const hash=(data:unknown)=>createHash("sha256").update(JSON.stringify(data)).digest("hex");
const photograph={url:"/images/furmanov.jpg",source:"https://commons.wikimedia.org/wiki/File:Furmanov_peak_with_view_on_Talgar_peak.jpg",attribution:"Nikita Mikhailovskiy",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/"};
const common={slug:prefix,nameKk:"Әсем шың үңгірі",nameRu:"Тестовая вершина",nameEn:"Test summit",descriptionKk:"Қазақша ұзақ сипаттама. ".repeat(100),descriptionRu:"Описание теста",descriptionEn:"Test description",districtKk:"Жетісу ауданы",districtRu:"Район проверки",districtEn:"Testing district",status:"DRAFT",photos:[photograph],informationSource:"https://visitalmaty.kz/activity/pik-furmanova/"};
async function data(response:Response,expected:number,label:string){const result=await response.json();check(response.status===expected,label+" (HTTP "+response.status+")");return result;}
async function publicItems(query:string){return (await request("/api/catalog/routes?"+query)).json() as Promise<{id:string}[]>;}
async function visible(slug:string,name:string){const response=await request("/routes/"+slug);const html=await response.text();return html.includes(name)&&!html.includes("NEXT_HTTP_ERROR_FALLBACK;404");}
try{
  if(process.argv.includes("after-restart")){
    const state=JSON.parse(await readFile(marker,"utf8"));
    check(await db.route.count({where:{id:state.id,slug:state.slug,status:"PUBLISHED"}})===1,"route persisted in PostgreSQL after application restart");
    check((await publicItems("q="+state.slug)).some(x=>x.id===state.id),"persisted route searchable after restart");
    check(await visible(state.slug,state.name),"persisted route page readable after restart");
    await db.route.delete({where:{id:state.id}});await unlink(marker);
    console.log(`Completed ${checks} restart checks.`);
  }else{
    const originalUsers=await db.user.findMany({orderBy:{id:"asc"}});
    const originalAccounts=await db.account.findMany({orderBy:{id:"asc"}});
    const seedBefore=hash([await db.peak.findMany({orderBy:{id:"asc"}}),await db.route.findMany({orderBy:{id:"asc"}})]);
    const seed=spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","scripts/seed-catalog.ts"],{encoding:"utf8",env:process.env});
    check(seed.status===0,"catalogue seed can run again");
    check(seedBefore===hash([await db.peak.findMany({orderBy:{id:"asc"}}),await db.route.findMany({orderBy:{id:"asc"}})]),"repeat seed preserves data, IDs, timestamps and edits");
    const cookies:Record<string,string>={};
    for(const role of ["Tourist","Guide","Admin"] as const){
      await new Promise(resolve=>setTimeout(resolve,11000));
      const response=await request("/api/auth/sign-up/email","","POST",{name:prefix,email:prefix+role+"@example.com",password:randomUUID()+"Aa!8",role:"Admin"});
      const result=await data(response,200,"register test "+role);ownedUsers.push(result.user.id);
      check((await db.user.findUniqueOrThrow({where:{id:result.user.id}})).role==="Tourist","signup cannot assign itself Admin");
      if(role!=="Tourist")await db.user.update({where:{id:result.user.id},data:{role}});
      cookies[role]=response.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
      check((await data(await request("/api/profile",cookies[role]),200,"profile "+role)).role===role,"database role is current on session");
    }
    const admin=cookies.Admin;
    const peak=await data(await request("/api/admin/catalog/peaks",admin,"POST",common),201,"Admin creates peak");ownedPeaks.push(peak.id);
    check(peak.elevationM===null&&peak.latitude===null,"unknown peak characteristics stay NULL");
    let route={...common,slug:prefix+"-route",peakId:peak.id,nameKk:"Қазақша бағыт",nameRu:"Тестовый маршрут",nameEn:"Test route "+prefix+"-route",difficulty:"MODERATE",difficultyScaleKk:"TAULA сынақ шкаласы, альпинистік санат емес",difficultyScaleRu:"Тестовая шкала TAULA, не альпинистская категория",difficultyScaleEn:"TAULA test scale, not a climbing grade",routeType:"OUT_AND_BACK"};
    const created=await data(await request("/api/admin/catalog/routes",admin,"POST",route),201,"Admin creates linked route");ownedRoutes.push(created.id);
    check(created.distanceKm===null&&created.durationHours===null&&created.peakId===peak.id,"nullable route characteristics and FK persisted");
    for(const [role,cookie]of [["Guest",""],["Tourist",cookies.Tourist],["Guide",cookies.Guide]])for(const kind of ["peaks","routes"]){
      const id=kind==="peaks"?peak.id:created.id;
      for(const method of ["GET","POST","PUT","DELETE"]){
        const response=await request(`/api/admin/catalog/${kind}${method==="POST"?"":"/"+id}`,cookie,method,method==="GET"?undefined:method==="DELETE"?{confirm:id}:kind==="peaks"?common:route);
        check(response.status===(cookie?403:401),`${role} denied ${method} ${kind}`);
      }
    }
    check((await request("/api/admin/catalog/routes",admin,"POST",route,"https://untrusted.example")).status===403,"cross-origin write denied");
    check(!(await publicItems("q="+route.slug)).some(x=>x.id===created.id),"draft absent from public search");
    check(!await visible(route.slug,route.nameRu),"draft inaccessible by direct route URL");
    for(const [patch,field]of [[{slug:"Bad slug"},"slug"],[{nameKk:""},"nameKk"],[{startLatitude:91,startLongitude:77},"startLatitude"],[{startLatitude:43},"startLatitude"],[{distanceKm:-1},"distanceKm"],[{durationHours:0},"durationHours"],[{distanceKm:"   "},"distanceKm"],[{difficultyScaleEn:""},"difficultyScaleEn"],[{informationSource:"javascript:alert(1)"},"informationSource"]] as const){
      const result=await data(await request("/api/admin/catalog/routes/"+created.id,admin,"PUT",{...route,...patch}),422,"invalid "+field+" rejected");check(result.field===field,"validation identifies "+field);
    }
    await data(await request("/api/admin/catalog/routes",admin,"POST",route),409,"duplicate route slug rejected");
    await data(await request("/api/admin/catalog/peaks",admin,"POST",common),409,"duplicate peak slug rejected");
    await data(await request("/api/admin/catalog/routes/"+created.id,admin,"PUT",{...route,status:"PUBLISHED",photos:[]}),422,"publication requires photo");
    await data(await request("/api/admin/catalog/peaks/"+peak.id,admin,"PUT",{...common,status:"PUBLISHED",elevationM:3000,latitude:43.1,longitude:77.1}),200,"Admin publishes peak");
    route={...route,status:"PUBLISHED"};
    await data(await request("/api/admin/catalog/routes/"+created.id,admin,"PUT",route),200,"Admin publishes route");
    check(await visible(route.slug,route.nameRu),"visitor sees published route page");
    check((await (await request("/peaks/"+common.slug)).text()).includes(route.nameRu),"peak page lists published linked route");
    for(const q of [route.nameKk,route.nameRu,route.nameEn,common.districtKk,common.districtRu,common.districtEn,common.nameKk,common.nameRu,common.nameEn,route.nameEn.toUpperCase()])check((await publicItems("q="+encodeURIComponent(q))).some(x=>x.id===created.id),"search matches "+q);
    check((await publicItems("q="+route.slug+"&difficulty=HARD")).length===0,"nonmatching filter excludes route");
    check((await publicItems("q="+encodeURIComponent(route.nameEn)+"&difficulty=MODERATE&routeType=OUT_AND_BACK")).some(x=>x.id===created.id),"combined filters find route");
    check(!(await publicItems("q="+encodeURIComponent(route.nameEn)+"&routeType=LOOP")).some(x=>x.id===created.id),"route type filter excludes different type");
    route={...route,nameRu:"Обновлённый маршрут "+prefix};
    await data(await request("/api/admin/catalog/routes/"+created.id,admin,"PUT",route),200,"Admin edits route");
    check(await visible(route.slug,route.nameRu),"edit reflected on public page");
    const dependency=await data(await request("/api/admin/catalog/peaks/"+peak.id,admin,"DELETE",{confirm:peak.id}),409,"linked peak deletion blocked");check(dependency.code==="dependencies","dependency error suggests archive");
    for(const status of ["DRAFT","ARCHIVED"]){
      await data(await request("/api/admin/catalog/routes/"+created.id,admin,"PUT",{...route,status}),200,"Admin changes status to "+status);
      check(!await visible(route.slug,route.nameRu),status+" unavailable by direct URL");check(!(await publicItems("q="+prefix)).some(x=>x.id===created.id),status+" absent from catalogue");
    }
    await data(await request("/api/admin/catalog/peaks/"+peak.id,admin,"PUT",{...common,status:"ARCHIVED"}),200,"peak can be archived with linked routes");
    check(!(await(await request("/peaks/"+common.slug)).text()).includes(common.descriptionRu),"archived peak inaccessible by direct URL");
    await data(await request("/api/admin/catalog/routes/"+created.id,admin,"DELETE",{confirm:"incorrect"}),422,"deletion needs matching confirmation");
    await data(await request("/api/admin/catalog/routes/"+created.id,admin,"DELETE",{confirm:created.id}),200,"Admin deletes route without dependencies");ownedRoutes.splice(ownedRoutes.indexOf(created.id),1);
    await data(await request("/api/admin/catalog/peaks/"+peak.id,admin,"DELETE",{confirm:peak.id}),200,"Admin deletes peak after route removed");ownedPeaks.splice(ownedPeaks.indexOf(peak.id),1);
    const standalone=await data(await request("/api/admin/catalog/routes",admin,"POST",{...common,nameEn:"Restart "+prefix+"-standalone",slug:prefix+"-standalone",status:"PUBLISHED"}),201,"route without peak can be published");ownedRoutes.push(standalone.id);
    await db.user.update({where:{id:ownedUsers[2]},data:{role:"Tourist"}});
    check((await request("/api/admin/catalog/routes",admin)).status===403,"role revocation affects existing session");
    check(hash(await db.user.findMany({where:{id:{notIn:ownedUsers}},orderBy:{id:"asc"}}))===hash(originalUsers),"all pre-existing user records preserved");
    check(hash(await db.account.findMany({where:{userId:{notIn:ownedUsers}},orderBy:{id:"asc"}}))===hash(originalAccounts),"all pre-existing account records and password hashes preserved");
    await mkdir(".auth-test",{recursive:true});await writeFile(marker,JSON.stringify({id:standalone.id,slug:standalone.slug,name:standalone.nameRu}));keepRestart=true;
    console.log(`Completed ${checks} checks. Restart the app, then run test:catalog -- after-restart.`);
  }
}finally{
  await db.route.deleteMany({where:{id:{in:keepRestart?ownedRoutes.slice(0,-1):ownedRoutes}}});
  await db.peak.deleteMany({where:{id:{in:ownedPeaks}}});await db.user.deleteMany({where:{id:{in:ownedUsers}}});await db.$disconnect();
}
