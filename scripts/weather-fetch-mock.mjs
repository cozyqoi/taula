// Loaded only by the isolated integration-test server; no app test switches.
import {appendFileSync} from 'node:fs';
import {weatherFixture} from './weather-fixture.mjs';
const original=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(url.origin!=='https://api.open-meteo.com')return original(input,init);
 appendFileSync('.auth-test/weather-provider-calls.jsonl',JSON.stringify({url:url.toString(),at:Date.now()})+'\n');
 const lat=Number(url.searchParams.get('latitude'));
 if(lat===46)return new Response('',{status:429,headers:{'Retry-After':'120'}});
 if(lat===47)return new Promise((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new Error('aborted'))));
 if(lat===48)return new Response('',{status:503});
 if(lat===49)return new Response('{broken');
 if(lat===50)throw new TypeError('synthetic offline');
 const data=weatherFixture();
 if(lat===45){delete data.current.apparent_temperature;delete data.hourly.wind_gusts_10m;data.daily.precipitation_sum[0]=null;}
 return Response.json(data);
};
