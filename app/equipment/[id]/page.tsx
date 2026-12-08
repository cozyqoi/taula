import { Suspense } from "react";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { EquipmentDetail } from "../../components/equipment-view";
import { CatalogState } from "../../components/catalog-view";
async function Detail({params}:{params:Promise<{id:string}>}){const {id}=await params,actor=await currentUser();const item=await db.equipment.findFirst({where:{id,...(actor?.role==="Admin"?{}:{status:"PUBLISHED"})}});if(!item)notFound();return <EquipmentDetail item={JSON.parse(JSON.stringify(item))}/>;}
export default function Page(props:Parameters<typeof Detail>[0]){return <Suspense fallback={<CatalogState/>}><Detail {...props}/></Suspense>;}
