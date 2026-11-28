import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { CatalogError, validateCatalog } from "@/lib/catalog-validation";
import { revalidatePath } from "next/cache";
type Context={params:Promise<{kind:string;path?:string[]}>};
async function handle(request:Request,context:Context) {
  const actor=await currentUser();
  if(!actor||actor.role!=="Admin")return Response.json({code:"forbidden"},{status:actor?403:401});
  const {kind,path=[]}=await context.params;
  if((kind!=="peaks"&&kind!=="routes")||path.length>1)return Response.json({code:"missing"},{status:404});
  const id=path[0];
  try {
    if(request.method==="GET") {
      const item=kind==="peaks" ? id?await db.peak.findUnique({where:{id}}):await db.peak.findMany({orderBy:{updatedAt:"desc"}})
        :id?await db.route.findUnique({where:{id}}):await db.route.findMany({orderBy:{updatedAt:"desc"}});
      return Response.json(item??{code:"missing"},{status:item?200:404,headers:{"Cache-Control":"no-store"}});
    }
    // Cookie-authenticated writes must originate from this application, including direct requests.
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)
      return Response.json({code:"forbidden"},{status:403});
    if(request.method==="DELETE") {
      if(!id)return Response.json({code:"missing"},{status:404});
      const body=await request.json();if(body.confirm!==id)throw new CatalogError("confirmation");
      // FK RESTRICT also protects against a route being linked concurrently with deletion.
      if(kind==="peaks")await db.peak.delete({where:{id}});else await db.route.delete({where:{id}});
    } else {
      if((request.method==="POST"&&id)||(request.method==="PUT"&&!id))throw new CatalogError("invalid");
      const raw=await request.text();if(raw.length>300000)throw new CatalogError("invalid");
      const validated=validateCatalog(JSON.parse(raw),kind);
      const result=validated.kind==="peaks"
        ?id?await db.peak.update({where:{id},data:validated.data}):await db.peak.create({data:validated.data})
        :id?await db.route.update({where:{id},data:validated.data}):await db.route.create({data:validated.data});
      revalidatePath("/routes","layout");revalidatePath("/peaks","layout");revalidatePath("/admin");
      return Response.json(result,{status:id?200:201});
    }
    revalidatePath("/routes","layout");revalidatePath("/peaks","layout");revalidatePath("/admin");
    return Response.json({code:"deleted"});
  }catch(error) {
    if(error instanceof CatalogError)return Response.json({code:error.code,field:error.field},{status:422});
    const code=(error as {code?:string}).code;
    if(code==="P2002")return Response.json({code:"duplicate",field:"slug"},{status:409});
    if(code==="P2003")return Response.json({code:request.method==="DELETE"?"dependencies":"peakMissing"},{status:409});
    if(code==="P2025")return Response.json({code:"missing"},{status:404});
    if(error instanceof SyntaxError)return Response.json({code:"invalid"},{status:422});
    console.error("Catalog operation failed",error);
    return Response.json({code:"unavailable"},{status:503});
  }
}
export const GET=handle,POST=handle,PUT=handle,DELETE=handle;
