import assert from 'node:assert/strict';
import {createWeatherService,parseWeather,weatherWindow,weatherURL,fixedWindow} from '../lib/weather-provider';
import {WeatherError,WEATHER_TTL,almatyDay,validWeatherCoordinates} from '../lib/weather-shared';
import {weatherFixture} from './weather-fixture.mjs';
let checks=0;
function check(value:unknown,label:string){assert.ok(value,label);console.log('PASS '+label);checks++;}
const source={latitude:43.1,longitude:77.1,elevation:3200},initial=Date.parse('2026-12-09T18:50:00Z');
let now=initial,calls=0;
const fetcher=(async()=>{calls++;await new Promise(r=>setTimeout(r,5));return Response.json(weatherFixture(now));}) as typeof fetch;
const service=createWeatherService({fetcher,now:()=>now});
const url=weatherURL(source);
check(url.searchParams.get('elevation')==='3200'&&url.searchParams.get('timezone')==='Asia/Almaty'&&url.searchParams.get('wind_speed_unit')==='ms'&&!url.searchParams.has('models'),'DB elevation, units, timezone and default automatic Best Match');
check(!weatherURL({...source,elevation:null}).searchParams.has('elevation')&&weatherURL({...source,elevation:0}).searchParams.get('elevation')==='0','unknown height omitted; zero height preserved');
check(!validWeatherCoordinates(null,null)&&!validWeatherCoordinates(NaN,77)&&!validWeatherCoordinates(91,77)&&validWeatherCoordinates(0,0),'finite coordinate ranges; no fabricated fallback');
const results=await Promise.all(Array.from({length:20},()=>service.get(source)));
check(calls===1&&results.every(r=>r.hourly.length===24&&r.daily.length===5),'20 concurrent requests coalesce; 24 hours and 5 days');
const data=results[0];
check(data.current?.temperature===-12&&data.current.precipitation===0&&data.current.wind===0&&!data.partial,'negative temperatures and actual zeros retained');
check(data.hourly.every(h=>h.time>=now)&&data.daily[0].day==='2026-12-09'&&data.daily[4].day==='2026-12-13','no past hours; Almaty calendar days');
now+=11*60000;const midnight=await service.get(source);
check(calls===1&&midnight.daily[0].day==='2026-12-10'&&midnight.daily[4].day==='2026-12-14'&&midnight.hourly[0].time>=now&&midnight.fetchedAt===initial,'cache hit across midnight rewindows dates and preserves retrieval time');
now=initial+WEATHER_TTL;await service.get(source);check(calls===2,'successful cache expires at 30 minutes');
await service.get({...source,latitude:43.2});await service.get({...source,elevation:3300});check(calls===4,'coordinates and elevation both change the cache key');
const partial=weatherFixture(now);Reflect.deleteProperty(partial.current,'wind_gusts_10m');Reflect.deleteProperty(partial.hourly,'apparent_temperature');partial.hourly.precipitation[0]=null;
const p=weatherWindow(parseWeather(partial),source,now,now);
check(p.partial&&p.current?.gusts===null&&p.hourly[0].apparent===null&&p.current?.precipitation===0,'partial values are unavailable, never zero');
partial.current_units.temperature_2m='K';partial.current.weather_code=999;partial.hourly.precipitation_probability[24]=101;
check(parseWeather(partial).current?.temperature===null&&parseWeather(partial).current?.code===null,'wrong units, unknown code and invalid ranges rejected');
assert.throws(()=>parseWeather({timezone:'UTC'}),WeatherError);
assert.throws(()=>parseWeather({...weatherFixture(now),hourly:{time:Array(401).fill(now/1000)}}),WeatherError);
assert.throws(()=>weatherWindow(parseWeather({timezone:'Asia/Almaty'}),source,now,now),WeatherError);check(true,'invalid structure, excessive arrays and wholly missing data rejected');
for(const [code,fn] of [
 ['providerLimited',async()=>new Response('',{status:429,headers:{'Retry-After':'120'}})],
 ['service',async()=>new Response('',{status:503})],
 ['invalidResponse',async()=>new Response('{bad')],
 ['invalidResponse',async()=>Response.json({timezone:'Asia/Almaty'})],
 ['network',async()=>{throw new TypeError('offline');}],
 ['timeout',async(_url:unknown,init?:RequestInit)=>new Promise<Response>((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new Error('aborted'))))],
] as const){let failures=0;const s=createWeatherService({now:()=>now,timeoutMs:15,fetcher:(async(...args:Parameters<typeof fetch>)=>{failures++;return fn(...args);}) as typeof fetch});for(let i=0;i<2;i++)await assert.rejects(()=>s.get(source),(e:unknown)=>e instanceof WeatherError&&e.code===code);check(failures===1,code+' has timeout/error cooldown, retry cannot bypass it');}
let rateNow=now;const limit=fixedWindow(2,60000,()=>rateNow);check(limit()===0&&limit()===0&&limit()===60,'inbound fixed-window limit');rateNow+=60000;check(limit()===0,'limit resets after window');
const budget=createWeatherService({fetcher,now:()=>now});for(let i=0;i<20;i++)await budget.get({...source,longitude:70+i/100});await assert.rejects(()=>budget.get({...source,longitude:79}),(e:unknown)=>e instanceof WeatherError&&e.code==='limited');check(true,'upstream budget applies across distinct cache keys');
check(almatyDay(Date.parse('2026-12-09T19:00:00Z'))==='2026-12-10','UTC+5 midnight independent of host timezone');
console.log(`Weather unit checks: ${checks} passed`);
