"use client";
import Image from "next/image";
import { useEffect,useRef,useState } from "react";
import { useLanguage } from "./language-provider";
import { catalogDictionaries } from "../catalog-dictionaries";
import type { Photo,GpxAttachment } from "@/lib/catalog-shared";
import { MAX_FILE_BYTES } from "@/lib/upload-limits";
type Props={disabled:boolean;onBusy:(busy:boolean)=>void;onError:(code:string)=>void};
async function upload(file:File,kind:"PHOTO"|"GPX",endpoint="/api/admin/uploads"){
  if(file.size>MAX_FILE_BYTES)throw new Error("fileTooLarge");
  const form=new FormData();form.set("file",file);form.set("kind",kind);
  const response=await fetch(endpoint,{method:"POST",body:form});
  const result=await response.json();if(!response.ok)throw new Error(result.code??"unavailable");return result as GpxAttachment&{url:string};
}
function Preview({url}:{url:string}){const{locale}=useLanguage(),t=catalogDictionaries[locale];const[failed,setFailed]=useState(false);return url&&!failed?<div className="relative aspect-[3/2] max-w-sm overflow-hidden rounded-lg"><Image unoptimized src={url} alt={t.preview} fill sizes="400px" className="object-cover" onError={()=>setFailed(true)}/></div>:<p className="text-sm">{url?t.photoFailed:t.noPhoto}</p>;}
export function ConfirmDialog({title,busy,cancel,confirm}:{title:string;busy:boolean;cancel:()=>void;confirm:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),{locale}=useLanguage(),t=catalogDictionaries[locale];
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)cancel();}} aria-labelledby="file-confirm-title" className="auth-card m-auto max-w-lg text-[var(--foreground)]"><h2 id="file-confirm-title" className="text-xl font-semibold">{title}</h2><div className="mt-6 flex flex-wrap gap-4"><button type="button" autoFocus disabled={busy} className="secondary-button" onClick={cancel}>{t.cancel}</button><button type="button" disabled={busy} className="primary-button" onClick={confirm}>{t.confirmAction}</button></div></dialog>;
}
export function PhotoFields({photos,onChange,disabled,onBusy,onError,uploadUrl="/api/admin/uploads",maxPhotos=10,allowExternalUrl=true,hint}:Props&{photos:Photo[];onChange:(photos:Photo[])=>void;uploadUrl?:string;maxPhotos?:number;allowExternalUrl?:boolean;hint?:string}){
  const{locale}=useLanguage(),t=catalogDictionaries[locale];
  function change(index:number,key:keyof Photo,value:string){onChange(photos.map((photo,i)=>i===index?{...photo,[key]:value}:photo));}
  async function uploadPhotos(files:File[]){
    if(photos.length+files.length>maxPhotos){onError("photoHint");return;}
    onBusy(true);let next=[...photos];
    try{for(const file of files){const asset=await upload(file,"PHOTO",uploadUrl);next=[...next,{url:asset.url,assetId:asset.id,origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""}];onChange(next);}}
    catch(error){onError(error instanceof Error?error.message:"unavailable");}finally{onBusy(false);}
  }
  return <fieldset disabled={disabled} className="auth-card min-w-0"><legend className="font-semibold">{t.photos}</legend><p className="mb-6 max-w-3xl text-sm leading-relaxed">{hint??t.photoHint}</p><div className="grid gap-8">{photos.map((photo,i)=><div key={photo.assetId??i} className="grid min-w-0 gap-5 border-b border-[var(--border)] pb-6">
    <Preview key={photo.url} url={photo.url}/><div className="flex flex-wrap items-center gap-4">{i===0?<strong className="text-sm">{t.cover}</strong>:<button type="button" className="secondary-button" onClick={()=>onChange([photo,...photos.filter((_,n)=>n!==i)])}>{t.makeCover}</button>}<button type="button" className="nav-link py-3 text-sm" onClick={()=>onChange(photos.filter((_,n)=>n!==i))}>{t.removePhoto}</button></div>
    <div className="grid gap-4 md:grid-cols-2"><label className="field-label">{t.photoOrigin}<select value={photo.origin??"EXTERNAL"} onChange={e=>change(i,"origin",e.target.value)}><option value="OWN">{t.ownPhoto}</option><option value="EXTERNAL">{t.externalPhoto}</option></select></label>
    {!photo.assetId&&<label className="field-label">{t.photoUrl}<input required value={photo.url} maxLength={2048} onChange={e=>change(i,"url",e.target.value)}/></label>}
    {(["source","attribution","license","licenseUrl"] as const).map((key,j)=><label key={key} className="field-label">{[t.photoSource,t.attribution,t.license,t.licenseUrl][j]}{(photo.origin==="OWN"||key==="licenseUrl")?` (${t.optional})`:""}<input required={photo.origin!=="OWN"&&key!=="licenseUrl"} value={photo[key]} maxLength={key==="attribution"?500:key==="license"?200:2048} onChange={e=>change(i,key,e.target.value)}/></label>)}
    </div></div>)}</div>
    <div className="mt-6 flex flex-wrap items-center gap-5"><label className="field-label">{t.uploadPhoto}<input type="file" accept="image/jpeg,image/png,image/webp" multiple={maxPhotos>1} disabled={disabled||photos.length>=maxPhotos} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void uploadPhotos(files);}}/></label>{allowExternalUrl&&<button disabled={photos.length>=maxPhotos} type="button" className="secondary-button" onClick={()=>onChange([...photos,{url:"",origin:"EXTERNAL",source:"",attribution:"",license:"",licenseUrl:""}])}>{t.addPhoto}</button>}</div>
  </fieldset>;
}
export function GpxField({file,onChange,disabled,onBusy,onError}:Props&{file:GpxAttachment|null;onChange:(file:GpxAttachment|null,confirmed:boolean)=>void}){
  const{locale}=useLanguage(),t=catalogDictionaries[locale];const[pending,setPending]=useState<File|"detach"|null>(null);
  async function load(selected:File,confirmed:boolean){onBusy(true);try{const asset=await upload(selected,"GPX");onChange(asset,confirmed);}catch(error){onError(error instanceof Error?error.message:"unavailable");}finally{onBusy(false);setPending(null);}}
  return <fieldset disabled={disabled} className="auth-card min-w-0"><legend className="font-semibold">{t.gpx}</legend><p className="mb-5 text-sm leading-relaxed">{t.gpxHint}</p><p className="mb-5 break-words">{file?<a className="nav-link underline" href={`/api/files/${file.id}`}>{file.originalName}</a>:t.noGpx}</p><div className="flex flex-wrap items-center gap-5"><label className="field-label">{file?t.gpxReplace:t.gpxChoose}<input type="file" accept=".gpx,application/gpx+xml" onChange={e=>{const selected=e.target.files?.[0];e.target.value="";if(selected){if(file)setPending(selected);else void load(selected,false);}}}/></label>{file&&<button className="secondary-button" type="button" onClick={()=>setPending("detach")}>{t.gpxDetach}</button>}</div>
    {pending&&<ConfirmDialog title={pending==="detach"?t.gpxDetachConfirm:t.gpxReplaceConfirm} busy={disabled} cancel={()=>setPending(null)} confirm={()=>{if(pending==="detach"){onChange(null,true);setPending(null);}else void load(pending,true);}}/>}
  </fieldset>;
}
