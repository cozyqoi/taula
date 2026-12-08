import { requireUser } from "@/lib/access";
import { listRentals } from "@/lib/rentals";
import { RentalOrders } from "@/app/components/rental-orders";
export default async function Page(){const actor=await requireUser("Admin");return <RentalOrders orders={JSON.parse(JSON.stringify(await listRentals(actor)))} admin/>;}
