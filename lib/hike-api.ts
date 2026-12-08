import { currentUser } from "./access";
import { HikeError } from "./hikes";
import { revalidatePath } from "next/cache";
export async function hikeApi(request:Request,run:(actor:NonNullable<Awaited<ReturnType<typeof currentUser>>>,body:Record<string,unknown>)=>Promise<unknown>) {
  try {
    const actor=await currentUser();if(!actor)throw new HikeError("forbidden",401);
    let body:Record<string,unknown>={};
    if(request.method!=="GET"){
      if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)throw new HikeError("forbidden",403);
      const text=await request.text();if(text.length>180000)throw new HikeError("invalid");
      body=JSON.parse(text);if(!body||Array.isArray(body)||typeof body!=="object")throw new HikeError("invalid");
    }
    const result=await run(actor,body);
    if(request.method!=="GET")for(const path of ["/guides","/hikes","/guide","/account","/routes","/admin/guides"])revalidatePath(path,"layout");
    return Response.json(result,{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    if(error instanceof HikeError)return Response.json({code:error.code},{status:error.status});
    if(error instanceof SyntaxError)return Response.json({code:"invalid"},{status:422});
    const code=(error as {code?:string}).code;
    if(code==="P2003")return Response.json({code:"useCancel"},{status:409});
    if(code==="P2025")return Response.json({code:"missing"},{status:404});
    console.error("Hike operation failed",error);return Response.json({code:"unavailable"},{status:503});
  }
}
