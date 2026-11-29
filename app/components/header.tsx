"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dictionaries, locales } from "../dictionaries";
import { authDictionaries } from "../auth-dictionaries";
import { useLanguage } from "./language-provider";
import { authClient } from "@/lib/auth-client";
export function Header() {
const router = useRouter();
const {locale, changeLanguage} = useLanguage();
const t = dictionaries[locale], a = authDictionaries[locale];
const {data:session, isPending, error:sessionError} = authClient.useSession();
const [busy,setBusy] = useState(false), [error,setError] = useState(false);
async function logout() {
setBusy(true); setError(false);
try { const result = await authClient.signOut(); if (result.error) throw new Error(); router.replace("/login?notice=signedOut"); router.refresh(); setBusy(false); }
catch { setError(true); setBusy(false); }
}
return <header className="border-b border-[var(--border)]">
<div className="shell site-header-layout py-6">
<Link href="/" className="brand flex items-center gap-2" aria-label="TAULA">
<svg viewBox="0 0 40 32" fill="none" aria-hidden="true" className="h-8 w-10"><path d="M2 28 15 5l8 14 5-8 10 17H2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="m10 14 5 3 4-4" stroke="currentColor" strokeWidth="2"/></svg><span>TAULA</span>
</Link>
<nav aria-label={t.about} className="site-header-nav flex flex-wrap justify-center gap-7 text-sm font-semibold">
{t.nav.map((label,i)=><Link key={label} href={i===0?"/routes":i===2?"/guides":"/#"+["routes","equipment","guides"][i]} className="nav-link py-2">{label}</Link>)}
</nav>
<div className="site-header-account flex flex-wrap items-center gap-3 text-sm font-semibold">
<div role="group" aria-label={t.language} className="flex rounded-full border border-[var(--border)] p-1">
{locales.map(code=><button key={code} type="button" lang={code} aria-label={{kk:"Қазақша",ru:"Русский",en:"English"}[code]} aria-pressed={locale===code} onClick={()=>changeLanguage(code)} className={"language "+(locale===code?"selected":"")}>{code==="kk"?"KZ":code.toUpperCase()}</button>)}
</div>
{isPending ? <span className="text-xs">{a.loading}</span> : session ? <><Link href="/account" className="nav-link py-2">{a.account}</Link><button className="nav-link cursor-pointer py-2" disabled={busy} onClick={logout}>{busy?a.pending:a.logout}</button></> : <><Link href="/login" className="nav-link py-2">{a.login}</Link><Link href="/register" className="primary-button">{a.register}</Link></>}
</div>
{error && <p role="alert" className="col-span-full w-full text-sm">{a.logoutError}</p>}
{sessionError && <p role="status" className="col-span-full w-full text-sm">{a.unavailable}</p>}
</div></header>;
}
