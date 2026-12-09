"use client";
import { useEffect,useId,useRef,useState,type ComponentProps,type ReactNode } from "react";
import { useLanguage } from "./language-provider";
import type { Locale } from "../dictionaries";
const languages=[{code:"kk",suffix:"Kk",label:"Қазақша"},{code:"ru",suffix:"Ru",label:"Русский"},{code:"en",suffix:"En",label:"English"}] as const;
export const adminFormTexts={ru:{translations:"Переводы",invalid:"Проверьте отмеченные поля.",details:"Основные сведения"},kk:{translations:"Аудармалар",invalid:"Белгіленген өрістерді тексеріңіз.",details:"Негізгі мәліметтер"},en:{translations:"Translations",invalid:"Check the highlighted fields.",details:"Basic details"}};
type Control=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;
export function revealAdminFields(form:HTMLFormElement,names:string[]){
  const controls=[...form.querySelectorAll<Control>("input,textarea,select")];
  for(const field of controls){if(names.includes(field.name)){field.setAttribute("aria-invalid","true");field.dataset.formInvalid="true";}else if(field.dataset.formInvalid){field.removeAttribute("aria-invalid");delete field.dataset.formInvalid;}}
  form.dispatchEvent(new CustomEvent("taula-form-errors",{detail:names}));
  const first=controls.find(f=>names.includes(f.name)&&f.closest("[data-translation-language]"))??controls.find(f=>names.includes(f.name));if(first)requestAnimationFrame(()=>{first.focus();first.scrollIntoView({block:"center",behavior:"instant"});});
}
export function validateAdminForm(form:HTMLFormElement,extraFields:string[]=[]){
  const names=[...new Set([...form.querySelectorAll<Control>("input,textarea,select")].filter(f=>f.willValidate&&(!f.validity.valid||f.required&&!f.value.trim())).map(f=>f.name).concat(extraFields))];
  revealAdminFields(form,names);return !names.length;
}
export function AdminForm({onSubmit,...props}:ComponentProps<"form">){return <form {...props} noValidate onSubmit={e=>{e.preventDefault();if(validateAdminForm(e.currentTarget))onSubmit?.(e);}}/>;}
export function AdminFieldset({title,children,className="",...props}:Omit<ComponentProps<"fieldset">,"title">&{title:ReactNode}){
  return <fieldset {...props} className={`auth-card admin-fieldset ${className}`}><legend className="sr-only">{title}</legend><h2 className="admin-card-heading">{title}</h2>{children}</fieldset>;
}
export function TranslationTabs({children,title,disabled=false}:{children:(suffix:"Kk"|"Ru"|"En")=>ReactNode;title?:string;disabled?:boolean}){
  const {locale}=useLanguage(),t=adminFormTexts[locale],id=useId(),root=useRef<HTMLFieldSetElement>(null);
  const [chosen,setChosen]=useState<Locale|null>(null),[errors,setErrors]=useState<string[]>([]);const active=chosen??locale;
  useEffect(()=>{const form=root.current?.closest("form");if(!form)return;
    function receive(event:Event){const names=(event as CustomEvent<string[]>).detail;setErrors(names);const first=root.current?.querySelector<Control>("[data-form-invalid]");const panel=first?.closest<HTMLElement>("[data-translation-language]");if(panel&&root.current?.contains(panel))setChosen(panel.dataset.translationLanguage as Locale);}
    form.addEventListener("taula-form-errors",receive);return()=>form.removeEventListener("taula-form-errors",receive);
  },[]);
  return <AdminFieldset ref={root} title={title??t.translations} disabled={disabled} className="translation-tabs" onChange={event=>{const field=event.target as unknown as Control;if(field.name&&field.validity.valid){if(errors.includes(field.name))setErrors(old=>old.filter(n=>n!==field.name));field.removeAttribute("aria-invalid");delete field.dataset.formInvalid;}}}>
    <div role="tablist" aria-label={title??t.translations} className="translation-tablist">{languages.map(({code,suffix,label},i)=>{const bad=errors.some(name=>name.endsWith(suffix));return <button key={code} type="button" role="tab" id={`${id}-${code}-tab`} aria-controls={`${id}-${code}-panel`} aria-selected={active===code} data-invalid={bad||undefined} aria-describedby={bad?`${id}-errors`:undefined} className="translation-tab" tabIndex={active===code?0:-1} onClick={()=>setChosen(code)} onKeyDown={e=>{let next:number;if(e.key==="ArrowRight")next=(i+1)%3;else if(e.key==="ArrowLeft")next=(i+2)%3;else if(e.key==="Home")next=0;else if(e.key==="End")next=2;else return;e.preventDefault();setChosen(languages[next].code);document.getElementById(`${id}-${languages[next].code}-tab`)?.focus();}}>{label}{bad&&<span aria-hidden="true"> !</span>}</button>;})}</div>
    {languages.map(({code,suffix})=><div key={code} id={`${id}-${code}-panel`} role="tabpanel" aria-labelledby={`${id}-${code}-tab`} data-translation-language={code} hidden={active!==code} className="translation-panel">{children(suffix)}</div>)}
    {errors.some(n=>/(Kk|Ru|En)$/.test(n))&&<p id={`${id}-errors`} role="status" className="text-sm text-[var(--muted)]">{t.invalid}</p>}
  </AdminFieldset>;
}
