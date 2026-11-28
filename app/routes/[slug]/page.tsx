import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { CatalogDetail } from "@/app/components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function RoutePage({params}:{params:Promise<{slug:string}>}) {
  await connection();
  const {slug}=await params;const item=await db.route.findFirst({where:{slug,status:"PUBLISHED"},include:routeInclude});if(!item)notFound();
  return <main id="main" className="shell py-16 lg:py-24"><CatalogDetail kind="routes" item={JSON.parse(JSON.stringify(publicRoute(item)))}/></main>;
}

export default function Page(props:Parameters<typeof RoutePage>[0]){return <Suspense fallback={<CatalogState/>}><RoutePage {...props}/></Suspense>;}
