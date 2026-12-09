import { withRouteRatings } from "@/lib/reviews";
import { db } from "@/lib/db";
import { publicRouteWhere } from "@/lib/catalog-query";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
export async function GET(request:Request) {
  try {
    const items=await db.route.findMany({where:publicRouteWhere(new URL(request.url).searchParams),orderBy:{nameEn:"asc"},include:routeInclude});
    return Response.json(await withRouteRatings(items.map(publicRoute)),{headers:{"Cache-Control":"no-store"}});
  }catch{return Response.json({code:"unavailable"},{status:503});}
}
