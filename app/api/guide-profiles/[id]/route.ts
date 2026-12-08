import { hikeApi } from "@/lib/hike-api";
import { authorizeGuideProfile,guideSelect,saveGuideProfile } from "@/lib/guides";
import { db } from "@/lib/db";
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,{params}:Context) {
  const {id}=await params;return hikeApi(request,async actor=>{
    await authorizeGuideProfile(actor,id);
    return db.guideProfile.findUnique({where:{userId:id},select:guideSelect});
  });
}
export async function PUT(request:Request,{params}:Context) {
  const {id}=await params;return hikeApi(request,(actor,body)=>saveGuideProfile(actor,id,body));
}
