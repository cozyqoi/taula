import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { CatalogEditor } from "@/app/components/catalog-admin";
import { peakInclude,routeInclude } from "@/lib/catalog-includes";
async function Editor({params}:{params:Promise<{kind:string;id:string}>}) {
  await requireUser("Admin");const {kind,id}=await params;if(kind!=="peaks"&&kind!=="routes")notFound();
  const item=id==="new"?undefined:kind==="peaks"?await db.peak.findUnique({where:{id},include:peakInclude}):await db.route.findUnique({where:{id},include:routeInclude});
  if(id!=="new"&&!item)notFound();
  const peaks=kind==="routes"?await db.peak.findMany({orderBy:{nameEn:"asc"}}):[];
  const collections=await db.collection.findMany({orderBy:{createdAt:"asc"}});
  return <CatalogEditor key={item?`${item.id}:${item.updatedAt.toISOString()}`:"new"} kind={kind} item={item?JSON.parse(JSON.stringify(item)):undefined} peaks={JSON.parse(JSON.stringify(peaks))} collections={collections}/>;
}

export default function Page(props:Parameters<typeof Editor>[0]){return <Suspense fallback={<CatalogState/>}><Editor {...props}/></Suspense>;}
