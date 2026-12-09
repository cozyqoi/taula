import "server-only";
import { mkdir,readFile,writeFile,unlink,stat } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { CatalogError } from "./catalog-validation";
import { MAX_FILE_BYTES,validatePhoto,validateGpx } from "./upload-validation";

const root=path.resolve(process.cwd(),"storage/uploads");
export async function readUpload(key:string,maxBytes?:number){
  if(!/^[a-f0-9-]{36}\.(webp|gpx)$/.test(key))throw new Error("Invalid storage key");
  if(maxBytes!==undefined&&(await stat(path.join(root,key))).size>maxBytes)throw new CatalogError("fileTooLarge");
  return readFile(path.join(root,key));
}
// Bound the multipart body itself before parsing, including requests without Content-Length.
export async function uploadForm(request:Request){
  const reader=request.body?.getReader();if(!reader)throw new CatalogError("invalidFile");
  const chunks:Uint8Array[]=[];let length=0;
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_FILE_BYTES+65536){await reader.cancel();throw new CatalogError("fileTooLarge");}chunks.push(value);}
  try{return await new Response(Buffer.concat(chunks),{headers:{"Content-Type":request.headers.get("content-type")??""}}).formData();}
  catch{throw new CatalogError("invalidFile");}
}
export async function storeUpload(file:File,kind:"PHOTO"|"GPX",uploadedById:string){
  if(file.size>MAX_FILE_BYTES)throw new CatalogError("fileTooLarge");
  if(!file.size)throw new CatalogError("invalidFile");
  let bytes=Buffer.from(await file.arrayBuffer());
  if(kind==="PHOTO")bytes=await validatePhoto(bytes);
  else {if(!/\.gpx$/i.test(file.name))throw new CatalogError("invalidGpx");validateGpx(bytes);}
  const storageKey=`${randomUUID()}.${kind==="PHOTO"?"webp":"gpx"}`;
  const originalName=file.name.split(/[\\/]/).pop()!.replace(/[\x00-\x1f\x7f]/g,"").slice(0,180)||"upload";
  await mkdir(root,{recursive:true});await writeFile(path.join(root,storageKey),bytes,{flag:"wx"});
  try{return await db.uploadAsset.create({data:{kind,storageKey,originalName,contentType:kind==="PHOTO"?"image/webp":"application/gpx+xml",byteSize:bytes.length,uploadedById},select:{id:true,originalName:true,contentType:true,byteSize:true,kind:true}});}
  catch(error){await unlink(path.join(root,storageKey));throw error;}
}
