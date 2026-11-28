import { db } from "@/lib/db";
import { publicRouteWhere } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog-shared";
import { CatalogView } from "../components/catalog-view";
export default async function Routes({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;const filters={q:typeof params.q==="string"?params.q:"",difficulty:typeof params.difficulty==="string"?params.difficulty:"",routeType:typeof params.routeType==="string"?params.routeType:""};
  const items=await db.route.findMany({where:publicRouteWhere(new URLSearchParams(filters)),orderBy:{nameEn:"asc"}});
  return <CatalogView key={JSON.stringify(filters)} filters={filters} items={JSON.parse(JSON.stringify(items)) as CatalogItem[]}/>;
}
