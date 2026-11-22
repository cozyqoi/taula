"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { dictionaries, locales, type Locale } from "./dictionaries";

const sections = ["routes", "equipment", "guides"];
export default function Home() {
  const [locale, setLocale] = useState<Locale>("ru");
  useEffect(() => {
    try {
      const stored = localStorage.getItem("taula-language");
      if (locales.includes(stored as Locale)) queueMicrotask(() => setLocale(stored as Locale));
    } catch { /* Switching remains available if storage is blocked. */ }
  }, []);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  function changeLanguage(next: Locale) {
    setLocale(next);
    try { localStorage.setItem("taula-language", next); } catch { /* Use in-memory preference. */ }
  }
  const t = dictionaries[locale];
  return <>
    <a href="#main" className="skip-link">{t.skip}</a>
    <header className="border-b border-[var(--border)]">
      <div className="shell flex flex-wrap items-center justify-between gap-5 py-6">
        <a href="#" className="brand flex items-center gap-2" aria-label="TAULA">
          <svg viewBox="0 0 40 32" fill="none" aria-hidden="true" className="h-8 w-10"><path d="M2 28 15 5l8 14 5-8 10 17H2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="m10 14 5 3 4-4" stroke="currentColor" strokeWidth="2"/></svg>
          <span>TAULA<span className="text-[var(--accent)]">.</span></span>
        </a>
        <nav aria-label={t.about} className="order-3 flex w-full justify-center gap-7 text-sm font-semibold md:order-none md:w-auto">
          {t.nav.map((label,i) => <a key={sections[i]} href={"#"+sections[i]} className="nav-link py-2">{label}</a>)}
        </nav>
        <div role="group" aria-label={t.language} className="flex rounded-full border border-[var(--border)] p-1">
          {locales.map(code => <button key={code} type="button" lang={code} aria-label={{kk:"Қазақша",ru:"Русский",en:"English"}[code]} aria-pressed={locale===code} onClick={()=>changeLanguage(code)} className={"language "+(locale===code?"selected":"")}>{code.toUpperCase()}</button>)}
        </div>
      </div>
    </header>
    <main id="main">
      <section className="shell grid items-center gap-10 pb-16 pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-20">
        <div>
          <p className="eyebrow mb-6 flex items-center gap-3"><span className="h-2 w-2 rounded-full bg-[var(--accent)]"/>{t.eyebrow}</p>
          <p className="mb-5 text-sm font-bold tracking-[.22em] text-[var(--muted)]">TAULA LAULA</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">{t.title}</h1>
          <p className="mt-7 max-w-lg text-base leading-relaxed text-[var(--muted)] sm:text-lg">{t.intro}</p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <a href="#possibilities" className="primary-button">{t.cta}<span aria-hidden="true">↗</span></a>
            <a href="#about" className="nav-link py-3 text-sm font-semibold">{t.about} <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <figure>
          <div className="landscape">
            <Image src="/images/talgar.webp" alt={t.photoAlt} fill sizes="(min-width: 1280px) 560px, (min-width: 1024px) 46vw, 100vw" preload className="mountain-photo" />
          </div>
          <figcaption className="mt-3 text-xs text-[var(--muted)]">{t.photoSource}: <a className="nav-link underline underline-offset-4" href="https://trekking-club.com/">Trekking Club</a></figcaption>
        </figure>
      </section>
      <section id="about" className="border-y border-[var(--border)] bg-[var(--surface)] py-16 lg:py-20">
        <div className="shell grid gap-8 md:grid-cols-2 md:gap-16">
          <div><p className="eyebrow mb-5 text-[var(--muted)]">01 / TAULA</p><h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{t.heading}</h2></div>
          <p className="self-end text-base leading-8 text-[var(--muted)]">{t.description}</p>
        </div>
      </section>
      <section id="possibilities" aria-label={t.cta} className="shell py-16 lg:py-20">
        <div className="grid gap-10 md:grid-cols-3 md:gap-8">
          {t.features.map((feature,i)=><article key={sections[i]} id={sections[i]} className="feature-card scroll-mt-8 rounded-2xl border border-[var(--border)] p-6">
            <div className="mb-8 flex items-center justify-between gap-2"><span className="feature-number">0{i+1}</span><span className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)]">{t.future}</span></div>
            <h3 className="mb-3 text-xl font-semibold tracking-tight">{feature.title}</h3><p className="text-sm leading-7 text-[var(--muted)]">{feature.text}</p>
          </article>)}
        </div>
      </section>
    </main>
    <footer className="border-t border-[var(--border)]"><div className="shell flex flex-wrap items-center justify-between gap-4 py-8"><span className="text-xl font-bold tracking-tight">TAULA.</span><p className="text-xs text-[var(--muted)]">TAULA LAULA</p><span className="text-xs text-[var(--muted)]">© 2026 TAULA</span></div></footer>
  </>;
}
