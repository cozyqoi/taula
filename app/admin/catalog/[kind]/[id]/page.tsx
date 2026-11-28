import { notFound } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { CatalogEditor } from "@/app/components/catalog-admin";
export default async function Editor({params}:{params:Promise<{kind:string;id:string}>}) {
  await requireUser("Admin");const {kind,id}=await params;if(kind!=="peaks"&&kind!=="routes")notFound();
  const item=id==="new"?undefined:kind==="peaks"?await db.peak.findUnique({where:{id}}):await db.route.findUnique({where:{id}});
  if(id!=="new"&&!item)notFound();
  const peaks=kind==="routes"?await db.peak.findMany({orderBy:{nameEn:"asc"}}):[];
  return <CatalogEditor key={item?`${item.id}:${item.updatedAt.toISOString()}`:"new"} kind={kind} item={item?JSON.parse(JSON.stringify(item)):undefined} peaks={JSON.parse(JSON.stringify(peaks))}/>;
}
