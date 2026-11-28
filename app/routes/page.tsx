import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { db } from "@/lib/db";
import { publicRouteWhere } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog-shared";
import { CatalogView } from "../components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function Routes({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;const filters={q:typeof params.q==="string"?params.q:"",difficulty:typeof params.difficulty==="string"?params.difficulty:"",collection:typeof params.collection==="string"?params.collection:""};
  const items=await db.route.findMany({where:publicRouteWhere(new URLSearchParams(filters)),orderBy:{nameEn:"asc"},include:routeInclude});
  const collections=await db.collection.findMany({orderBy:{createdAt:"asc"}});
  return <CatalogView key={JSON.stringify(filters)} filters={filters} items={JSON.parse(JSON.stringify(items.map(publicRoute))) as CatalogItem[]} collections={collections}/>;
}

export default function Page(props:Parameters<typeof Routes>[0]){return <Suspense fallback={<CatalogState/>}><Routes {...props}/></Suspense>;}
