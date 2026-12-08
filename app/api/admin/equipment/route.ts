import { rentalApi } from "@/lib/rental-api";
import { saveEquipment } from "@/lib/rentals";
import { db } from "@/lib/db";
export async function GET(r:Request){return rentalApi(r,async()=>db.equipment.findMany({orderBy:{createdAt:"desc"}}),["Admin"]);}
export async function POST(r:Request){return rentalApi(r,(a,b)=>saveEquipment(a,b),["Admin"]);}
