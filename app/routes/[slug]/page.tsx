import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { CatalogDetail } from "@/app/components/catalog-view";
export default async function RoutePage({params}:{params:Promise<{slug:string}>}) {
  await connection();
  const {slug}=await params;const item=await db.route.findFirst({where:{slug,status:"PUBLISHED"},include:{peak:true}});if(!item)notFound();
  if(item.peak?.status!=="PUBLISHED")item.peak=null;
  return <main id="main" className="shell py-16 lg:py-24"><CatalogDetail kind="routes" item={JSON.parse(JSON.stringify(item))}/></main>;
}
