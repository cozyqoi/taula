"use client";
import Link from "next/link";
import {CabinetNavigation,CabinetLink} from "./cabinet-navigation";
import { AdminForm,AdminFieldset,TranslationTabs,validateAdminForm,revealAdminFields } from "./admin-form";
import { GpxMetricsPanel } from "./gpx-metrics-panel";
import { gpxDictionaries } from "../gpx-dictionaries";
import { metricFields,type MetricField,type GpxAnalysis } from "@/lib/gpx-metrics";
import { useEffect, useRef, useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "./language-provider";
import { catalogDictionaries } from "../catalog-dictionaries";
import { translated,photosOf,statuses,difficulties,collectionName,type Kind,type CatalogItem,type Photo,type CollectionItem,type GpxAttachment } from "@/lib/catalog-shared";
import { CatalogDetail } from "./catalog-view";
import { CatalogError, validateCatalog } from "@/lib/catalog-validation";
import { PhotoFields,GpxField } from "./catalog-files";
import { PeakLocationMap } from "./peak-location-map";
type Message={code:string;field?:string};
function DeleteConfirmation({busy,cancel,confirm}:{busy:boolean;cancel:()=>void;confirm:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),{locale}=useLanguage(),t=catalogDictionaries[locale];
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();if(!busy)cancel();}} aria-labelledby="delete-title" className="auth-card m-auto max-w-lg text-[var(--foreground)]"><h2 id="delete-title" className="text-xl font-semibold">{t.confirmDelete}</h2><div className="mt-6 flex flex-wrap gap-4"><button autoFocus disabled={busy} className="secondary-button" onClick={cancel}>{t.cancel}</button><button disabled={busy} className="primary-button" onClick={confirm}>{t.confirm}</button></div></dialog>;
}
export function CatalogAdminLinks(){const {locale}=useLanguage(),t=catalogDictionaries[locale];return <CabinetNavigation>{(["peaks","routes"] as const).map(kind=><CabinetLink key={kind} href={`/admin/catalog/${kind}`}>{t[kind]}</CabinetLink>)}</CabinetNavigation>;}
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
  const [coordinates,setCoordinates]=useState({latitude:String(item?.latitude??""),longitude:String(item?.longitude??"")});
  const [peakId,setPeakId]=useState(item?.peakId??"");
  const selectedPeak=peaks.find(p=>p.id===peakId);
  const [fileBusy,setFileBusy]=useState(false),[gpx,setGpx]=useState<GpxAttachment|null>(item?.gpxAsset??null),[gpxConfirmed,setGpxConfirmed]=useState(false);
  const [navigating,startNavigation]=useTransition();
  const [metricValues,setMetricValues]=useState<Record<MetricField,string>>(()=>Object.fromEntries(metricFields.map(k=>[k,String(item?.[k]??"")])) as Record<MetricField,string>);
  const [autoFields,setAutoFields]=useState<MetricField[]>(()=>metricFields.filter(k=>item?.metricSources?.[k]?.kind==="GPX"));
  const [manualFields,setManualFields]=useState<MetricField[]>([]),[applyProof,setApplyProof]=useState<{sha256:string;fields:MetricField[]}|null>(null);
  const [trackId,setTrackId]=useState<string|null>(item?.gpxTrackId??null);
  const g=gpxDictionaries[locale];
  function clearAutomatic(){setMetricValues(prev=>({...prev,...Object.fromEntries(autoFields.map(k=>[k,""]))}));setAutoFields([]);setApplyProof(null);}
  function applyMetrics(data:GpxAnalysis){
    if(!data.metrics)return;
    const fields=metricFields.filter(k=>data.metrics![k]!==null);
    if(fields.some(k=>metricValues[k]!==""&&!autoFields.includes(k))&&!window.confirm(g.confirm))return;
    setMetricValues(prev=>({...prev,...Object.fromEntries(fields.map(k=>[k,String(data.metrics![k])]))}));
    setAutoFields(fields);setManualFields(prev=>prev.filter(k=>!fields.includes(k)));setApplyProof({sha256:data.sha256,fields});setTrackId(data.selectedId);
  }
  function metricField(key:MetricField){return <label key={key} className="field-label min-w-0">{g[key]}<input name={key} type="number" step="any" min={key==="elevationMinM"||key==="elevationMaxM"?-12000:0} max={key==="distanceKm"?10000:100000} value={metricValues[key]} onChange={e=>{setMetricValues(prev=>({...prev,[key]:e.target.value}));setManualFields(prev=>[...new Set([...prev,key])]);setAutoFields(prev=>prev.filter(k=>k!==key));setApplyProof(prev=>prev?{...prev,fields:prev.fields.filter(k=>k!==key)}:null);}}/>{autoFields.includes(key)&&<span className="text-xs text-[var(--muted)]">{g.byGpx}</span>}</label>;}

  function uploadBusy(value:boolean){setFileBusy(value);if(value)setMessage(null);}
  function label(key:string){return t[key as keyof typeof t]??g[key as keyof typeof g]??key;}
  async function save(form:HTMLFormElement,status?:CatalogItem["status"]){
    if(!validateAdminForm(form))return;
    setBusy(true);setMessage(null);
    try{
      const body=Object.fromEntries(new FormData(form));
      const res=await fetch(`/api/admin/catalog/${kind}${item?"/"+item.id:""}`,{method:item?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,...(status?{status}:{}),photos,...(kind==="peaks"?{collectionIds:new FormData(form).getAll("collectionIds")}:{gpxTrackId:trackId,applyGpx:applyProof?.fields.length?applyProof:undefined,manualMetricFields:manualFields,gpxAssetId:gpx?.id??null,confirmGpx:gpxConfirmed?item?.gpxAssetId:undefined})})});
      const data=await res.json();if(!res.ok){setMessage(data);if(data.field)revealAdminFields(form,[data.field]);return;}
      setMessage({code:"saved"});setDraft(data);if(kind==="routes"){setMetricValues(Object.fromEntries(metricFields.map(k=>[k,String(data[k]??"")])) as Record<MetricField,string>);setAutoFields(metricFields.filter(k=>data.metricSources?.[k]?.kind==="GPX"));setManualFields([]);setApplyProof(null);setTrackId(data.gpxTrackId??null);}startNavigation(()=>{router.replace(`/admin/catalog/${kind}/${data.id}`);router.refresh();});
    }catch{setMessage({code:"unavailable"});}finally{setBusy(false);}
  }
  async function remove(){
    setBusy(true);setMessage(null);
    try{const res=await fetch(`/api/admin/catalog/${kind}/${item!.id}`,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:item!.id})});const data=await res.json();if(!res.ok){setMessage(data);setConfirm(false);return;}router.push(`/admin/catalog/${kind}`);router.refresh();}
    catch{setMessage({code:"unavailable"});}finally{setBusy(false);}
  }
  const value=(key:string)=>String((item as unknown as Record<string,unknown>|undefined)?.[key]??"");
  function field(key:string,title:string,options:{required?:boolean;area?:boolean;type?:string;min?:number;max?:number}={}){
    const coordinate=kind==="peaks"&&(key==="latitude"||key==="longitude");
    const shared={name:key,id:key,...(coordinate?{value:coordinates[key],onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>setCoordinates(prev=>({...prev,[key]:event.target.value}))}:{defaultValue:value(key)}),required:options.required,"aria-invalid":message?.field===key||undefined};
    return <label className="field-label min-w-0" key={key} htmlFor={key}>{title}{options.area?<textarea {...shared} rows={5} maxLength={key.startsWith("description")?20000:2000}/>:<input {...shared} type={options.type??"text"} min={options.min} max={options.max} step={options.type==="number"?"any":undefined} maxLength={options.type==="number"?undefined:key==="slug"?100:key.startsWith("name")||key.startsWith("district")?200:2048} pattern={key==="slug"?"[a-z0-9]+(-[a-z0-9]+)*":undefined}/>}</label>;
  }
  return <main id="main" className="shell py-16"><Link className="nav-link text-sm" href={`/admin/catalog/${kind}`}>{t[kind]}</Link><h1 className="mt-8 break-words text-3xl font-semibold tracking-tight">{item?translated(item,"name",locale):t.create}</h1><p className="my-6 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">{t.formHint}</p>
    <AdminForm className="grid gap-8" onSubmit={event=>{event.preventDefault();void save(event.currentTarget);}}>
      <AdminFieldset title={t.details} disabled={busy||fileBusy||navigating} className="grid gap-6 md:grid-cols-2">{field("slug",t.slug,{required:true})}<label className="field-label">{t.status}<select name="status" defaultValue={item?.status??"DRAFT"}>{statuses.map(s=><option key={s} value={s}>{t[s]}</option>)}</select></label>{field("informationSource",t.informationSource,{type:"url"})}
        {kind==="routes"&&<><label className="field-label">{t.peakId}<select name="peakId" value={peakId} onChange={event=>setPeakId(event.target.value)}><option value="">{t.none}</option>{peaks.map(p=><option key={p.id} value={p.id}>{translated(p,"name",locale)} · {t[p.status]}</option>)}</select></label><label className="field-label">{t.difficulty}<select name="difficulty" defaultValue={item?.difficulty??""}><option value="">{t.unknown}</option>{difficulties.map(d=><option key={d} value={d}>{t[d]}</option>)}</select></label></>}
        {(kind==="peaks"?["elevationM","latitude","longitude"]:["durationHours","startLatitude","startLongitude","finishLatitude","finishLongitude"]).map(key=>field(key,label(key),{type:"number",min:key.toLowerCase().includes("latitude")?-90:key.toLowerCase().includes("longitude")?-180:0,max:key.toLowerCase().includes("latitude")?90:key.toLowerCase().includes("longitude")?180:key==="elevationM"?9000:key==="elevationGainM"?100000:10000}))}
        {kind==="peaks"&&<div className="min-w-0 md:col-span-2"><PeakLocationMap latitude={coordinates.latitude} longitude={coordinates.longitude} disabled={busy||fileBusy||navigating} onChange={point=>setCoordinates({latitude:point?String(point[0]):"",longitude:point?String(point[1]):""})}/></div>}
        {kind==="routes"&&metricFields.map(metricField)}
        {kind==="routes"&&selectedPeak&&<div className="min-w-0 md:col-span-2"><PeakLocationMap key={selectedPeak.id} compact name={translated(selectedPeak,"name",locale)!} latitude={selectedPeak.latitude} longitude={selectedPeak.longitude}/></div>}
      </AdminFieldset>
      <TranslationTabs title={t.translations} disabled={busy||fileBusy||navigating}>{lang=><>{kind==="routes"&&<p className="text-sm">{t.scaleHint}</p>}{field("name"+lang,t.name,{required:true})}{field("district"+lang,t.district,{required:true})}{field("description"+lang,t.description,{required:true,area:true})}{kind==="routes"&&<>{field("difficultyScale"+lang,t.difficultyScale,{area:true})}{field("season"+lang,t.season)}</>}</>}</TranslationTabs>
      {kind==="peaks"&&<AdminFieldset title={t.collections} disabled={busy||fileBusy||navigating}><p className="mb-5 text-sm leading-relaxed">{t.collectionsHint}</p>{collections.map(collection=><label key={collection.id} className="flex items-center gap-3 py-3"><input type="checkbox" name="collectionIds" value={collection.id} defaultChecked={item?.memberships?.some(m=>m.collection.id===collection.id)} className="h-5 w-5"/>{collectionName(collection,locale)}</label>)}</AdminFieldset>}
      <PhotoFields photos={photos} onChange={setPhotos} disabled={busy||fileBusy||navigating} onBusy={uploadBusy} onError={code=>setMessage({code})}/>
      {kind==="routes"&&<GpxField file={gpx} onChange={(file,confirmed)=>{clearAutomatic();setTrackId(null);setGpx(file);if(confirmed)setGpxConfirmed(true);}} disabled={busy||fileBusy||navigating} onBusy={uploadBusy} onError={code=>setMessage({code})}/>}
      {kind==="routes"&&gpx&&<GpxMetricsPanel assetId={gpx.id} trackId={trackId} disabled={busy||fileBusy||navigating} onSelect={id=>{clearAutomatic();setTrackId(id);}} onApply={applyMetrics}/>}
      {fileBusy&&<p role="status">{t.uploading}</p>}
      {message&&<p role={message.code==="saved"?"status":"alert"} className="notice break-words">{label(message.code)}{message.field&&<> ({label(message.field.replace(/Kk$|Ru$|En$/,""))}{/Kk$|Ru$|En$/.test(message.field)?" / "+message.field.slice(-2):""})</>}</p>}
      <div className="flex flex-wrap gap-4"><button disabled={busy||fileBusy||navigating} className="primary-button">{busy?t.loading:t.save}</button>{(["PUBLISHED","DRAFT","ARCHIVED"] as const).map((status,i)=><button disabled={busy||fileBusy||navigating} key={status} type="button" className="secondary-button" onClick={e=>{const form=e.currentTarget.form!;if(validateAdminForm(form))void save(form,status);}}>{[t.publish,t.unpublish,t.archive][i]}</button>)}{item&&<button disabled={busy||fileBusy||navigating} type="button" className="secondary-button" onClick={()=>setConfirm(true)}>{t.delete}</button>}<button type="button" className="secondary-button" onClick={e=>{const form=e.currentTarget.form!;if(!validateAdminForm(form))return;try{const data=validateCatalog({...Object.fromEntries(new FormData(form)),photos},kind).data;setDraft({...data,id:item?.id??"preview",createdAt:item?.createdAt??new Date().toISOString(),updatedAt:item?.updatedAt??new Date().toISOString()});setPreview(p=>!p);}catch(error){setMessage(error instanceof CatalogError?{code:error.code,field:error.field}:{code:"invalid"});}}}>{t.preview}</button></div>
    </AdminForm>
    {confirm&&<DeleteConfirmation busy={busy} cancel={()=>setConfirm(false)} confirm={()=>void remove()}/>}
    {preview&&draft&&<section className="auth-card mt-16"><h2 className="mb-8 text-xl font-semibold">{t.preview}</h2><CatalogDetail kind={kind} item={draft} preview/></section>}
  </main>;
}
