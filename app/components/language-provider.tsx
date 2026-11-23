"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { locales, type Locale } from "../dictionaries";
const LanguageContext = createContext<{locale: Locale; changeLanguage: (next: Locale) => void}>({locale:"ru", changeLanguage:()=>{}});
export function LanguageProvider({children}: {children: React.ReactNode}) {
const [locale, setLocale] = useState<Locale>("ru");
useEffect(() => {
try { const stored = localStorage.getItem("taula-language"); if (locales.includes(stored as Locale)) queueMicrotask(()=>setLocale(stored as Locale)); } catch {}
}, []);
useEffect(() => { document.documentElement.lang = locale; }, [locale]);
function changeLanguage(next: Locale) { setLocale(next); try { localStorage.setItem("taula-language", next); } catch {} }
return <LanguageContext.Provider value={{locale,changeLanguage}}>{children}</LanguageContext.Provider>;
}
export const useLanguage = () => useContext(LanguageContext);
