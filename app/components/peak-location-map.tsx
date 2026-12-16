"use client";
import {useEffect,useId,useRef,useState} from "react";
import type {Map as LeafletMap,Marker} from "leaflet";
import {peakPoint,coordinatesFromMap,ALMATY_MOUNTAINS_OVERVIEW,type PeakPoint} from "@/lib/peak-location";
import {MAP_TILE_URL,MAP_TILE_OPTIONS} from "@/lib/map-provider";
import {peakLocationDictionaries} from "../peak-location-dictionaries";
import {useLanguage} from "./language-provider";
import "leaflet/dist/leaflet.css";
import "./route-map.css";
import "./peak-location-map.css";

type Props={latitude?:number|string|null;longitude?:number|string|null;onChange?:(point:PeakPoint|null)=>void;disabled?:boolean;compact?:boolean;name?:string};
export function PeakLocationMap({latitude,longitude,onChange,disabled=false,compact=false,name}:Props){
 const {locale}=useLanguage(),t=peakLocationDictionaries[locale],id=useId();
 const element=useRef<HTMLDivElement>(null),sync=useRef<((point:PeakPoint|null)=>void)|null>(null);
 const latest=useRef({latitude,longitude,onChange,disabled});
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<"loading"|"ready"|"error">("loading"),[tileError,setTileError]=useState(false);
 const editable=!!onChange,point=peakPoint(latitude,longitude),empty=(latitude==null||latitude==="")&&(longitude==null||longitude===""),show=editable||!!point;
 // Keep callbacks and inputs current without rebuilding Leaflet on every keystroke.
 useEffect(()=>{latest.current={latitude,longitude,onChange,disabled};sync.current?.(peakPoint(latitude,longitude));},[latitude,longitude,onChange,disabled]);
 useEffect(()=>{
  if(!show)return;
  let disposed=false,map:LeafletMap|undefined,marker:Marker|undefined,resize:ResizeObserver|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  queueMicrotask(()=>{if(!disposed){setState("loading");setTileError(false);}});
  void(async()=>{
   try{
    const L=await import("leaflet");if(disposed||!element.current)return;
    map=L.map(element.current,{scrollWheelZoom:false,zoomControl:false,attributionControl:true,fadeAnimation:false,zoomAnimation:false,worldCopyJump:true});
    L.control.zoom({zoomInTitle:t.zoomIn,zoomOutTitle:t.zoomOut}).addTo(map);
    const text=document.createElement("span");text.textContent=name?`${t.point}: ${name}`:t.point;
    const update=(p:PeakPoint|null)=>{
     if(disposed||!map)return;
     if(!p){marker?.remove();marker=undefined;if((latest.current.latitude==null||latest.current.latitude==="")&&(latest.current.longitude==null||latest.current.longitude===""))map.setView(ALMATY_MOUNTAINS_OVERVIEW,9,{animate:false});return;}
     if(!marker){marker=L.marker(p,{title:text.textContent!,alt:text.textContent!,draggable:editable&&!latest.current.disabled,keyboard:true,icon:L.divIcon({className:"taula-peak-marker",html:"&#9650;",iconSize:[32,32],iconAnchor:[16,16]})}).bindTooltip(text).addTo(map);marker.on("dragend",()=>{if(latest.current.disabled||!marker)return;const pos=marker.getLatLng(),next=coordinatesFromMap(pos.lat,pos.lng);if(next)latest.current.onChange?.(next);});}
     else marker.setLatLng(p);
     if(editable&&!latest.current.disabled)marker.dragging?.enable();else marker.dragging?.disable();
     map.setView(p,Math.max(map.getZoom()||0,13),{animate:false});
    };
    sync.current=update;map.setView(ALMATY_MOUNTAINS_OVERVIEW,9,{animate:false});update(peakPoint(latest.current.latitude,latest.current.longitude));
    if(editable)map.on("click",event=>{if(latest.current.disabled)return;const p=coordinatesFromMap(event.latlng.lat,event.latlng.lng);if(p)latest.current.onChange?.(p);});
    const tiles=L.tileLayer(MAP_TILE_URL,MAP_TILE_OPTIONS);
    tiles.on("tileerror",()=>{if(!disposed)setTileError(true);});
    tiles.on("load",()=>clearTimeout(timer));
    timer=setTimeout(()=>{if(!disposed)setTileError(true);},15000);tiles.addTo(map);
    resize=new ResizeObserver(()=>{if(!disposed)map?.invalidateSize({pan:false});});resize.observe(element.current);setState("ready");
   }catch{if(!disposed)setState("error");}
  })();
  return()=>{disposed=true;clearTimeout(timer);sync.current=null;resize?.disconnect();map?.remove();};
 },[show,editable,t,name,attempt]);
 return <section className="taula-peak-map min-w-0" data-compact={compact||undefined} aria-labelledby={id}>
  <h2 id={id} className={compact?"break-words text-lg font-semibold":"break-words text-2xl font-semibold"}>{t.title}{name?`: ${name}`:""}</h2>
  {editable&&<p id={`${id}-hint`} className="mt-3 text-sm text-[var(--muted)]">{t.hint}</p>}
  {show?<><div className="taula-map-frame" aria-busy={state==="loading"}><div ref={element} className="taula-map-canvas" role="region" aria-label={t.title} aria-describedby={editable?`${id}-hint`:undefined}/>{state!=="ready"&&<p className="taula-map-status" role={state==="error"?"alert":"status"}>{state==="error"?t.error:t.loading}</p>}</div>{tileError&&<p role="alert" className="notice mt-4">{t.tileError}</p>}</>:<p className="mt-3 text-sm text-[var(--muted)]">{t.missing}</p>}
  <p className="taula-map-note" aria-live="polite">{point?`${editable?t.selected:t.saved}: ${point[0]}, ${point[1]}`:editable?empty?t.overview:t.incomplete:null}</p>
  {editable&&<p className="taula-map-note">{t.unsaved}</p>}
  <div className="taula-map-actions">{editable&&<button type="button" className="secondary-button" disabled={disabled||empty} onClick={()=>onChange?.(null)}>{t.remove}</button>}{(state==="error"||tileError)&&show&&<button type="button" className="secondary-button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button>}{show&&<a className="nav-link py-3 text-sm underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t.mapIssue}</a>}</div>
 </section>;
}
