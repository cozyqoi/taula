import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { EquipmentEditor } from "@/app/components/equipment-admin";
export default async function Page({params}:{params:Promise<{id:string}>}){await requireUser("Admin");const {id}=await params,item=await db.equipment.findUnique({where:{id}});if(!item)notFound();return <EquipmentEditor item={JSON.parse(JSON.stringify(item))}/>;}
