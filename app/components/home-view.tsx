"use client";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "./language-provider";
import { dictionaries } from "../dictionaries";

const sections = ["routes", "equipment", "guides"];
export default function HomeView({year}:{year:number}) {
  const { locale } = useLanguage();
  const t = dictionaries[locale];
  return <>
    <a href="#main" className="skip-link">{t.skip}</a>
    <main id="main">
      <section className="shell grid items-center gap-10 pb-16 pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-20">
        <div>
          <p className="eyebrow mb-6 flex items-center gap-3"><span className="h-2 w-2 rounded-full bg-[var(--accent)]"/>{t.eyebrow}</p>
          <p className="mb-5 text-sm font-bold tracking-[.22em] text-[var(--muted)]">TAULA LAULA</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">{t.title}</h1>
          <p className="mt-7 max-w-lg text-base leading-relaxed text-[var(--muted)] sm:text-lg">{t.intro}</p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <Link href="/routes" className="primary-button">{t.cta}<span aria-hidden="true">↗</span></Link>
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
          <div><h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{t.heading}</h2></div>
          <p className="self-end text-base leading-8 text-[var(--muted)]">{t.description}</p>
        </div>
      </section>
      <section id="possibilities" aria-label={t.featuresLabel} className="shell py-16 lg:py-20">
        <div className="grid items-stretch gap-10 md:grid-cols-3 md:gap-8">
          {t.features.map((feature,i)=><article key={sections[i]} id={sections[i]} className="feature-card flex min-w-0 flex-col scroll-mt-8 rounded-2xl border border-[var(--border)] p-6">
            <div className="mb-8 flex items-center justify-between gap-2"><span className="feature-number">0{i+1}</span></div>
            <h3 className="mb-3 text-xl font-semibold tracking-tight">{feature.title}</h3><p className="text-sm leading-7 text-[var(--muted)]">{feature.text}</p>
            <div className="mt-auto pt-5">
              {i===0&&<Link className="nav-link inline-block py-3 text-sm font-semibold underline" href="/routes">{t.nav[0]}</Link>}
              {i===1&&<Link className="nav-link inline-block py-3 text-sm font-semibold underline" href="/equipment">{{kk:"Жабдық таңдау",ru:"Выбрать снаряжение",en:"Choose equipment"}[locale]}</Link>}
              {i===2&&<Link className="nav-link inline-block py-3 text-sm font-semibold underline" href="/guides">{t.chooseGuide}</Link>}
            </div>
          </article>)}
        </div>
      </section>
    </main>
    <footer className="border-t border-[var(--border)]"><div className="shell flex justify-end py-8"><span className="text-sm text-[var(--muted)]">© {year} TAULA</span></div></footer>
  </>;
}
