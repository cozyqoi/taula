import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { CatalogDetail } from "@/app/components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function PeakPage({params}:{params:Promise<{slug:string}>}) {
  await connection();
  const {slug}=await params;const item=await db.peak.findFirst({where:{slug,status:"PUBLISHED"},include:{routes:{where:{status:"PUBLISHED"},orderBy:{nameEn:"asc"},include:routeInclude}}});if(!item)notFound();
  return <main id="main" className="shell py-16 lg:py-24"><CatalogDetail kind="peaks" item={JSON.parse(JSON.stringify(item))} related={JSON.parse(JSON.stringify(item.routes.map(publicRoute)))}/></main>;
}

export default function Page(props:Parameters<typeof PeakPage>[0]){return <Suspense fallback={<CatalogState/>}><PeakPage {...props}/></Suspense>;}
