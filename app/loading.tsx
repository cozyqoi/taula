"use client";
import { useLanguage } from "./components/language-provider";
import { authDictionaries } from "./auth-dictionaries";
export default function Loading() {
const {locale}=useLanguage();
return <main id="main" className="shell py-24" role="status">{authDictionaries[locale].loading}</main>;
}