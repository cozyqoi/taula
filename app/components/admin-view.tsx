"use client";
import { useActionState } from "react";
import Link from "next/link";
import {LegacyReviewsLink} from "./reviews";
import { useLanguage } from "./language-provider";
import { authDictionaries } from "../auth-dictionaries";
import { assignGuide, makeTourist } from "../admin/actions";
import { AdminSectionLinks } from "./admin-section-links";
import { CatalogAdminLinks } from "./catalog-admin";
type User={id:string;name:string;email:string;role:"Tourist"|"Guide"|"Admin"};
function GuideForm({id,role}:{id:string;role:User["role"]}) {
const {locale}=useLanguage(),t=authDictionaries[locale];
const [state,action,pending]=useActionState(role==="Guide"?makeTourist:assignGuide,"");
return <div className="mt-4">{role!=="Admin" && <form action={action} onSubmit={event=>{if(role==="Guide"&&!window.confirm(t.demoteConfirm))event.preventDefault();}}><input type="hidden" name="userId" value={id}/><button disabled={pending} className="primary-button max-w-full whitespace-normal cursor-pointer">{pending?t.pending:role==="Guide"?t.makeTourist:t.assign}</button></form>}{state && <p className="mt-3 text-sm" role="status">{t[state as "saved"|"touristSaved"|"roleInvalid"|"activeHikes"|"forbidden"|"unavailable"]}</p>}</div>;
}
export function AdminView({users,hasLegacyReviews=false}:{users:User[];hasLegacyReviews?:boolean}) {
const {locale}=useLanguage(),t=authDictionaries[locale];
return <main id="main" className="shell py-16 lg:py-24">
<p className="eyebrow mb-4">TAULA / {t.Admin}</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t.admin}</h1>
<CatalogAdminLinks/><AdminSectionLinks/>{hasLegacyReviews&&<LegacyReviewsLink/>}<p className="mt-4 max-w-xl leading-relaxed text-[var(--muted)]">{t.adminIntro}</p><h2 className="mb-5 mt-10 text-xl font-semibold">{t.users}</h2>
<div className="grid gap-5 md:grid-cols-2">{users.map(user=><article key={user.id} className="auth-card min-w-0"><h3 className="break-words text-lg font-semibold">{user.name}</h3><p className="mt-2 break-all text-sm text-[var(--muted)]">{user.email}</p><p className="mt-3 text-sm">{t.role}: {t[user.role]}</p><GuideForm id={user.id} role={user.role}/></article>)}</div>
{!users.length && <p>{t.empty}</p>}<Link href="/account" className="nav-link mt-8 inline-block text-sm">← {t.account}</Link>
</main>;
}
