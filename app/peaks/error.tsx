"use client";
import { CatalogState } from "../components/catalog-view";
export default function Error({reset}:{reset:()=>void}){return <CatalogState error retry={reset}/>;}
