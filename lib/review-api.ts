import { currentUser } from "./access";
import { ReviewError } from "./review-shared";
import { revalidatePath } from "next/cache";
import { connection } from "next/server";
export async function reviewApi(request:Request,access:"public"|"user"|"admin",run:(actor:NonNullable<Awaited<ReturnType<typeof currentUser>>>|null,body:Record<string,unknown>)=>Promise<unknown>){
 await connection();
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 try{
  const actor=access==="public"?null:await currentUser();if(access!=="public"&&!actor)throw new ReviewError("forbidden",401);if(access==="admin"&&actor?.role!=="Admin")throw new ReviewError("forbidden",403);
  let body:Record<string,unknown>={};if(request.method!=="GET"){
   if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)throw new ReviewError("forbidden",403);
   const text=await request.text();if(text.length>20000)throw new ReviewError("invalid");const parsed=JSON.parse(text);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new ReviewError("invalid");body=parsed;
  }
  const result=await run(actor,body);if(request.method!=="GET")for(const path of ["/routes","/peaks","/account","/admin/reviews"])revalidatePath(path,"layout");
  return Response.json(result,{headers});
 }catch(error){
  if(error instanceof ReviewError)return Response.json({code:error.code},{status:error.status,headers});
  if(error instanceof SyntaxError)return Response.json({code:"invalid"},{status:422,headers});
  const code=(error as {code?:string}).code;if(code==="P2002")return Response.json({code:"duplicate"},{status:409,headers});if(code==="P2025"||code==="P2003")return Response.json({code:"missing"},{status:404,headers});
  // Never log comment bodies, account fields or moderation reasons.
  console.error("Review operation failed",code??"unknown");return Response.json({code:"unavailable"},{status:503,headers});
 }
}
