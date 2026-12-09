"use client";
import { useEffect,useRef,useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import type { RouteGeometry,GpxPoint } from "@/lib/gpx";
import { useLanguage } from "./language-provider";
import { mapDictionaries } from "../map-dictionaries";
import "leaflet/dist/leaflet.css";
import "./route-map.css";
// Namespaced regular CSS also works with this project's Tailwind Turbopack CSS loader.
const styles={section:"taula-route-map",frame:"taula-map-frame",canvas:"taula-map-canvas",status:"taula-map-status",empty:"taula-map-empty",actions:"taula-map-actions",legend:"taula-map-legend",start:"taula-map-start",finish:"taula-map-finish",loop:"taula-map-loop",marker:"taula-map-marker",note:"taula-map-note"};

export function RouteMap({routeId,version,preview=false,initialEmpty=false}:{routeId:string;version?:string;preview?:boolean;initialEmpty?:boolean}){
  const {locale}=useLanguage(),t=mapDictionaries[locale];
  const container=useRef<HTMLDivElement>(null),mapRef=useRef<LeafletMap|null>(null),fitRef=useRef<(()=>void)|null>(null);
  const [attempt,setAttempt]=useState(0),[state,setState]=useState<"loading"|"ready"|"empty"|"selection"|"error"|"mapError">("loading"),[data,setData]=useState<RouteGeometry|null>(null),[tileError,setTileError]=useState(false),[tilesLoading,setTilesLoading]=useState(false);
  useEffect(()=>{
    if(initialEmpty)return;
    const controller=new AbortController();let disposed=false,resize:ResizeObserver|undefined,map:LeafletMap|undefined,tileTimeout:ReturnType<typeof setTimeout>|undefined;
    // Start with a fresh instance after locale, route attachment or retry changes.
    queueMicrotask(()=>{if(!disposed){setState("loading");setData(null);setTileError(false);setTilesLoading(false);}});
    const timeout=setTimeout(()=>controller.abort(),20000);
    async function load(){
      let result:RouteGeometry;
      try{const response=await fetch(`/api/routes/${encodeURIComponent(routeId)}/geometry`,{cache:"no-store",signal:controller.signal});if(!response.ok)throw new Error();result=await response.json();}
      catch{if(!disposed)setState("error");return;}finally{clearTimeout(timeout);}
      if(disposed)return;setData(result);
      if(result.selectionRequired){setState("selection");return;}
      if(!result.geometry&&!result.coordinates.length){setState("empty");return;}
      try{
        // No Leaflet module is evaluated on the server, including during prerendering.
        const L=await import("leaflet");if(disposed||!container.current)return;
        map=L.map(container.current,{scrollWheelZoom:false,zoomControl:false,attributionControl:true,fadeAnimation:false,zoomAnimation:false});mapRef.current=map;
        L.control.zoom({zoomInTitle:t.zoomIn,zoomOutTitle:t.zoomOut}).addTo(map);
        const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,keepBuffer:0,updateWhenIdle:true,referrerPolicy:"strict-origin-when-cross-origin",attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});
        tiles.on("tileerror",()=>{if(!disposed){setTileError(true);setTilesLoading(false);}});
        tiles.on("load",()=>{clearTimeout(tileTimeout);if(!disposed)setTilesLoading(false);});
        const geometry=result.geometry;
        const pointRenderer=L.canvas({padding:.1});
        function textNode(label:string){const node=document.createElement("span");node.textContent=label;return node;}
        function marker(point:GpxPoint,label:string,kind:"start"|"finish"|"loop",symbol:string){
          L.marker(point,{title:label,alt:label,keyboard:true,icon:L.divIcon({className:`${styles.marker} ${styles[kind]}`,html:symbol,iconSize:[30,30],iconAnchor:[15,15]})}).bindTooltip(textNode(label)).addTo(map!);
        }
        if(geometry){
          for(const segment of geometry.segments){if(segment.length>1)L.polyline(segment,{color:"#17324d",weight:4,opacity:.95,smoothFactor:1}).addTo(map);else if(segment[0])L.circleMarker(segment[0],{renderer:pointRenderer,radius:5,color:"#17324d",fillOpacity:1}).addTo(map);}
          for(const point of geometry.waypoints)L.circleMarker(point,{renderer:pointRenderer,radius:5,color:"#17324d",fillColor:"#7195ad",fillOpacity:.85}).bindTooltip(textNode(t.point)).addTo(map);
          if(geometry.start){if(geometry.closed)marker(geometry.start,t.loop,"loop","↺");else {marker(geometry.start,t.start,"start","1");if(geometry.finish)marker(geometry.finish,t.finish,"finish","2");}}
        }else{
          const [a,b]=result.coordinates,combined=a&&b&&a.point[0]===b.point[0]&&a.point[1]===b.point[1];
          if(combined)marker(a.point,`${t.adminStart} / ${t.adminFinish}`,"loop","↺");
          else for(const point of result.coordinates)marker(point.point,point.kind==="start"?t.adminStart:t.adminFinish,point.kind,point.kind==="start"?"1":"2");
        }
        const bounds=L.latLngBounds(geometry?.bounds??result.coordinates.map(c=>c.point));
        const fit=()=>{if(!disposed)map!.fitBounds(bounds,{padding:[28,28],maxZoom:16,animate:false});};
        fitRef.current=fit;fit();setTilesLoading(true);tiles.addTo(map);
        tileTimeout=setTimeout(()=>{if(!disposed){setTileError(true);setTilesLoading(false);}},15000);
        resize=new ResizeObserver(()=>{if(!disposed){map!.invalidateSize({pan:false});fit();}});resize.observe(container.current);setState("ready");
      }catch{if(!disposed)setState("mapError");}
    }
    void load();
    return()=>{disposed=true;clearTimeout(timeout);clearTimeout(tileTimeout);controller.abort();resize?.disconnect();fitRef.current=null;mapRef.current=null;map?.remove();};
  },[routeId,version,attempt,t,initialEmpty]);
  const geometry=data?.geometry,hasLine=geometry?.segments.some(s=>s.length>1),empty=initialEmpty||state==="empty"||state==="selection";
  return <section className={styles.section} aria-label={t.title}>
    <h2 className="text-2xl font-semibold tracking-tight">{t.title}</h2>
    {preview&&<p className={styles.note}>{t.savedOnly}</p>}
    <div className={empty?styles.empty:styles.frame} aria-busy={!empty&&state==="loading"}>
      <div ref={container} className={styles.canvas} role="region" aria-label={t.mapLabel} hidden={empty}/>
      {state==="loading"&&!empty&&<p role="status" className={styles.status}>{t.loading}</p>}
      {empty&&<p role="status">{state==="selection"?t.selectionRequired:<>{t.noGpx} {t.noCoordinates}</>}</p>}
      {(state==="error"||state==="mapError")&&<p role="alert" className={styles.status}>{state==="error"?t.unavailable:t.mapError}</p>}
    </div>
    {tileError&&!empty&&<p role="alert" className="notice mt-4">{t.tileError}</p>}
    {tilesLoading&&!tileError&&!empty&&<p role="status" className={styles.note}>{t.tilesLoading}</p>}
    {state==="ready"&&!empty&&<>
      <div className={styles.legend}>{geometry?.start?(geometry.closed?<span><i className={styles.loop}>↺</i>{t.loop}</span>:<><span><i className={styles.start}>1</i>{t.start}</span><span><i className={styles.finish}>2</i>{t.finish}</span></>):data?.coordinates.map(c=><span key={c.kind}><i className={styles[c.kind]}>{c.kind==="start"?"1":"2"}</i>{c.kind==="start"?t.adminStart:t.adminFinish}</span>)}</div>
      <p className={styles.note}>{geometry?(hasLine?t.order:t.waypoints):t.coordinatesOnly}</p>
      {geometry?.simplified&&<p className={styles.note}>{t.simplified}</p>}
    </>}
    <div className={styles.actions}>
      {state==="ready"&&!empty&&<button className="secondary-button" type="button" onClick={()=>fitRef.current?.()}>{t.fit}</button>}
      {(state==="error"||state==="mapError"||tileError)&&<button className="secondary-button" type="button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button>}
      {state==="ready"&&!empty&&<a className="nav-link py-3 text-sm underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t.mapIssue}</a>}
    </div>
    <p className={styles.note}>{t.note}</p>
  </section>;
}
