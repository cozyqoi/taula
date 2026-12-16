"use client";
import Link from "next/link";
import Image from "next/image";
import { RouteMap } from "./route-map";
import { PeakLocationMap } from "./peak-location-map";
import { ReviewRating } from "./reviews";
import { gpxDictionaries } from "../gpx-dictionaries";
import type { MetricField } from "@/lib/gpx-metrics";
import { hikeDictionaries } from "../hike-dictionaries";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "./language-provider";
import { catalogDictionaries } from "../catalog-dictionaries";
import { translated,photosOf,difficulties,collectionName,type CollectionItem,type CatalogItem,type Photo } from "@/lib/catalog-shared";

export function Photograph({photo,alt}:{photo:Photo;alt:string}) {
  const {locale}=useLanguage(),t=catalogDictionaries[locale];const [failed,setFailed]=useState(false);
  return <figure className="min-w-0">{failed?<p role="status" className="notice">{t.photoFailed}</p>:<div className="relative aspect-[3/2] overflow-hidden rounded-xl"><Image unoptimized src={photo.url} alt={alt} fill sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" onError={()=>setFailed(true)}/></div>}
    {[photo.source,photo.attribution,photo.license,photo.licenseUrl].some(value=>value?.trim())&&<figcaption className="mt-2 break-words text-sm leading-relaxed text-[var(--muted)]">
      <details>
        <summary className="nav-link w-fit cursor-pointer rounded-sm py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--foreground)] active:translate-y-px">{t.imageCredits}</summary>
        <div className="mt-2 space-y-1">
          {photo.attribution&&<p>{photo.attribution}</p>}
          {photo.source&&<p><a className="nav-link underline" href={photo.source}>{t.photoSource}</a></p>}
          {(photo.license||photo.licenseUrl)&&<p>{photo.licenseUrl?<a className="nav-link underline" href={photo.licenseUrl}>{photo.license||t.license}</a>:photo.license}</p>}
          <p>{t.unchanged}</p>
        </div>
      </details>
    </figcaption>}</figure>;
}
export function RouteCards({items,completedIds=[]}:{items:CatalogItem[];completedIds?:string[]}) {
  const {locale}=useLanguage(),t=catalogDictionaries[locale];
  return <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">{items.map(item=><article key={item.id} className="auth-card min-w-0">
    {photosOf(item)[0]&&<Photograph photo={photosOf(item)[0]} alt={translated(item,"name",locale)!}/>}
    <p className="mb-2 mt-6 text-sm text-[var(--muted)]">{translated(item,"district",locale)}</p>
    <h2 className="break-words text-2xl font-semibold tracking-tight"><Link className="nav-link" href={`/routes/${item.slug}`}>{translated(item,"name",locale)}</Link></h2>
    <p className="mt-4 text-sm">{completedIds.includes(item.id)&&<span className="mb-3 block font-semibold">{hikeDictionaries[locale].completed}</span>}{t.difficulty}: {item.difficulty?t[item.difficulty]:t.unknown}</p>
    {!!item.reviewSummary?.count&&<div className="mt-4"><ReviewRating summary={item.reviewSummary}/></div>}
    {!!item.collections?.length&&<div className="mt-4 flex flex-wrap gap-2">{item.collections.map(c=><Link key={c.id} className="nav-link rounded-full border border-[var(--border)] px-3 py-2 text-sm" href={`/routes?collection=${encodeURIComponent(c.slug)}`}>{collectionName(c,locale)}</Link>)}</div>}
    <dl className="mt-5 grid gap-3 text-sm">{(["distanceKm","elevationGainM","durationHours"] as const).map(key=>item[key]!=null&&<div className="flex flex-wrap justify-between gap-2" key={key}><dt className="text-[var(--muted)]">{t[key]}</dt><dd className="font-semibold">{new Intl.NumberFormat(locale).format(item[key]!)}</dd></div>)}</dl>
  </article>)}</div>;
}
export function CatalogView({items,filters,collections,completedIds=[],tourist=false}:{items:CatalogItem[];filters:{q:string;difficulty:string;collection:string;completed?:string};collections:CollectionItem[];completedIds?:string[];tourist?:boolean}) {
  const {locale}=useLanguage(),t=catalogDictionaries[locale];const router=useRouter();const [pending,startTransition]=useTransition();
  const onlyCompleted=tourist&&filters.completed==="1";
  function search(form:HTMLFormElement,completed=onlyCompleted) {
    const query=new URLSearchParams();
    for(const [key,value] of new FormData(form))if(String(value).trim())query.set(key,String(value));
    if(completed)query.set("completed","1");else query.delete("completed");
    startTransition(()=>router.push("/routes"+(query.size?"?"+query:""),{scroll:false}));
  }
  return <main id="main" className="shell py-16 lg:py-24"><p className="eyebrow mb-4">TAULA / {t.routes}</p><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{t.catalog}</h1><p className="mt-5 max-w-2xl leading-relaxed text-[var(--muted)]">{t.intro}</p>
    <form className="auth-card my-10 grid items-end gap-5 md:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]" onSubmit={event=>{event.preventDefault();search(event.currentTarget);}}>
      <label className="field-label md:col-span-2 lg:col-span-1">{t.search}<input name="q" type="search" maxLength={200} defaultValue={filters.q}/></label>
      <label className="field-label">{t.difficulty}<select name="difficulty" defaultValue={filters.difficulty}><option value="">{t.all}</option>{difficulties.map(d=><option key={d} value={d}>{t[d]}</option>)}</select></label>
      <label className="field-label">{t.collection}<select name="collection" defaultValue={filters.collection}><option value="">{t.all}</option>{collections.map(c=><option key={c.id} value={c.slug}>{collectionName(c,locale)}</option>)}</select></label>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2 lg:col-span-3">
        <button disabled={pending} className="primary-button">{pending?t.loading:t.searchButton}</button>
        <Link href="/routes" className="nav-link py-3 text-sm" onClick={event=>{event.currentTarget.closest("form")?.reset();}}>{t.reset}</Link>
        {tourist&&<button type="button" className="completion-toggle" aria-pressed={onlyCompleted} disabled={pending} onClick={event=>{const form=event.currentTarget.form;if(form)search(form,!onlyCompleted);}}><span aria-hidden="true">✓</span> {t.onlyCompleted}</button>}
      </div>
    </form>
    <div aria-busy={pending}>{items.length?<RouteCards items={items} completedIds={completedIds}/>:<p role="status" className="notice">{onlyCompleted?t.completedEmpty:filters.collection?t.collectionEmpty:t.empty}</p>}</div>
  </main>;
}
export function CatalogDetail({item,kind,related=[],preview=false}:{item:CatalogItem;kind:"peaks"|"routes";related?:CatalogItem[];preview?:boolean}) {
  const {locale}=useLanguage(),t=catalogDictionaries[locale];
  const fields=kind==="peaks"?["elevationM","latitude","longitude"] as const:["distanceKm","elevationGainM","elevationLossM","elevationMinM","elevationMaxM","durationHours","startLatitude","startLongitude","finishLatitude","finishLongitude"] as const;
  const g=gpxDictionaries[locale],incompleteElevation=Object.values(item.metricSources??{}).some(source=>source?.kind==="GPX"&&source.elevationComplete===false);
  const hasMapCoordinates=[[item.startLatitude,item.startLongitude],[item.finishLatitude,item.finishLongitude]].some(([lat,lon])=>typeof lat==="number"&&typeof lon==="number"&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180);
  return <div className="min-w-0">{!preview&&<Link href="/routes" className="nav-link mb-8 inline-block text-sm">{t.back}</Link>}
    <p className="mb-3 text-sm text-[var(--muted)]">{translated(item,"district",locale)}</p><h1 className="break-words text-4xl font-semibold tracking-tight sm:text-5xl">{translated(item,"name",locale)}</h1>
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-2"><div className="grid min-w-0 gap-6">{photosOf(item).map((photo,i)=><Photograph key={photo.url+i} photo={photo} alt={translated(item,"name",locale)!}/>)}{!photosOf(item).length&&<p>{t.noPhoto}</p>}</div>
      <div className="min-w-0"><p className="whitespace-pre-wrap break-words leading-relaxed">{translated(item,"description",locale)}</p>
        <dl className="my-8 grid gap-4">{fields.map(key=>(item[key]!=null||incompleteElevation&&(key==="elevationGainM"||key==="elevationLossM"))&&<div key={key} className="flex flex-wrap justify-between gap-3 border-b border-[var(--border)] pb-3"><dt>{(g as Record<string,string>)[key]??(t as Record<string,string>)[key]}{item.metricSources?.[key as MetricField]?.kind==="GPX"&&<span className="ml-2 text-xs text-[var(--muted)]">{g.byGpx}{(item.metricSources[key as MetricField] as {partial?:boolean})?.partial?` · ${g.partial}`:""}</span>}</dt><dd className="font-semibold">{item[key]==null?g.unavailable:new Intl.NumberFormat(locale,{maximumFractionDigits:6}).format(item[key]!)}</dd></div>)}
          {kind==="routes"&&<><div><dt>{t.difficulty}</dt><dd className="mt-1 font-semibold">{item.difficulty?t[item.difficulty]:t.unknown}</dd></div>{translated(item,"difficultyScale",locale)&&<div><dt>{t.difficultyScale}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-[var(--muted)]">{translated(item,"difficultyScale",locale)}</dd></div>}<div><dt>{t.season}</dt><dd className="mt-1">{translated(item,"season",locale)||t.unknown}</dd></div></>}
        </dl>
        {item.peak&&<Link className="nav-link mb-6 inline-block underline" href={`/peaks/${item.peak.slug}`}>{translated(item.peak,"name",locale)}</Link>}
        {kind==="routes"&&item.gpxAssetId&&<a className="primary-button mt-6" href={`/api/files/${item.gpxAssetId}`}>{t.downloadGpx}</a>}
        <dl className="mt-6 grid gap-2 text-sm text-[var(--muted)]">{(["createdAt","updatedAt"] as const).map(key=><div key={key}><dt className="inline">{t[key]}: </dt><dd className="inline">{new Intl.DateTimeFormat(locale,{dateStyle:"medium"}).format(new Date(item[key]))}</dd></div>)}</dl>
      </div></div>
    {kind==="routes"&&item.id!=="preview"&&<RouteMap key={item.id+item.updatedAt+item.gpxAssetId} routeId={item.id} version={item.updatedAt+":"+(item.gpxAssetId??"")} preview={preview} initialEmpty={!preview&&!item.gpxAssetId&&!hasMapCoordinates}/>}
    {kind==="peaks"&&<><div className="auth-card mt-12"><PeakLocationMap latitude={item.latitude} longitude={item.longitude} name={translated(item,"name",locale)!}/></div><section className="mt-16"><h2 className="mb-8 text-2xl font-semibold">{t.related}</h2>{related.length?<RouteCards items={related}/>:<p>{t.noRelated}</p>}</section></>}
  </div>;
}
export function CatalogState({error,retry}:{error?:boolean;retry?:()=>void}) {const {locale}=useLanguage(),t=catalogDictionaries[locale];return <main id="main" className="shell py-24"><p role={error?"alert":"status"}>{error?t.unavailable:t.loading}</p>{retry&&<button className="primary-button mt-6" onClick={retry}>{t.retry}</button>}</main>;}
