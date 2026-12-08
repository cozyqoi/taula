import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const source=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(source?pathToFileURL(source).href:"playwright");
const fixture=JSON.parse(await readFile(".auth-test/guide-profile-test.json","utf8"));
assert.match(fixture.schema,/^taula_guides_test_[a-f0-9]{32}$/);
const base="http://localhost:3001",guide=fixture.users.guide,admin=fixture.users.admin;
async function api(url,method="GET",body,who=admin){const r=await fetch(base+url,{method,headers:{Origin:base,Cookie:who.cookie,...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body)});assert.equal(r.status,200,`${method} ${url}`);return r.json();}
const profile=await api(`/api/guide-profiles/${guide.id}`);
assert.equal(profile.status,"PUBLISHED","run this script on the published, isolated guide fixture");
const labels={ru:{remove:"Удалить профиль гида",tourist:"туристом",kept:"сохранятся",blocked:"Сначала отмените эти походы"},kk:{remove:"Гид профилін жою",tourist:"турист болады",kept:"сақталады",blocked:"Алдымен"},en:{remove:"Delete guide profile",tourist:"tourist",kept:"kept",blocked:"Cancel these hikes"}};
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL??"chrome"});
const results=[],errors=[];
try{
 const context=await browser.newContext();await context.addCookies(admin.cookie.split("; ").map(v=>{const i=v.indexOf("=");return {name:v.slice(0,i),value:v.slice(i+1),url:base};}));
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+`/admin/guides/${guide.id}`);await page.waitForSelector(".guide-profile-actions");
 for(const width of [375,1440])for(const locale of ["kk","ru","en"]){
  await page.setViewportSize({width,height:1000});await page.getByRole("button",{name:{kk:"Қазақша",ru:"Русский",en:"English"}[locale],exact:true}).click();
  const button=page.getByRole("button",{name:labels[locale].remove,exact:true});
  const measure=await page.evaluate(()=>{const bar=document.querySelector(".guide-profile-actions"),button=bar.querySelector(".danger-button"),css=getComputedStyle(bar),b=getComputedStyle(button);return {gap:css.gap,wrap:css.flexWrap,overflow:document.documentElement.scrollWidth>innerWidth,border:b.borderColor,color:b.color,positions:[...bar.children].map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}))};});
  assert.equal(measure.gap,"16px");assert.equal(measure.wrap,"wrap");assert.equal(measure.overflow,false);assert.equal(measure.border,"rgb(155, 37, 37)");assert.equal(measure.color,"rgb(155, 37, 37)");
  if(width===375)assert.ok(new Set(measure.positions.map(p=>p.y)).size>1,"buttons wrap on mobile");
  let confirmation="";page.once("dialog",async d=>{confirmation=d.message();await d.dismiss();});await button.click();
  assert.ok(confirmation.includes(profile.publicName)&&confirmation.includes(labels[locale].tourist)&&confirmation.includes(labels[locale].kept),"confirmation identifies guide and explains consequences");
  await page.screenshot({path:`.auth-test/guide-removal-${locale}-${width}.png`,fullPage:true});results.push({width,locale,...measure});
 }
 assert.equal((await api(`/api/guide-profiles/${guide.id}`)).status,"PUBLISHED","dismissing confirmation changes nothing");
 await page.getByRole("button",{name:"Русский",exact:true}).click();
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:labels.ru.remove,exact:true}).click();await page.getByRole("alert").filter({hasText:labels.ru.blocked}).waitFor();
 assert.equal((await api(`/api/guide-profiles/${guide.id}`)).status,"PUBLISHED","blocking error retains profile");console.log("PASS confirmation, cancellation, red outline, 16px gap, mobile wrapping and active-booking error in the real editor");
 // Cancel only the isolated guide's future fixture hikes, using the real Admin API.
 for(const hike of await api("/api/hikes")){if(hike.guideId===guide.id&&hike.status==="PUBLISHED"&&new Date(hike.startsAt)>new Date())await api(`/api/hikes/${hike.id}`,"PUT",{...hike,status:"CANCELLED"});}
 const before=await api("/api/profile","GET",undefined,guide);
 await page.getByRole("button",{name:labels.ru.remove,exact:true}).waitFor({state:"visible"});
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:labels.ru.remove,exact:true}).click();await page.waitForURL("**/admin/guides?notice=profileRemoved");
 await page.getByRole("status").filter({hasText:"Профиль гида архивирован"}).waitFor();assert.equal(await page.locator(`a[href="/admin/guides/${guide.id}"]`).count(),0);
 const after=await api("/api/profile","GET",undefined,guide);assert.equal(after.id,before.id);assert.equal(after.email,before.email);assert.equal(after.role,"Tourist");
 const denied=await fetch(base+"/api/hikes",{headers:{Cookie:guide.cookie}});assert.equal(denied.status,403);
 assert.equal((await api(`/api/guide-profiles/${guide.id}`)).status,"ARCHIVED");
 const guestProfile=await fetch(base+`/guides/${guide.id}`);const html=await guestProfile.text();assert.ok(guestProfile.status===404||html.includes("NEXT_HTTP_ERROR_FALLBACK;404"));
 const publicGuides=await(await fetch(base+"/api/guides")).json();assert.ok(!publicGuides.some(p=>p.userId===guide.id));
 await page.screenshot({path:".auth-test/guide-removal-success.png",fullPage:true});
 assert.deepEqual(errors,[]);await writeFile(".auth-test/guide-removal-browser-results.json",JSON.stringify({layouts:results,errors,confirmation:true,blocked:true,removed:true,sessionRevoked:true},null,2));
 console.log("PASS confirmed UI removal, archived profile hidden, old guide session revoked and account preserved; all 6 language/viewport layouts passed");await context.close();
}finally{await browser.close();}
