import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude } from "@/lib/hikes";
import { HikeManager } from "@/app/components/hike-manager";
import { CatalogState } from "@/app/components/catalog-view";
async function Manager(){
  const actor=await requireUser();if(actor.role!=="Guide"&&actor.role!=="Admin")redirect("/account?notice=forbidden");
  const items=await db.hike.findMany({where:actor.role==="Admin"?{}:{guideId:actor.id},include:hikeInclude,orderBy:{startsAt:"desc"}});
  const routes=await db.route.findMany({where:{status:"PUBLISHED"},select:{id:true,nameKk:true,nameRu:true,nameEn:true},orderBy:{nameEn:"asc"}});
  return <HikeManager items={JSON.parse(JSON.stringify(items.map(hikeDTO)))} routes={routes} admin={actor.role==="Admin"}/>;
}
export default function Page(){return <Suspense fallback={<CatalogState/>}><Manager/></Suspense>;}
