"use client";
import { GuideProfileLink } from "./guides-view";
import { HikesLink } from "./hikes-view";
import { AdminSectionLinks } from "./admin-section-links";
import { RentalLinks } from "./equipment-view";
import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "./language-provider";
import { authDictionaries } from "../auth-dictionaries";
type User = {name:string; email:string; role:"Tourist"|"Guide"|"Admin"; createdAt:string};
export function AccountView({user,notice,mode="account",children}:{user:User; notice?:string; mode?:"account"|"guide";children?:ReactNode}) {
const {locale}=useLanguage(),t=authDictionaries[locale];
return <main id="main" className="shell py-16 lg:py-24">
<p className="eyebrow mb-4">TAULA / {t[user.role]}</p>
<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{mode==="guide"?t.guide:t.account}</h1>
<p className="mt-4 max-w-xl leading-relaxed text-[var(--muted)]">{mode==="guide"?t.guideIntro:t.accountIntro}</p>
{(notice==="forbidden"||notice==="registered"||notice==="signedIn") && <p role="status" className="notice mt-6 max-w-xl">{t[notice]}</p>}
<section className="auth-card mt-8 max-w-xl" aria-label={t.profile}>
<h2 className="mb-6 text-xl font-semibold">{t.profile}</h2><dl className="grid gap-5">
{[[t.name,user.name],[t.email,user.email],[t.role,t[user.role]],[t.joined,new Intl.DateTimeFormat(locale==="kk"?"kk-KZ":locale==="ru"?"ru-RU":"en-GB",{dateStyle:"long",timeZone:"UTC"}).format(new Date(user.createdAt))]].map(([label,value])=><div key={label}><dt className="mb-1 text-sm text-[var(--muted)]">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>)}
</dl></section><div className="mt-8 flex flex-wrap gap-4">
{user.role==="Admin" && <Link className="primary-button" href="/admin">{t.admin}</Link>}
{user.role==="Guide" && mode!=="guide" && <Link className="primary-button" href="/guide">{t.guide}</Link>}
{mode==="guide" && <Link className="primary-button" href="/account">{t.account}</Link>}
<Link className="nav-link py-4 text-sm font-semibold" href="/">{t.home} ↗</Link>
</div>{user.role==="Tourist"&&<RentalLinks/>}{user.role==="Admin"?<AdminSectionLinks/>:user.role==="Guide"&&<><HikesLink/><GuideProfileLink/></>} {children}</main>;
}
