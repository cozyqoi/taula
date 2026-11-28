import { currentUser } from "@/lib/access";
import { CatalogError } from "@/lib/catalog-validation";
import { storeUpload,uploadForm } from "@/lib/upload-storage";
export async function POST(request:Request){
  const actor=await currentUser();if(!actor||actor.role!=="Admin")return Response.json({code:"forbidden"},{status:actor?403:401});
  if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)return Response.json({code:"forbidden"},{status:403});
  try{
    const form=await uploadForm(request),file=form.get("file"),kind=form.get("kind");
    if(!(file instanceof File)||(kind!=="PHOTO"&&kind!=="GPX"))throw new CatalogError("invalidFile");
    const asset=await storeUpload(file,kind,actor.id);return Response.json({...asset,url:`/api/files/${asset.id}`},{status:201});
  }catch(error){if(error instanceof CatalogError)return Response.json({code:error.code},{status:422});console.error("Upload failed",error);return Response.json({code:"unavailable"},{status:503});}
}
