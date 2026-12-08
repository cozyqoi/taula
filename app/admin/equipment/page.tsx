import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { EquipmentAdmin } from "@/app/components/equipment-admin";
export default async function Page(){await requireUser("Admin");const items=await db.equipment.findMany({orderBy:{createdAt:"desc"}});return <EquipmentAdmin items={JSON.parse(JSON.stringify(items))}/>;}
