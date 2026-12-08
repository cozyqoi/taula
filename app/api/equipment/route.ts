import { db } from "@/lib/db";
import { equipmentWhere } from "@/lib/rentals";
export async function GET(request:Request){return Response.json(await db.equipment.findMany({where:equipmentWhere(new URL(request.url).searchParams),orderBy:{nameEn:"asc"}}),{headers:{"Cache-Control":"no-store"}});}
