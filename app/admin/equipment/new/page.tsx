import { requireUser } from "@/lib/access";
import { EquipmentEditor } from "@/app/components/equipment-admin";
export default async function Page(){await requireUser("Admin");return <EquipmentEditor/>;}
