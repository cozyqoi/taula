"use client";
import Link from "next/link";
import {CabinetLink} from "./cabinet-navigation";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLanguage } from "./language-provider";
import { Photograph } from "./catalog-view";
import { HikeCards } from "./hikes-view";
import { guideDictionaries,communicationLanguageNames } from "../guide-dictionaries";
import { hikeDictionaries } from "../hike-dictionaries";
import { guideLanguages,type GuideProfileItem } from "@/lib/guide-shared";
import { hikeText,type HikeItem } from "@/lib/hike-shared";

export function GuideProfileLink({admin=false}:{admin?:boolean}) {
  const {locale}=useLanguage(),t=guideDictionaries[locale];
  return <CabinetLink href={admin?"/admin/guides":"/guide/profile"}>{admin?t.manage:t.myProfile}</CabinetLink>;
}
export function GuideLanguages({languages}:{languages:string[]}) {
  const {locale}=useLanguage();
  return languages.length?<p className="mt-4 text-sm text-[var(--muted)]">{guideDictionaries[locale].languages}: {languages.map(l=>communicationLanguageNames[l]??l).join(" · ")}</p>:null;
}
export function GuidePortrait({profile}:{profile:GuideProfileItem}) {
  const {locale}=useLanguage();
  return profile.photo?<Photograph key={profile.photo.url} photo={profile.photo} alt={profile.publicName}/>:<p className="text-sm text-[var(--muted)]">{guideDictionaries[locale].noPhoto}</p>;
}
export function GuidesView({items,filters}:{items:GuideProfileItem[];filters:{q:string;language:string}}) {
  const {locale}=useLanguage(),t=guideDictionaries[locale],router=useRouter();const [pending,start]=useTransition();
  return <main id="main" className="shell py-16 lg:py-24">
    <p className="eyebrow mb-4">TAULA / {t.title}</p><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{t.title}</h1>
    <p className="mt-5 max-w-2xl leading-relaxed text-[var(--muted)]">{t.intro}</p>
    <form className="auth-card my-10 grid items-end gap-5 md:grid-cols-2" onSubmit={e=>{e.preventDefault();const query=new URLSearchParams();for(const [key,value] of new FormData(e.currentTarget))if(String(value).trim())query.set(key,String(value).trim());start(()=>router.push("/guides"+(query.size?"?"+query:""),{scroll:false}));}}>
      <label className="field-label">{t.search}<input name="q" type="search" maxLength={180} defaultValue={filters.q}/></label>
      <label className="field-label">{t.language}<select name="language" defaultValue={filters.language}><option value="">{t.all}</option>{guideLanguages.map(l=><option key={l} value={l}>{communicationLanguageNames[l]}</option>)}</select></label>
      <div className="flex flex-wrap items-center gap-5 md:col-span-2"><button className="primary-button" disabled={pending}>{t.find}</button><Link className="nav-link py-3 text-sm" href="/guides" onClick={e=>e.currentTarget.closest("form")?.reset()}>{t.reset}</Link></div>
    </form>
    <div aria-busy={pending}>{items.length?<div className="grid items-start gap-8 md:grid-cols-2 xl:grid-cols-3">{items.map(g=><article key={g.userId} className="auth-card min-w-0">
      <GuidePortrait profile={g}/><h2 className="mt-6 break-words text-2xl font-semibold tracking-tight"><Link className="nav-link" href={`/guides/${g.userId}`}>{g.publicName}</Link></h2>
      <p className="mt-4 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--muted)]">{hikeText(g,"description",locale)}</p>
      <GuideLanguages languages={g.languages}/><Link className="secondary-button mt-6" href={`/guides/${g.userId}`}>{t.profile}</Link>
    </article>)}</div>:<p role="status" className="notice">{filters.q||filters.language?t.notFound:t.empty}</p>}</div>
  </main>;
}
export function GuideProfileDetail({profile:g,hikes=[],preview=false,embedded=false}:{profile:GuideProfileItem;hikes?:HikeItem[];preview?:boolean;embedded?:boolean}) {
  const {locale}=useLanguage(),t=guideDictionaries[locale];
  const NameHeading=embedded?"h2":"h1",SectionHeading=embedded?"h3":"h2";
  const content=<>
    {!embedded&&<Link className="nav-link mb-8 inline-block" href="/guides">← {t.back}</Link>}
    {preview&&<p className="notice mb-8">{t.previewNote}</p>}
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.5fr]"><div className="min-w-0"><GuidePortrait profile={g}/></div><div className="min-w-0">
      <NameHeading className="break-words text-4xl font-semibold tracking-tight">{g.publicName||t.profile}</NameHeading><GuideLanguages languages={g.languages}/>
      {(["description","experience","specialization"] as const).map(field=>hikeText(g,field,locale)&&<section key={field} className="mt-8"><SectionHeading className="text-xl font-semibold">{field==="description"?t.about:t[field]}</SectionHeading><p className="mt-3 whitespace-pre-wrap break-words leading-relaxed">{hikeText(g,field,locale)}</p></section>)}
      {(g.phone||g.whatsapp||g.telegram)&&<section className="mt-8"><SectionHeading className="text-xl font-semibold">{t.contacts}</SectionHeading><div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
        {g.phone&&<a className="nav-link break-all py-2 underline" href={`tel:${g.phone}`}>{t.phone}: {g.phone}</a>}
        {g.whatsapp&&<a className="nav-link py-2 underline" href={`https://wa.me/${g.whatsapp.replace(/^\+/,"")}`}>{t.whatsapp}</a>}
        {g.telegram&&<a className="nav-link break-all py-2 underline" href={`https://t.me/${g.telegram}`}>{t.telegram}: @{g.telegram}</a>}
      </div></section>}
    </div></div>
    {!embedded&&<section className="mt-16"><h2 className="mb-6 text-2xl font-semibold">{hikeDictionaries[locale].upcoming}</h2>{hikes.length?<HikeCards items={hikes}/>:<p role="status" className="notice">{t.noHikes}</p>}</section>}
  </>;
  return embedded?<div>{content}</div>:<main id="main" className="shell py-16 lg:py-24">{content}</main>;
}
