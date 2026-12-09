import { difficulties, statuses, type Kind, type Photo } from "./catalog-shared";
export class CatalogError extends Error {
  constructor(public code:string, public field?:string) { super(code); }
}
const invalid=(field:string):never=>{throw new CatalogError("invalid",field);};
function text(data:Record<string,unknown>,key:string,required=false,max=20000):string|null {
  const value=data[key];
  if(value===undefined||value===null||value==="") {if(required)invalid(key);return null;}
  if(typeof value!=="string"||value.trim().length>max)invalid(key);
  const result=(value as string).trim(); if(required&&!result)invalid(key);return result||null;
}
function number(data:Record<string,unknown>,key:string,min:number,max:number,positive=false) {
  const raw=data[key];if(raw===undefined||raw===null||raw==="")return null;
  if(typeof raw!=="number"&&typeof raw!=="string")invalid(key);
  if(typeof raw==="string"&&(!raw.trim()||!/^[-+]?\d+(\.\d+)?$/.test(raw)))invalid(key);
  const value=Number(raw);if(!Number.isFinite(value)||value<min||value>max||(positive&&value===0))invalid(key);return value;
}
function choice<T extends string>(data:Record<string,unknown>,key:string,values:readonly T[],required=false):T|null {
  const value=text(data,key,required,128); if(value&&!values.includes(value as T))invalid(key);return value as T|null;
}
export function safeUrl(value:string) {try {const url=new URL(value);return ["http:","https:"].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}}
function url(data:Record<string,unknown>,key:string,required=false) {const value=text(data,key,required,2048);if(value&&!safeUrl(value))invalid(key);return value;}
export function validateCatalog(input:unknown,kind:Kind) {
  if(!input||typeof input!=="object"||Array.isArray(input))invalid("form");
  const d=input as Record<string,unknown>;
  const slug=text(d,"slug",true,100)!;if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))invalid("slug");
  const status=choice(d,"status",statuses,true)!;
  const translations={} as Record<`${"name"|"description"|"district"}${"Kk"|"Ru"|"En"}`,string>;
  for(const field of ["name","description","district"] as const)for(const lang of ["Kk","Ru","En"] as const) {
    const key=`${field}${lang}` as const; translations[key]=text(d,key,true,field==="description"?20000:200)!;
  }
  let rawPhotos=d.photos??[];
  if(typeof rawPhotos==="string")try{rawPhotos=JSON.parse(rawPhotos);}catch{invalid("photos");}
  if(!Array.isArray(rawPhotos)||rawPhotos.length>10)invalid("photos");
  const photos=(rawPhotos as unknown[]).map((raw):Photo=>{
    if(!raw||typeof raw!=="object"||Array.isArray(raw))invalid("photos");
    const p=raw as Record<string,unknown>;
    const image=text(p,"url",true,2048)!;
    const assetId=text(p,"assetId",false,128);
    if(!safeUrl(image)&&!/^\/images\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/.test(image)&&!(assetId&&image===`/api/files/${assetId}`))invalid("photos");
    const origin=choice(p,"origin",["OWN","EXTERNAL"] as const)??"EXTERNAL";
    const external=origin==="EXTERNAL";
    return {url:image,origin,...(assetId?{assetId}:{}),source:url(p,"source",external)??"",attribution:text(p,"attribution",external,500)??"",license:text(p,"license",external,200)??"",licenseUrl:url(p,"licenseUrl")??""};
  });
  const informationSource=url(d,"informationSource");
  if(status==="PUBLISHED"&&!photos.length)throw new CatalogError("publication","photos");
  const common={slug,status,...translations,photos,informationSource};
  if(kind==="peaks") {
    const latitude=number(d,"latitude",-90,90),longitude=number(d,"longitude",-180,180);
    if((latitude===null)!==(longitude===null))invalid("latitude");
    return {kind, data:{...common,elevationM:number(d,"elevationM",0,9000,true),latitude,longitude}} as const;
  }
  const difficulty=choice(d,"difficulty",difficulties);
  const notes={} as Record<`${"season"|"difficultyScale"}${"Kk"|"Ru"|"En"}`,string|null>;
  for(const field of ["season","difficultyScale"] as const)for(const lang of ["Kk","Ru","En"] as const) {
    const key=`${field}${lang}` as const;notes[key]=text(d,key,field==="difficultyScale"&&!!difficulty,2000);
  }
  const startLatitude=number(d,"startLatitude",-90,90),startLongitude=number(d,"startLongitude",-180,180);
  const finishLatitude=number(d,"finishLatitude",-90,90),finishLongitude=number(d,"finishLongitude",-180,180);
  if((startLatitude===null)!==(startLongitude===null))invalid("startLatitude");
  if((finishLatitude===null)!==(finishLongitude===null))invalid("finishLatitude");
  return {kind,data:{...common,...notes,peakId:text(d,"peakId",false,128),difficulty,startLatitude,startLongitude,finishLatitude,finishLongitude,
    distanceKm:number(d,"distanceKm",0,10000),elevationGainM:number(d,"elevationGainM",0,100000),elevationLossM:number(d,"elevationLossM",0,100000),elevationMinM:number(d,"elevationMinM",-12000,100000),elevationMaxM:number(d,"elevationMaxM",-12000,100000),durationHours:number(d,"durationHours",0,10000,true)}} as const;
}
