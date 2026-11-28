"use client";
import Link from "next/link";
import { useEffect, useRef, useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "./language-provider";
import { catalogDictionaries } from "../catalog-dictionaries";
import { translated,photosOf,statuses,difficulties,collectionName,type Kind,type CatalogItem,type Photo,type CollectionItem,type GpxAttachment } from "@/lib/catalog-shared";
import { CatalogDetail } from "./catalog-view";
import { CatalogError, validateCatalog } from "@/lib/catalog-validation";
import { PhotoFields,GpxField } from "./catalog-files";
type Message={code:string;field?:string};
function DeleteConfirmation({busy,cancel,confirm}:{busy:boolean;cancel:()=>void;confirm:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),{locale}=useLanguage(),t=catalogDictionaries[locale];
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();if(!busy)cancel();}} aria-labelledby="delete-title" className="auth-card m-auto max-w-lg text-[var(--foreground)]"><h2 id="delete-title" className="text-xl font-semibold">{t.confirmDelete}</h2><div className="mt-6 flex flex-wrap gap-4"><button autoFocus disabled={busy} className="secondary-button" onClick={cancel}>{t.cancel}</button><button disabled={busy} className="primary-button" onClick={confirm}>{t.confirm}</button></div></dialog>;
}
export function CatalogAdminLinks(){const {locale}=useLanguage(),t=catalogDictionaries[locale];return <div className="my-8 flex flex-wrap gap-4">{(["peaks","routes"] as const).map(kind=><Link key={kind} className="primary-button" href={`/admin/catalog/${kind}`}>{t[kind]}</Link>)}</div>;}
export function CatalogAdminList({kind,items}:{kind:Kind;items:CatalogItem[]}){
  const {locale}=useLanguage(),t=catalogDictionaries[locale];
  return <main id="main" className="shell py-16 lg:py-24"><Link className="nav-link text-sm" href="/admin">{t.adminBack}</Link><h1 className="mt-8 text-4xl font-semibold tracking-tight">{t.manage}: {t[kind]}</h1><CatalogAdminLinks/><Link className="primary-button mb-8" href={`/admin/catalog/${kind}/new`}>{t.create}</Link>
    <div className="grid gap-5 md:grid-cols-2">{items.map(item=><article className="auth-card min-w-0" key={item.id}><p className="mb-3 text-sm">{t[item.status]}</p><h2 className="break-words text-xl font-semibold">{translated(item,"name",locale)}</h2><p className="my-3 break-words text-sm text-[var(--muted)]">{item.slug}</p><Link className="nav-link inline-block py-3 underline" href={`/admin/catalog/${kind}/${item.id}`}>{t.edit}</Link></article>)}</div>{!items.length&&<p>{t.noItems}</p>}
  </main>;
}
export function CatalogEditor({kind,item,peaks,collections}:{kind:Kind;item?:CatalogItem;peaks:CatalogItem[];collections:CollectionItem[]}){
  const {locale}=useLanguage(),t=catalogDictionaries[locale],router=useRouter();
  const [photos,setPhotos]=useState<Photo[]>(item?photosOf(item):[]),[message,setMessage]=useState<Message|null>(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[preview,setPreview]=useState(false);
  const [draft,setDraft]=useState<CatalogItem|undefined>(item);
  const [fileBusy,setFileBusy]=useState(false),[gpx,setGpx]=useState<GpxAttachment|null>(item?.gpxAsset??null),[gpxConfirmed,setGpxConfirmed]=useState(false);
  const [navigating,startNavigation]=useTransition();
  function uploadBusy(value:boolean){setFileBusy(value);if(value)setMessage(null);}
  function label(key:string){return t[key as keyof typeof t]??key;}
  async function save(form:HTMLFormElement,status?:CatalogItem["status"]){
    setBusy(true);setMessage(null);
    try{
      const body=Object.fromEntries(new FormData(form));
      const res=await fetch(`/api/admin/catalog/${kind}${item?"/"+item.id:""}`,{method:item?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,...(status?{status}:{}),photos,...(kind==="peaks"?{collectionIds:new FormData(form).getAll("collectionIds")}:{gpxAssetId:gpx?.id??null,confirmGpx:gpxConfirmed?item?.gpxAssetId:undefined})})});
      const data=await res.json();if(!res.ok){setMessage(data);return;}
      setMessage({code:"saved"});setDraft(data);startNavigation(()=>{router.replace(`/admin/catalog/${kind}/${data.id}`);router.refresh();});
    }catch{setMessage({code:"unavailable"});}finally{setBusy(false);}
  }
  async function remove(){
    setBusy(true);setMessage(null);
    try{const res=await fetch(`/api/admin/catalog/${kind}/${item!.id}`,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:item!.id})});const data=await res.json();if(!res.ok){setMessage(data);setConfirm(false);return;}router.push(`/admin/catalog/${kind}`);router.refresh();}
    catch{setMessage({code:"unavailable"});}finally{setBusy(false);}
  }
  const value=(key:string)=>String((item as unknown as Record<string,unknown>|undefined)?.[key]??"");
  function field(key:string,title:string,options:{required?:boolean;area?:boolean;type?:string;min?:number;max?:number}={}){
    const shared={name:key,id:key,defaultValue:value(key),required:options.required,"aria-invalid":message?.field===key||undefined};
    return <label className="field-label min-w-0" key={key} htmlFor={key}>{title}{options.area?<textarea {...shared} rows={5} maxLength={key.startsWith("description")?20000:2000}/>:<input {...shared} type={options.type??"text"} min={options.min} max={options.max} step={options.type==="number"?"any":undefined} maxLength={options.type==="number"?undefined:key==="slug"?100:2048} pattern={key==="slug"?"[a-z0-9]+(-[a-z0-9]+)*":undefined}/>}</label>;
  }
  return <main id="main" className="shell py-16"><Link className="nav-link text-sm" href={`/admin/catalog/${kind}`}>{t[kind]}</Link><h1 className="mt-8 break-words text-3xl font-semibold tracking-tight">{item?translated(item,"name",locale):t.create}</h1><p className="my-6 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">{t.formHint}</p>
    <form className="grid gap-8" onSubmit={event=>{event.preventDefault();void save(event.currentTarget);}}>
      <fieldset disabled={busy||fileBusy||navigating} className="auth-card grid min-w-0 gap-6 md:grid-cols-2"><legend className="font-semibold">{t.details}</legend>{field("slug",t.slug,{required:true})}<label className="field-label">{t.status}<select name="status" defaultValue={item?.status??"DRAFT"}>{statuses.map(s=><option key={s} value={s}>{t[s]}</option>)}</select></label>{field("informationSource",t.informationSource,{type:"url"})}
        {kind==="routes"&&<><label className="field-label">{t.peakId}<select name="peakId" defaultValue={item?.peakId??""}><option value="">{t.none}</option>{peaks.map(p=><option key={p.id} value={p.id}>{translated(p,"name",locale)} · {t[p.status]}</option>)}</select></label><label className="field-label">{t.difficulty}<select name="difficulty" defaultValue={item?.difficulty??""}><option value="">{t.unknown}</option>{difficulties.map(d=><option key={d} value={d}>{t[d]}</option>)}</select></label></>}
        {(kind==="peaks"?["elevationM","latitude","longitude"]:["distanceKm","elevationGainM","durationHours","startLatitude","startLongitude","finishLatitude","finishLongitude"]).map(key=>field(key,label(key),{type:"number",min:key.toLowerCase().includes("latitude")?-90:key.toLowerCase().includes("longitude")?-180:0,max:key.toLowerCase().includes("latitude")?90:key.toLowerCase().includes("longitude")?180:key==="elevationM"?9000:key==="elevationGainM"?100000:10000}))}
      </fieldset>
      <section><h2 className="mb-5 text-xl font-semibold">{t.translations}</h2>{kind==="routes"&&<p className="mb-5 text-sm">{t.scaleHint}</p>}<div className="grid gap-6 lg:grid-cols-3">{(["Kk","Ru","En"] as const).map((lang,i)=><fieldset disabled={busy||fileBusy||navigating} key={lang} className="auth-card grid min-w-0 content-start gap-5"><legend className="px-2 font-semibold">{["Қазақша","Русский","English"][i]}</legend>{field("name"+lang,t.name,{required:true})}{field("district"+lang,t.district,{required:true})}{field("description"+lang,t.description,{required:true,area:true})}{kind==="routes"&&<>{field("difficultyScale"+lang,t.difficultyScale,{area:true})}{field("season"+lang,t.season)}</>}</fieldset>)}</div></section>
      {kind==="peaks"&&<fieldset disabled={busy||fileBusy||navigating} className="auth-card"><legend className="font-semibold">{t.collections}</legend><p className="mb-5 text-sm leading-relaxed">{t.collectionsHint}</p>{collections.map(collection=><label key={collection.id} className="flex items-center gap-3 py-3"><input type="checkbox" name="collectionIds" value={collection.id} defaultChecked={item?.memberships?.some(m=>m.collection.id===collection.id)} className="h-5 w-5"/>{collectionName(collection,locale)}</label>)}</fieldset>}
      <PhotoFields photos={photos} onChange={setPhotos} disabled={busy||fileBusy||navigating} onBusy={uploadBusy} onError={code=>setMessage({code})}/>
      {kind==="routes"&&<GpxField file={gpx} onChange={(file,confirmed)=>{setGpx(file);if(confirmed)setGpxConfirmed(true);}} disabled={busy||fileBusy||navigating} onBusy={uploadBusy} onError={code=>setMessage({code})}/>}
      {fileBusy&&<p role="status">{t.uploading}</p>}
      {message&&<p role={message.code==="saved"?"status":"alert"} className="notice break-words">{label(message.code)}{message.field&&<> ({label(message.field.replace(/Kk$|Ru$|En$/,""))}{/Kk$|Ru$|En$/.test(message.field)?" / "+message.field.slice(-2):""})</>}</p>}
      <div className="flex flex-wrap gap-4"><button disabled={busy||fileBusy||navigating} className="primary-button">{busy?t.loading:t.save}</button>{(["PUBLISHED","DRAFT","ARCHIVED"] as const).map((status,i)=><button disabled={busy||fileBusy||navigating} key={status} type="button" className="secondary-button" onClick={e=>{const form=e.currentTarget.form!;if(form.reportValidity())void save(form,status);}}>{[t.publish,t.unpublish,t.archive][i]}</button>)}{item&&<button disabled={busy||fileBusy||navigating} type="button" className="secondary-button" onClick={()=>setConfirm(true)}>{t.delete}</button>}<button type="button" className="secondary-button" onClick={e=>{const form=e.currentTarget.form!;if(!form.reportValidity())return;try{const data=validateCatalog({...Object.fromEntries(new FormData(form)),photos},kind).data;setDraft({...data,id:item?.id??"preview",createdAt:item?.createdAt??new Date().toISOString(),updatedAt:item?.updatedAt??new Date().toISOString()});setPreview(p=>!p);}catch(error){setMessage(error instanceof CatalogError?{code:error.code,field:error.field}:{code:"invalid"});}}}>{t.preview}</button></div>
    </form>
    {confirm&&<DeleteConfirmation busy={busy} cancel={()=>setConfirm(false)} confirm={()=>void remove()}/>}
    {preview&&draft&&<section className="auth-card mt-16"><h2 className="mb-8 text-xl font-semibold">{t.preview}</h2><CatalogDetail kind={kind} item={draft} preview/></section>}
  </main>;
}
