import {WEATHER_TIMEZONE,WEATHER_TTL,WeatherError,almatyDay,calendarDays,validWeatherCoordinates,weatherCondition,type PeakWeatherSource,type WeatherPoint,type WeatherCurrent,type WeatherDay,type WeatherData} from "./weather-shared";
export const WEATHER_PARAMETERS={
 current:"temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code,precipitation_probability,precipitation",
 hourly:"temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code,precipitation_probability,precipitation",
 daily:"temperature_2m_min,temperature_2m_max,weather_code,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max",
 timezone:WEATHER_TIMEZONE,timeformat:"unixtime",temperature_unit:"celsius",wind_speed_unit:"ms",precipitation_unit:"mm",forecast_days:"6",
} as const;
export function weatherURL(source:PeakWeatherSource){if(!validWeatherCoordinates(source.latitude,source.longitude)||source.elevation!==null&&(!Number.isFinite(source.elevation)||source.elevation< -12000||source.elevation>100000))throw new WeatherError("coordinates",422);const url=new URL("https://api.open-meteo.com/v1/forecast");for(const[k,v]of Object.entries(WEATHER_PARAMETERS))url.searchParams.set(k,v);url.searchParams.set("latitude",String(source.latitude));url.searchParams.set("longitude",String(source.longitude));if(source.elevation!==null)url.searchParams.set("elevation",String(source.elevation));return url;}
type Obj=Record<string,unknown>;
const obj=(value:unknown):Obj=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Obj:{};
const numeric=(value:unknown,min:number,max:number)=>typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max?value:null;
const epoch=(value:unknown)=>{const n=numeric(value,946684800,7258118400);return n===null?null:n*1000;};
const definitions={temperature:["temperature_2m","°C",-150,100],apparent:["apparent_temperature","°C",-180,150],wind:["wind_speed_10m","m/s",0,200],gusts:["wind_gusts_10m","m/s",0,250],code:["weather_code","wmo code",0,99],probability:["precipitation_probability","%",0,100],precipitation:["precipitation","mm",0,10000]} as const;
function value(data:Obj,units:Obj,field:readonly[string,string,number,number],index?:number){const[key,unit,min,max]=field;if(units[key]!==unit)return null;const raw=index===undefined?data[key]:Array.isArray(data[key])?data[key][index]:undefined;return numeric(raw,min,max);}
function point(data:Obj,units:Obj,time:number,index?:number):WeatherPoint{const fields=Object.fromEntries(Object.entries(definitions).map(([key,definition])=>[key,value(data,units,definition,index)])) as Omit<WeatherPoint,"time">;if(fields.code!==null&&(!Number.isInteger(fields.code)||!weatherCondition(fields.code)))fields.code=null;return {time,...fields};}
const pointUseful=(p:WeatherPoint)=>Object.keys(definitions).some(key=>p[key as keyof typeof definitions]!==null);
const pointComplete=(p:WeatherPoint)=>Object.values(p).every(v=>v!==null);
export type ParsedWeather={current:WeatherCurrent|null;hourly:WeatherPoint[];daily:WeatherDay[]};
export function parseWeather(input:unknown):ParsedWeather{
 const data=obj(input);if(data.error||data.timezone!==WEATHER_TIMEZONE)throw new WeatherError("invalidResponse");
 const current=obj(data.current),ct=epoch(current.time),hourly=obj(data.hourly),daily=obj(data.daily),hu=obj(data.hourly_units),du=obj(data.daily_units);
 const times=Array.isArray(hourly.time)?hourly.time:[],days=Array.isArray(daily.time)?daily.time:[];if(times.length>400||days.length>16)throw new WeatherError("invalidResponse");
 const rows:WeatherPoint[]=[];for(let i=0;i<times.length;i++){const time=epoch(times[i]);if(time!==null&&!rows.some(r=>r.time===time))rows.push(point(hourly,hu,time,i));}
 const summaries:WeatherDay[]=[];for(let i=0;i<days.length;i++){const time=epoch(days[i]);if(time===null)continue;let min=value(daily,du,["temperature_2m_min","°C",-150,100],i),max=value(daily,du,["temperature_2m_max","°C",-150,100],i);if(min!==null&&max!==null&&min>max){min=null;max=null;}const rawCode=value(daily,du,["weather_code","wmo code",0,99],i),code=rawCode!==null&&Number.isInteger(rawCode)&&weatherCondition(rawCode)?rawCode:null;const day=almatyDay(time);if(summaries.some(r=>r.day===day))continue;summaries.push({day,min,max,code,probability:value(daily,du,["precipitation_probability_max","%",0,100],i),precipitation:value(daily,du,["precipitation_sum","mm",0,10000],i),wind:value(daily,du,["wind_speed_10m_max","m/s",0,200],i),gusts:value(daily,du,["wind_gusts_10m_max","m/s",0,250],i)});}
 return {current:ct===null?null:{...point(current,obj(data.current_units),ct),interval:numeric(current.interval,1,86400)},hourly:rows.sort((a,b)=>a.time-b.time),daily:summaries};
}
export function weatherWindow(raw:ParsedWeather,source:PeakWeatherSource,fetchedAt:number,now:number):WeatherData{
 const hours=new Map(raw.hourly.map(p=>[p.time,p])),dayMap=new Map(raw.daily.map(d=>[d.day,d]));const start=Math.ceil(now/3600000)*3600000;
 const hourly=Array.from({length:24},(_,i)=>{const time=start+i*3600000;return hours.get(time)??{time,temperature:null,apparent:null,wind:null,gusts:null,code:null,probability:null,precipitation:null};});
 const daily=calendarDays(now).map(day=>dayMap.get(day)??{day,min:null,max:null,code:null,probability:null,precipitation:null,wind:null,gusts:null});
 const current=raw.current&&raw.current.time<=now+900000&&raw.current.time>=now-2*3600000?raw.current:null;
 if(!(current&&pointUseful(current))&&!hourly.some(pointUseful)&&!daily.some(d=>Object.entries(d).some(([k,v])=>k!=="day"&&v!==null)))throw new WeatherError("invalidResponse");
 return {fetchedAt,servedAt:now,source,current,hourly,daily,partial:!current||current.interval===null||!pointComplete(current)||hourly.some(p=>!pointComplete(p))||daily.some(d=>Object.values(d).some(v=>v===null))};
}
// In-memory fixed windows, matching the project's existing rate-limit approach.
// These budgets apply to the whole weather service process, independent of IDs,
// incoming headers or query strings, including provider variable-call weighting.
export function fixedWindow(max:number,windowMs:number,now:()=>number){let start=now(),count=0;return ()=>{const time=now();if(time>=start+windowMs){start=time;count=0;}if(count>=max)return Math.max(1,Math.ceil((start+windowMs-time)/1000));count++;return 0;};}
export function createWeatherService({fetcher=fetch,now=Date.now,timeoutMs=8000,maxEntries=256}:{fetcher?:typeof fetch;now?:()=>number;timeoutMs?:number;maxEntries?:number}={}){
 type Entry={value?:ParsedWeather;fetchedAt?:number;expires:number;error?:WeatherError};const entries=new Map<string,Entry>(),pending=new Map<string,Promise<Entry>>();
 const budgets=[fixedWindow(20,60000,now),fixedWindow(200,3600000,now),fixedWindow(1000,86400000,now)];
 function put(key:string,entry:Entry){entries.delete(key);entries.set(key,entry);while(entries.size>maxEntries)entries.delete(entries.keys().next().value!);}
 async function load(url:URL,source:PeakWeatherSource):Promise<Entry>{const denied=budgets.map(check=>check()).filter(Boolean);if(denied.length){const error=new WeatherError("limited",429,Math.max(...denied));return {expires:now()+error.retryAfter*1000,error};}const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{const response=await fetcher(url,{signal:controller.signal,cache:"no-store",redirect:"error",headers:{Accept:"application/json"}});if(response.status===429){const header=response.headers.get("retry-after"),seconds=header&&/^\d+$/.test(header)?Number(header):header?Math.ceil((Date.parse(header)-now())/1000):60;throw new WeatherError("providerLimited",503,Number.isFinite(seconds)?Math.max(60,Math.min(86400,seconds)):60);}if(!response.ok)throw new WeatherError("service");
   const reader=response.body?.getReader();if(!reader)throw new WeatherError("invalidResponse");let text="",bytes=0;const decoder=new TextDecoder();while(true){const result=await reader.read();if(result.done)break;bytes+=result.value.byteLength;if(bytes>524288){await reader.cancel();throw new WeatherError("invalidResponse");}text+=decoder.decode(result.value,{stream:true});}text+=decoder.decode();const value=parseWeather(JSON.parse(text)),fetchedAt=now();weatherWindow(value,source,fetchedAt,fetchedAt);return {value,fetchedAt,expires:fetchedAt+WEATHER_TTL};
  }catch(caught){const error=caught instanceof WeatherError?caught:caught instanceof SyntaxError?new WeatherError("invalidResponse"):new WeatherError(controller.signal.aborted?"timeout":"network");return {expires:now()+error.retryAfter*1000,error};}finally{clearTimeout(timer);}
 }
 return {async get(source:PeakWeatherSource){const url=weatherURL(source),key="best-match-v1:"+url.search;let entry=entries.get(key);if(!entry||entry.expires<=now()){let job=pending.get(key);if(!job){if(pending.size>=maxEntries)throw new WeatherError("limited",429);job=load(url,source).then(value=>{put(key,value);return value;}).finally(()=>pending.delete(key));pending.set(key,job);}entry=await job;}if(entry.error)throw entry.error;return weatherWindow(entry.value!,source,entry.fetchedAt!,now());}};
}
