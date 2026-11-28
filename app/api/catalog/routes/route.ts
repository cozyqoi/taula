import { db } from "@/lib/db";
import { publicRouteWhere } from "@/lib/catalog-query";
export async function GET(request:Request) {
  try {
    const items=await db.route.findMany({where:publicRouteWhere(new URL(request.url).searchParams),orderBy:{nameEn:"asc"}});
    return Response.json(items,{headers:{"Cache-Control":"no-store"}});
  }catch{return Response.json({code:"unavailable"},{status:503});}
}
