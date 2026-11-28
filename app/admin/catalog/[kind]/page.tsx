import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { CatalogAdminList } from "@/app/components/catalog-admin";
async function CatalogAdmin({params}:{params:Promise<{kind:string}>}) {
  await requireUser("Admin");const {kind}=await params;if(kind!=="peaks"&&kind!=="routes")notFound();
  const items=kind==="peaks"?await db.peak.findMany({orderBy:{updatedAt:"desc"}}):await db.route.findMany({orderBy:{updatedAt:"desc"}});
  return <CatalogAdminList kind={kind} items={JSON.parse(JSON.stringify(items))}/>;
}

export default function Page(props:Parameters<typeof CatalogAdmin>[0]){return <Suspense fallback={<CatalogState/>}><CatalogAdmin {...props}/></Suspense>;}
