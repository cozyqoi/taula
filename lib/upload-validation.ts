import sharp from "sharp";
import { parseGpx } from "./gpx";
import { CatalogError } from "./catalog-validation";
export { MAX_FILE_BYTES } from "./upload-limits";
export async function validatePhoto(bytes:Buffer){
  try{
    const image=sharp(bytes,{limitInputPixels:40000000,failOn:"warning"});
    const info=await image.metadata();
    if(!["jpeg","png","webp"].includes(info.format??"")||(info.pages??1)>1||!info.width||!info.height||info.width>12000||info.height>12000)throw new Error();
    // Full decode + re-encode also rejects truncated files and strips EXIF and appended payloads.
    return await image.rotate().webp({quality:90}).toBuffer();
  }catch{throw new CatalogError("invalidPhoto");}
}
export function validateGpx(bytes:Buffer){
  try{parseGpx(bytes);}catch{throw new CatalogError("invalidGpx");}
}
