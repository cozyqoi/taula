"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, isValidPasswordLength } from "@/lib/password-policy";
import { useLanguage } from "./language-provider";
import { authDictionaries, authError } from "../auth-dictionaries";
export function AuthForm({mode,notice,returnTo}:{mode:"login"|"register";notice?:string;returnTo?:string}) {
const router = useRouter();
const {locale} = useLanguage(), t=authDictionaries[locale];
const register=mode==="register";
const safeReturn=returnTo&&(returnTo==="/equipment/cart"||/^\/hikes\/[a-zA-Z0-9_-]+$/.test(returnTo)||/^\/(routes|peaks)\/[a-z0-9]+(-[a-z0-9]+)*(#reviews)?$/.test(returnTo))?returnTo:null;
const [busy,setBusy]=useState(false), [error,setError]=useState<keyof typeof t|null>(null);
async function submit(event:FormEvent<HTMLFormElement>) {
event.preventDefault(); setError(null);
const form=event.currentTarget;
const data=new FormData(form);
const name=String(data.get("name")??"").trim(), email=String(data.get("email")??"").trim().toLowerCase(), password=String(data.get("password")??"");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || (register && (name.length<2 || name.length>100 || !isValidPasswordLength(password)))) { setError("invalid"); return; }
if(register && password!==data.get("confirm")) {setError("mismatch");return;}
setBusy(true);
try {
const result=register ? await authClient.signUp.email({name,email,password}) : await authClient.signIn.email({email,password});
if(result.error) {setError(authError(result.error.code,result.error.status));setBusy(false);return;}
form.reset(); setBusy(false);
router.replace(safeReturn??("/account?notice="+(register?"registered":"signedIn"))); router.refresh();
} catch {setError("unavailable");setBusy(false);}
}
return <main id="main" className="shell py-16 lg:py-24"><div className="mx-auto max-w-md">
<p className="eyebrow mb-4">TAULA / {t[mode]}</p>
<h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{register?t.registerTitle:t.loginTitle}</h1>
<p className="mt-4 leading-relaxed text-[var(--muted)]">{register?t.registerIntro:t.loginIntro}</p>
{notice==="signedOut" && <p role="status" className="notice mt-6">{t.signedOut}</p>}
<form onSubmit={submit} className="auth-card mt-8 space-y-5" noValidate>
{register && <label className="field-label" htmlFor="name">{t.name}<input id="name" name="name" autoComplete="name" maxLength={100} required disabled={busy}/></label>}
<label className="field-label" htmlFor="email">{t.email}<input id="email" name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy}/></label>
<label className="field-label" htmlFor="password">{t.password}<input id="password" name="password" type="password" autoComplete={register?"new-password":"current-password"} minLength={register?MIN_PASSWORD_LENGTH:undefined} maxLength={MAX_PASSWORD_LENGTH} aria-describedby={register?"password-hint":undefined} required disabled={busy}/></label>
{register && <><p id="password-hint" className="text-xs leading-relaxed text-[var(--muted)]">{t.passwordHint}</p><label className="field-label" htmlFor="confirm">{t.confirm}<input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} required disabled={busy}/></label></>}
{error && <p className="notice" role="alert">{t[error]}</p>}
<button type="submit" className="primary-button w-full cursor-pointer" disabled={busy}>{busy?t.pending:register?t.submitRegister:t.submitLogin}</button>
</form>
<p className="mt-6 text-sm text-[var(--muted)]">{register?t.haveAccount:t.noAccount} <Link className="nav-link font-semibold underline underline-offset-4" href={(register?"/login":"/register")+(safeReturn?"?returnTo="+encodeURIComponent(safeReturn):"")}>{register?t.login:t.register}</Link></p>
<Link href="/" className="nav-link mt-6 inline-block text-sm">← {t.home}</Link>
</div></main>;
}
