"use client";
import { useSyncExternalStore } from "react";
import type { Cart } from "@/lib/rental-shared";
const key="taula-rental-cart-v1";
function subscribe(fn:()=>void){window.addEventListener("storage",fn);window.addEventListener("taula-cart",fn);return()=>{window.removeEventListener("storage",fn);window.removeEventListener("taula-cart",fn);};}
function snapshot(){try{return localStorage.getItem(key)??"";}catch{return "";}}
const empty:Cart={items:[],startsOn:"",returnsOn:"",requestKey:""};
export function readCart():Cart{try{const raw=JSON.parse(snapshot());if(!raw||!Array.isArray(raw.items)||raw.items.length>50)return empty;return {items:raw.items.filter((i:Cart["items"][number])=>typeof i.equipmentId==="string"&&Number.isInteger(i.quantity)&&i.quantity>0),startsOn:typeof raw.startsOn==="string"?raw.startsOn:"",returnsOn:typeof raw.returnsOn==="string"?raw.returnsOn:"",requestKey:typeof raw.requestKey==="string"?raw.requestKey:""};}catch{return empty;}}
export function writeCart(cart:Cart){localStorage.setItem(key,JSON.stringify(cart));window.dispatchEvent(new Event("taula-cart"));}
export function useRentalCart(){const raw=useSyncExternalStore(subscribe,snapshot,()=>null);return {ready:raw!==null,cart:raw===null?empty:readCart(),update:(patch:Partial<Cart>)=>writeCart({...readCart(),...patch,requestKey:crypto.randomUUID()})};}
