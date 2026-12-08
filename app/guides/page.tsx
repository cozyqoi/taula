import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { guideSelect,guideWhere } from "@/lib/guides";
import { GuidesView } from "@/app/components/guides-view";
import { CatalogState } from "@/app/components/catalog-view";
async function Guides({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  await connection();const params=await searchParams;
  const filters={q:typeof params.q==="string"?params.q:"",language:typeof params.language==="string"?params.language:""};
  const items=await db.guideProfile.findMany({where:guideWhere(new URLSearchParams(filters)),select:guideSelect,orderBy:[{publicName:"asc"},{userId:"asc"}]});
  return <GuidesView key={JSON.stringify(filters)} items={JSON.parse(JSON.stringify(items))} filters={filters}/>;
}
export default function Page(props:Parameters<typeof Guides>[0]) {return <Suspense fallback={<CatalogState/>}><Guides {...props}/></Suspense>;}
