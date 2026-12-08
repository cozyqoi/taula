import { currentUser } from "./access";
import { HikeError,type Actor } from "./hikes";
import { revalidatePath } from "next/cache";
export async function rentalApi(request:Request,run:(actor:Actor,body:Record<string,unknown>)=>Promise<unknown>,roles:string[]=["Tourist","Admin"]){
  try{
    const user=await currentUser();if(roles.length&&(!user||!roles.includes(user.role)))throw new HikeError("forbidden",user?403:401);
    let body:Record<string,unknown>={};
    if(request.method!=="GET"){
      if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)throw new HikeError("forbidden",403);
      // Bound reads before JSON parsing, including chunked bodies.
      const reader=request.body?.getReader();if(!reader)throw new HikeError("invalid");let bytes=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>180000){await reader.cancel();throw new HikeError("invalid");}chunks.push(value);}
      body=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!body||typeof body!=="object"||Array.isArray(body))throw new HikeError("invalid");
    }
    const result=await run(user??{id:"",role:"Tourist"},body);
    if(!["GET"].includes(request.method))for(const path of ["/equipment","/admin/equipment","/admin/rentals","/account"])revalidatePath(path,"layout");
    return Response.json(result,{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    if(error instanceof HikeError)return Response.json({code:error.code},{status:error.status});
    if(error instanceof SyntaxError)return Response.json({code:"invalid"},{status:422});
    const code=(error as {code?:string}).code;
    if(code==="P2025")return Response.json({code:"missing"},{status:404});
    if(code==="P2003")return Response.json({code:"hasHistory"},{status:409});
    // Do not log request bodies, Prisma errors, phone numbers or addresses.
    return Response.json({code:"unavailable"},{status:503});
  }
}
