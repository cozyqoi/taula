"use client";
import Link from "next/link";
import { AdminForm,AdminFieldset,TranslationTabs,validateAdminForm } from "./admin-form";

import { useRef,useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteGuideProfile } from "../admin/actions";
import { useLanguage } from "./language-provider";
import { PhotoFields } from "./catalog-files";
import { GuideProfileDetail } from "./guides-view";
import { hikeRequest,useHikeAction } from "./hikes-view";
import { guideDictionaries,communicationLanguageNames } from "../guide-dictionaries";
import { catalogDictionaries } from "../catalog-dictionaries";
import { hikeDictionaries } from "../hike-dictionaries";
import { guideLanguages,guideTextFields,type GuideProfileItem } from "@/lib/guide-shared";

export function GuideProfileEditor({profile,canPublish,admin=false,accountName=""}:{profile:GuideProfileItem;canPublish:boolean;admin?:boolean;accountName?:string}) {
  const {locale}=useLanguage(),t=guideDictionaries[locale];
  const form=useRef<HTMLFormElement>(null);
  const router=useRouter(),[removing,startRemoval]=useTransition(),[deleteError,setDeleteError]=useState("");
  const [draft,setDraft]=useState(profile),[preview,setPreview]=useState(false),[uploading,setUploading]=useState(false),[photoError,setPhotoError]=useState("");
  const [consent,setConsent]=useState(!!(profile.phone||profile.whatsapp||profile.telegram));
  const {busy:actionBusy,message,run}=useHikeAction();
  const archived=draft.status==="ARCHIVED",busy=actionBusy||removing||archived;
  const error=deleteError||photoError||message;
  const errorKey=error==="contacts"?"contactsError":error==="contactsConsent"?"consentError":error;
  const feedback=(t as Record<string,string>)[errorKey]||(catalogDictionaries[locale] as Record<string,string>)[errorKey]||(hikeDictionaries[locale] as Record<string,string>)[errorKey];
  function set(key:string,value:string) {setDraft(prev=>({...prev,[key]:value}));}
  function save(status:"DRAFT"|"PUBLISHED") {
    const missing=status==="PUBLISHED"?[...(!draft.publicName.trim()?["publicName"]:[]),...(["Kk","Ru","En"] as const).filter(l=>!draft[`description${l}`].trim()).map(l=>"description"+l)]:[];
    if(!form.current||!validateAdminForm(form.current,missing))return;
    setDeleteError("");setPhotoError("");void run(async()=>{
      const result=await hikeRequest(`/api/guide-profiles/${profile.userId}`,"PUT",{...draft,status,contactsPublic:consent});
      setDraft(result);
    });
  }
  function removeProfile(){
    if(busy||uploading||!admin||!window.confirm(t.deleteConfirm.replace("{name}",profile.publicName||accountName||t.profile)))return;
    setDeleteError("");setPhotoError("");
    startRemoval(async()=>{
      try{
        const data=new FormData();data.set("userId",profile.userId);
        const result=await deleteGuideProfile("",data);
        if(result!=="profileRemoved"){setDeleteError(result);return;}
        router.replace("/admin/guides?notice=profileRemoved");router.refresh();
      }catch{setDeleteError("unavailable");}
    });
  }
  return <main id="main" className="shell py-16 lg:py-24">
    {admin&&<Link className="nav-link mb-6 inline-block" href="/admin/guides">← {t.backManage}</Link>}
    <h1 className="text-4xl font-semibold tracking-tight">{admin?t.profile:t.myProfile}</h1>
    <p className="mt-4 text-sm font-semibold">{archived?t.archived:draft.status==="PUBLISHED"?t.published:t.draft}</p>
    {archived&&<p className="notice mt-6">{t.profileArchived}</p>}
    {!canPublish&&!archived&&<p className="notice mt-6">{t.guideRole}</p>}
    <p className="notice my-8 max-w-3xl">{t.requirements}</p>
    <div className="mb-8 flex flex-wrap gap-4"><button className="secondary-button" type="button" onClick={()=>setPreview(!preview)}>{preview?t.edit:t.preview}</button>{draft.status==="PUBLISHED"&&<Link className="nav-link py-4 text-sm" href={`/guides/${profile.userId}`}>{t.profile} ↗</Link>}</div>
    {preview?<GuideProfileDetail profile={draft} embedded preview/>:<AdminForm ref={form} className="grid min-w-0 gap-8" onSubmit={e=>{e.preventDefault();save(draft.status==="PUBLISHED"?"PUBLISHED":"DRAFT");}}>
      <AdminFieldset title={t.profile} disabled={busy||uploading} className="grid gap-6">
        <label className="field-label max-w-xl">{t.publicName}<input name="publicName" value={draft.publicName} maxLength={180} onChange={e=>set("publicName",e.target.value)}/></label>
        <fieldset><legend className="sr-only">{t.languages}</legend><h3 className="mb-4 text-sm font-semibold">{t.languages}</h3><div className="flex flex-wrap gap-x-6 gap-y-3">{guideLanguages.map(l=><label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm" key={l}><input type="checkbox" checked={draft.languages.includes(l)} onChange={e=>setDraft(prev=>({...prev,languages:e.target.checked?[...prev.languages,l]:prev.languages.filter(v=>v!==l)}))}/>{communicationLanguageNames[l]}</label>)}</div></fieldset>
      </AdminFieldset>
      <TranslationTabs disabled={busy||uploading}>{suffix=><>{guideTextFields.map(field=><label className="field-label" key={field}>{t[field]}{field!=="description"&&` (${t.optional})`}<textarea name={field+suffix} rows={field==="description"?6:4} maxLength={10000} value={draft[`${field}${suffix}`]} onChange={e=>set(`${field}${suffix}`,e.target.value)}/></label>)}</>}</TranslationTabs>
      <div><PhotoFields hint={t.photoHint} photos={draft.photo?[draft.photo]:[]} onChange={photos=>setDraft(prev=>({...prev,photo:photos[0]??null}))} disabled={busy||uploading} onBusy={setUploading} onError={setPhotoError} uploadUrl={`/api/guide-profiles/${profile.userId}/photo`} maxPhotos={1} allowExternalUrl={false}/></div>
      <AdminFieldset title={`${t.contacts} (${t.optional})`} disabled={busy||uploading}><p className="notice mb-6">{t.contactsNote}</p>
        <div className="grid min-w-0 gap-5 md:grid-cols-3">{(["phone","whatsapp","telegram"] as const).map(field=><label key={field} className="field-label">{t[field]}<input name={field} type={field==="telegram"?"text":"tel"} autoComplete="off" maxLength={40} value={draft[field]} onChange={e=>set(field,e.target.value)}/></label>)}</div>
        <p className="mt-4 text-sm text-[var(--muted)]">{t.phoneHint}</p><label className="mt-5 flex cursor-pointer items-start gap-3 text-sm leading-relaxed"><input className="mt-1" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t.contactsConsent}</label>
      </AdminFieldset>
      <div className="guide-profile-actions flex flex-wrap items-center gap-4"><button className="primary-button" disabled={busy||uploading}>{actionBusy?t.busy:t.save}</button><button className="secondary-button" type="button" disabled={busy||uploading||!canPublish&&draft.status!=="PUBLISHED"} onClick={()=>save(draft.status==="PUBLISHED"?"DRAFT":"PUBLISHED")}>{draft.status==="PUBLISHED"?t.unpublish:t.publish}</button>{admin&&!archived&&<button className="secondary-button danger-button" type="button" disabled={busy||uploading} onClick={removeProfile}>{removing?t.busy:t.deleteProfile}</button>}</div>
    </AdminForm>}
    {error&&<p role={error==="saved"?"status":"alert"} className="notice mt-6">{feedback||hikeDictionaries[locale].unavailable}</p>}
  </main>;
}
export function GuideProfilesAdmin({items,notice}:{items:{id:string;name:string;role:string;guideProfile:{publicName:string;status:string}|null}[];notice?:string}) {
  const {locale}=useLanguage(),t=guideDictionaries[locale];
  return <main id="main" className="shell py-16 lg:py-24"><h1 className="mb-8 text-4xl font-semibold tracking-tight">{t.manage}</h1>{notice==="profileRemoved"&&<p role="status" className="notice mb-8">{t.profileRemoved}</p>}{items.length?<div className="grid gap-6 md:grid-cols-2">{items.map(u=><article key={u.id} className="auth-card min-w-0"><h2 className="break-words text-xl font-semibold">{u.guideProfile?.publicName||u.name}</h2><p className="mt-3">{u.guideProfile?.status==="PUBLISHED"?t.published:t.draft}</p>{u.role!=="Guide"&&<p className="notice mt-4">{t.guideRole}</p>}<Link className="secondary-button mt-5" href={`/admin/guides/${u.id}`}>{t.edit}</Link></article>)}</div>:<p className="notice">{t.empty}</p>}</main>;
}
