import { Suspense } from "react";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { getRentalSettings } from "@/lib/rentals";
import { RentalCheckout } from "../../components/rental-checkout";
import { CatalogState } from "../../components/catalog-view";
async function Checkout(){const actor=await currentUser();const [equipment,settings]=await Promise.all([db.equipment.findMany({where:{status:"PUBLISHED"}}),getRentalSettings()]);return <RentalCheckout equipment={JSON.parse(JSON.stringify(equipment))} settings={settings} role={actor?.role}/>;}
export default function Page(){return <Suspense fallback={<CatalogState/>}><Checkout/></Suspense>;}
