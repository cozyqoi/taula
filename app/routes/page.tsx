import { withRouteRatings } from "@/lib/reviews";
import { currentUser } from "@/lib/access";
import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { db } from "@/lib/db";
import { publicRouteWhere } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog-shared";
import { CatalogView } from "../components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function Routes({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;const filters={q:typeof params.q==="string"?params.q:"",difficulty:typeof params.difficulty==="string"?params.difficulty:"",collection:typeof params.collection==="string"?params.collection:""};
  const actor=await currentUser();
  const completed=actor?.role==="Tourist"&&params.completed==="1";
  const completions=actor?.role==="Tourist"?await db.routeCompletion.findMany({where:{touristId:actor.id},select:{routeId:true}}):[];
  const items=await db.route.findMany({where:{...publicRouteWhere(new URLSearchParams(filters)),...(completed?{id:{in:completions.map(c=>c.routeId)}}:{})},orderBy:{nameEn:"asc"},include:routeInclude});
  const collections=await db.collection.findMany({orderBy:{createdAt:"asc"}});
  return <CatalogView key={JSON.stringify([filters,completed])} tourist={actor?.role==="Tourist"} completedIds={completions.map(c=>c.routeId)} filters={{...filters,completed:completed?"1":""}} items={JSON.parse(JSON.stringify(await withRouteRatings(items.map(publicRoute)))) as CatalogItem[]} collections={collections}/>;
}

export default function Page(props:Parameters<typeof Routes>[0]){return <Suspense fallback={<CatalogState/>}><Routes {...props}/></Suspense>;}
