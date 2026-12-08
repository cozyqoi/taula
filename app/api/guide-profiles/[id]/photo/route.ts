import { currentUser } from "@/lib/access";
import { authorizeGuideProfile } from "@/lib/guides";
import { HikeError } from "@/lib/hikes";
import { CatalogError } from "@/lib/catalog-validation";
import { storeUpload,uploadForm } from "@/lib/upload-storage";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const actor=await currentUser();if(!actor)throw new HikeError("forbidden",401);
    const {id}=await params;await authorizeGuideProfile(actor,id);
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)throw new HikeError("forbidden",403);
    const form=await uploadForm(request),file=form.get("file");
    if(!(file instanceof File))throw new CatalogError("invalidFile");
    const asset=await storeUpload(file,"PHOTO",actor.id);
    return Response.json({...asset,url:`/api/files/${asset.id}`},{status:201,headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    if(error instanceof HikeError)return Response.json({code:error.code},{status:error.status});
    if(error instanceof CatalogError)return Response.json({code:error.code},{status:422});
    console.error("Guide photo upload failed",error);return Response.json({code:"unavailable"},{status:503});
  }
}
