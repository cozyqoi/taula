import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const source=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(source?pathToFileURL(source).href:"playwright");
const fixture=JSON.parse(await readFile(".auth-test/route-map-test.json","utf8"));
assert.match(fixture.schema,/^taula_map_test_[a-f0-9]{32}$/);
const base="http://localhost:3003",browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL??"chrome"});
const errors=[],results=[];
// All automated tile requests are mocked. Never bulk-test or pan/zoom OSM's live service.
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jk1sAAAAASUVORK5CYII=","base64");
let failTiles=false,failGeometry=false;
const context=await browser.newContext({viewport:{width:1440,height:1000}});
async function setup(c){await c.route("https://tile.openstreetmap.org/**",r=>failTiles?r.abort():r.fulfill({status:200,contentType:"image/png",body:png}));}
await setup(context);const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error"&&/hydration|window is not defined|Map container is already initialized/i.test(m.text()))errors.push(m.text());});
await page.route("**/api/routes/*/geometry",async r=>{if(failGeometry)await r.fulfill({status:422,contentType:"application/json",body:JSON.stringify({code:"invalidGpx"})});else await r.continue();});
async function visit(name){await page.goto(base+"/routes/"+fixture.routes[name].slug);await page.waitForSelector(".taula-route-map");await page.waitForFunction(()=>!document.querySelector('.taula-route-map [aria-busy="true"]'));}
async function checkLayout(label,width){const measure=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,height:document.querySelector(".taula-map-frame")?.getBoundingClientRect().height,markerPositions:[...document.querySelectorAll(".taula-map-canvas .leaflet-marker-icon")].map(e=>{const r=e.getBoundingClientRect(),m=document.querySelector(".taula-map-canvas").getBoundingClientRect();return r.x>=m.x&&r.right<=m.right&&r.y>=m.y&&r.bottom<=m.bottom;})}));assert.ok(measure.scroll<=width);if(measure.height)assert.equal(measure.height,width===375?360:420);assert.ok(measure.markerPositions.every(Boolean));results.push({label,...measure});}
try{
 for(const [name,paths,markers] of [["normal",1,2],["rte",1,2],["segments",2,2],["loop",1,1],["waypoints",0,0],["coordinates",0,2],["large",1,2]]){
  await visit(name);await page.waitForSelector(".leaflet-tile-loaded");assert.equal(await page.locator(".leaflet-overlay-pane svg path").count(),paths,name+" line count");assert.equal(await page.locator(".leaflet-marker-icon").count(),markers,name+" marker count");await checkLayout(name,1440);
  if(name==="segments"){const d=await page.locator(".leaflet-overlay-pane svg path").evaluateAll(p=>p.map(e=>e.getAttribute("d")));assert.ok(d.every(p=>(p.match(/M/g)??[]).length===1),"one independent path per segment, no bridging line");}
  if(name==="waypoints")assert.ok((await page.locator(".taula-route-map").innerText()).includes("непрерывного трека"));
  if(name==="large")await page.getByText("Для быстрого отображения геометрия упрощена",{exact:false}).waitFor();
 }
 await visit("empty");assert.equal(await page.locator(".taula-map-frame").count(),0);assert.equal(await page.locator(".leaflet-container").count(),0);
 for(const name of ["corrupt","missing"]){await visit(name);await page.locator(".taula-route-map [role=alert]").waitFor();assert.equal(await page.locator(`a[href="/api/files/${fixture.routes[name].assetId}"]`).count(),1);}
 await visit("normal");
 for(const width of [375,1440])for(const locale of ["kk","ru","en"]){await page.setViewportSize({width,height:1000});await page.getByRole("button",{name:{kk:"Қазақша",ru:"Русский",en:"English"}[locale],exact:true}).click();await page.waitForSelector(".leaflet-tile-loaded");const button=page.getByRole("button",{name:{kk:"Бүкіл бағытты көрсету",ru:"Показать весь маршрут",en:"Show entire route"}[locale],exact:true});await button.click();await checkLayout(`${locale}-${width}`,width);await page.locator(".taula-route-map").screenshot({path:`.auth-test/route-map-${locale}-${width}.png`});assert.ok(await page.locator('.leaflet-control-attribution a[href="https://www.openstreetmap.org/copyright"]').isVisible());}
 const fitted=await page.locator(".leaflet-overlay-pane svg path").getAttribute("d");await page.locator(".leaflet-control-zoom-in").click();await page.waitForFunction(d=>document.querySelector(".leaflet-overlay-pane svg path")?.getAttribute("d")!==d,fitted);await page.getByRole("button",{name:"Show entire route",exact:true}).click();await page.waitForFunction(d=>document.querySelector(".leaflet-overlay-pane svg path")?.getAttribute("d")===d,fitted);
 await page.locator(".taula-map-frame").scrollIntoViewIfNeeded();const before=await page.locator(".leaflet-overlay-pane svg path").getAttribute("d"),position=await page.locator(".taula-map-frame").boundingBox();await page.mouse.move(position.x+position.width/2,position.y+position.height/2);await page.mouse.wheel(0,200);await page.waitForTimeout(100);assert.equal(await page.locator(".leaflet-overlay-pane svg path").getAttribute("d"),before,"mouse wheel does not zoom map");
 failTiles=true;await visit("normal");await page.getByText("Map tiles are unavailable",{exact:false}).waitFor();assert.equal(await page.locator(".leaflet-overlay-pane svg path").count(),1,"geometry survives tile failure");
 failTiles=false;await page.getByRole("button",{name:"Retry loading",exact:true}).click();await page.waitForSelector(".leaflet-tile-loaded");await page.waitForFunction(()=>!document.querySelector(".taula-route-map [role=alert]"));
 failGeometry=true;await visit("normal");await page.getByText("Could not load GPX",{exact:false}).waitFor();assert.equal(await page.locator(`a[href="/api/files/${fixture.routes.normal.assetId}"]`).count(),1);assert.ok(await page.locator('a[href^="/hikes/"]').count()>0,"hike links unaffected by geometry failure");
 failGeometry=false;await page.getByRole("button",{name:"Retry loading",exact:true}).click();await page.waitForSelector(".leaflet-overlay-pane svg path");
 const admin=await browser.newContext({viewport:{width:375,height:1000}});await setup(admin);await admin.addCookies(fixture.users.admin.cookie.split("; ").map(s=>{const i=s.indexOf("=");return {name:s.slice(0,i),value:s.slice(i+1),url:base};}));const p=await admin.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(base+`/admin/catalog/routes/${fixture.routes.draft.id}`);await p.getByRole("button",{name:"Предпросмотр",exact:true}).click();await p.waitForSelector(".leaflet-overlay-pane svg path");assert.equal(await p.locator(".leaflet-overlay-pane svg path").count(),1,"Admin can preview protected draft geometry");await admin.close();
 assert.deepEqual(errors,[]);await writeFile(".auth-test/route-map-browser-results.json",JSON.stringify({results,errors,tilesMocked:true,networkFailure:true,geometryFailure:true,adminPreview:true},null,2));console.log(`Browser map checks passed: ${results.length} layouts/cases, 3 languages, segment gaps, retries, protected Admin preview; no SSR/hydration errors. Automated tiles were mocked.`);
}finally{await context.close();await browser.close();}
