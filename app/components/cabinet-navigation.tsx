"use client";
import Link from "next/link";
import type {ComponentProps,ReactNode} from "react";
import {useLanguage} from "./language-provider";
import {authDictionaries} from "../auth-dictionaries";
export function CabinetLink({className="",...props}:ComponentProps<typeof Link>){return <Link {...props} className={`primary-button cabinet-link ${className}`}/>;}
export function CabinetNavigation({children}:{children:ReactNode}){const{locale}=useLanguage();return <nav className="cabinet-navigation" aria-label={authDictionaries[locale].account}>{children}</nav>;}
