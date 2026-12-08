import { db } from "@/lib/db";
import { guideSelect,guideWhere } from "@/lib/guides";
export async function GET(request:Request) {
  const items=await db.guideProfile.findMany({where:guideWhere(new URL(request.url).searchParams),select:guideSelect,orderBy:[{publicName:"asc"},{userId:"asc"}]});
  return Response.json(items,{headers:{"Cache-Control":"no-store"}});
}
