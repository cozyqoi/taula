import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir,unlink,open} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Client} from 'pg';
import {PrismaClient} from '../generated/prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';
type Item={id:string;slug:string};
type State={schema:string;pid:number;fingerprint:string;peaks:Record<string,Item>;routes:Record<string,Item>;base:string;live:boolean};
const live=process.argv.includes('live'),cleanup=process.argv.includes('cleanup'),marker=`.auth-test/weather-${live?'live':'test'}.json`,mainUrl=process.env.DATABASE_URL!;
assert.ok(['localhost','127.0.0.1'].includes(new URL(mainUrl).hostname),'local database only');
const sql=new Client({connectionString:mainUrl});await sql.connect();let db:PrismaClient|undefined,checks=0;
let state:State={schema:'taula_weather_test_'+randomUUID().replaceAll('-',''),pid:0,fingerprint:'',peaks:{},routes:{},base:`http://localhost:${live?3006:3005}`,live};
function check(value:unknown,label:string){assert.ok(value,label);checks++;console.log('PASS '+label);}
async function fingerprint(){const tables=(await sql.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows,rows=[];for(const t of tables){assert.match(t.tablename,/^[A-Za-z_]+$/);rows.push([t.tablename,(await sql.query(`SELECT * FROM public."${t.tablename}" ORDER BY 1`)).rows]);}return createHash('sha256').update(JSON.stringify(rows)).digest('hex');}
async function req(path:string){return fetch(state.base+path);}
async function api(item:Item,status=200){const r=await req(`/api/peaks/${item.id}/weather`),data=await r.json();check(r.status===status,`weather HTTP ${status} ${data.code??'ok'}`);check(r.headers.get('cache-control')?.includes('no-store'),'private weather response is not shared-cached');return data;}
async function save(){await writeFile(marker,JSON.stringify(state));}
async function start(){const url=new URL(mainUrl);if(!state.live)url.searchParams.set('schema',state.schema);const log=await open(`.auth-test/weather-${live?'live':'test'}-server.log`,'a');const child=spawn(process.execPath,[...(!live?['--import',pathToFileURL(resolve('scripts/weather-fetch-mock.mjs')).href]:[]),'node_modules/next/dist/bin/next','start','--port',live?'3006':'3005','--hostname','127.0.0.1'],{env:{...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:state.base},windowsHide:true,detached:true,stdio:['ignore',log.fd,log.fd]});state.pid=child.pid!;child.unref();await log.close();await save();for(let i=0;i<120;i++){try{if((await req('/api/catalog/routes')).ok)return;}catch{}await new Promise(r=>setTimeout(r,200));}throw new Error('Weather server failed to start');}
async function calls(){try{return (await readFile('.auth-test/weather-provider-calls.jsonl','utf8')).trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));}catch{return [];}}
try{
 if(cleanup){state=JSON.parse(await readFile(marker,'utf8'));assert.equal(state.live,live);let alive=true;try{process.kill(state.pid,0);}catch{alive=false;}if(alive){const data=await(await req('/peaks/'+state.peaks.normal.slug)).text();check(data.includes(state.peaks.normal.id),'owned server database identity verified before stopping');process.kill(state.pid);}state.pid=0;if(!live){assert.match(state.schema,/^taula_weather_test_[a-f0-9]{32}$/);await sql.query(`DROP SCHEMA "${state.schema}" CASCADE`);}check(await fingerprint()===state.fingerprint,'main database unchanged after weather tests and cleanup');await unlink(marker);}
 else{
  try{await readFile(marker);throw new Error('Clean up previous weather environment first');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  let occupied=false;try{await req('/');occupied=true;}catch{}assert.equal(occupied,false,'test port must be free');await mkdir('.auth-test',{recursive:true});state.fingerprint=await fingerprint();
  if(live){const peaks=(await sql.query('SELECT id,slug,latitude,longitude,"elevationM" FROM public."Peak" WHERE status=\'PUBLISHED\' AND latitude IS NOT NULL AND longitude IS NOT NULL ORDER BY slug')).rows;const peak=peaks.find(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude));assert.ok(peak,'existing published peak with coordinates required');state.peaks.normal={id:peak.id,slug:peak.slug};await start();const data=await api(peak);check(data.source.latitude===peak.latitude&&data.source.longitude===peak.longitude&&data.source.elevation===peak.elevationM,'real provider uses unchanged DB coordinates and height');check(data.hourly.length===24&&data.daily.length===5&&data.current?.temperature!==null,'real API returns current, hourly and daily forecast');await writeFile('.auth-test/weather-live-response.json',JSON.stringify(data));console.log('LIVE PAGE '+state.base+'/peaks/'+peak.slug);}
  else{
   await writeFile('.auth-test/weather-provider-calls.jsonl','');assert.match(state.schema,/^taula_weather_test_[a-f0-9]{32}$/);await sql.query(`CREATE SCHEMA "${state.schema}"`);await sql.query(`SET search_path TO "${state.schema}"`);for(const folder of (await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort())await sql.query(await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8'));await sql.query('SET search_path TO public');
   const url=new URL(mainUrl);url.searchParams.set('schema',state.schema);db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),options:`-c search_path=${state.schema}`},{schema:state.schema})});
   const common={nameKk:'SYNTHETIC WEATHER KK',nameRu:'SYNTHETIC WEATHER RU',nameEn:'SYNTHETIC WEATHER EN',descriptionKk:'ISOLATED TEST',descriptionRu:'ISOLATED TEST',descriptionEn:'ISOLATED TEST',districtKk:'TEST',districtRu:'TEST',districtEn:'TEST',photos:[{url:'/images/furmanov.jpg',origin:'OWN',source:'',attribution:'',license:'',licenseUrl:''}]};
   for(const[name,latitude]of Object.entries({normal:44,partial:45,limited:46,timeout:47,service:48,invalid:49,offline:50,missing:null,unknown:43,rate:42,changed:41,draft:44,archived:44}))state.peaks[name]=await db.peak.create({data:{...common,slug:'synthetic-weather-'+name,status:name==='draft'?'DRAFT':name==='archived'?'ARCHIVED':'PUBLISHED',latitude,longitude:77.1,elevationM:name==='unknown'?null:3200},select:{id:true,slug:true}});
   for(const[name,peakId]of Object.entries({normal:state.peaks.normal.id,missing:state.peaks.missing.id,closed:state.peaks.draft.id,none:null}))state.routes[name]=await db.route.create({data:{...common,slug:'synthetic-weather-route-'+name,status:'PUBLISHED',peakId},select:{id:true,slug:true}});
   await start();const parallel=await Promise.all(Array.from({length:8},()=>api(state.peaks.normal)));check((await calls()).length===1&&parallel.every(d=>d.current.temperature===-12),'HTTP requests coalesce without page-level forecast cache');
   let records=await calls();const query=new URL(records[0].url).searchParams;check(query.get('latitude')==='44'&&query.get('longitude')==='77.1'&&query.get('elevation')==='3200'&&!query.has('models'),'server chooses coordinates/height; provider Best Match default');
   await api(state.peaks.normal);check((await calls()).length===1,'HTTP retries use cached forecast');
   await api(state.peaks.draft,404);await api(state.peaks.archived,404);await api(state.peaks.missing,422);check((await calls()).length===1,'closed and coordinate-free peaks never call provider, including cache-warmed locations');
   check((await req(`/api/peaks/${state.peaks.normal.id}/weather?latitude=1&url=https://example.invalid`)).status===400,'arbitrary coordinates, URLs and cache-bypass query rejected');
   const unknown=await api(state.peaks.unknown);records=await calls();check(unknown.source.elevation===null&&!new URL(records.at(-1).url).searchParams.has('elevation'),'unknown height uses provider default without claiming peak height');
   const partial=await api(state.peaks.partial);check(partial.partial&&partial.current.apparent===null&&partial.daily[0].precipitation===null&&partial.current.precipitation===0,'partial response preserves missing values and actual zero');
   await api(state.peaks.changed);const before=(await calls()).length;await db.peak.update({where:{id:state.peaks.changed.id},data:{latitude:40,elevationM:3100}});await api(state.peaks.changed);check((await calls()).length===before+1,'edited DB coordinates and height invalidate location cache');
   await db.peak.update({where:{id:state.peaks.changed.id},data:{status:'DRAFT'}});await api(state.peaks.changed,404);check((await calls()).length===before+1,'unpublication checked before cached forecast');
   for(const name of ['limited','service','invalid','offline','timeout']){const result=await api(state.peaks[name],503),count=(await calls()).length;await api(state.peaks[name],503);check((await calls()).length===count&&result.code===({limited:'providerLimited',service:'service',invalid:'invalidResponse',offline:'network',timeout:'timeout'} as Record<string,string>)[name],name+' handled and retry observes server cooldown');}
   for(let i=0;i<30;i++){const r=await req(`/api/peaks/${state.peaks.rate.id}/weather`);assert.equal(r.status,200);}check((await req(`/api/peaks/${state.peaks.rate.id}/weather`)).status===429,'per-peak inbound rate limit enforced even for cache hits');
   check(await fingerprint()===state.fingerprint,'main database unchanged by isolated checks');await save();console.log('Controlled server retained for browser checks on '+state.base);
  }
  console.log(`Weather integration: ${checks} checks passed`);
 }
}finally{await db?.$disconnect();await sql.end();}
