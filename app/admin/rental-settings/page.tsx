import { requireUser } from "@/lib/access";
import { getRentalSettings } from "@/lib/rentals";
import { RentalSettingsEditor } from "@/app/components/equipment-admin";
export default async function Page(){await requireUser("Admin");return <RentalSettingsEditor settings={await getRentalSettings()}/>;}
