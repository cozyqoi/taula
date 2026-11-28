"use client";
import Link from "next/link";
import { useLanguage } from "./components/language-provider";
import { catalogDictionaries } from "./catalog-dictionaries";
export default function NotFound(){const {locale}=useLanguage(),t=catalogDictionaries[locale];return <main id="main" className="shell py-24"><h1 className="text-3xl font-semibold">{t.missing}</h1><Link href="/routes" className="primary-button mt-8">{t.back}</Link></main>;}
