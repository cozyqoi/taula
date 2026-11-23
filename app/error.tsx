"use client";
import { useLanguage } from "./components/language-provider";
import { authDictionaries } from "./auth-dictionaries";
export default function ErrorPage({reset}:{reset:()=>void}) {
const {locale}=useLanguage(),t=authDictionaries[locale];
return <main id="main" className="shell py-24"><h1 className="mb-8 text-2xl font-semibold" role="alert">{t.unavailable}</h1><button className="primary-button cursor-pointer" onClick={reset}>{t.retry}</button></main>;
}
