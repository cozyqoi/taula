import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const source=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(source?pathToFileURL(source).href:"playwright");
const fixture=JSON.parse(await readFile(".auth-test/rentals-test.json","utf8"));
assert.match(fixture.schema,/^taula_rentals_test_[a-f0-9]{32}$/);
const base="http://localhost:3002",browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL??"chrome"});
const results=[],errors=[];
let lastNavigation=0;
async function goto(page,url){const pause=3000-(Date.now()-lastNavigation);if(pause>0)await page.waitForTimeout(pause);lastNavigation=Date.now();await page.goto(url);}
function cookies(who){return fixture.users[who].cookie.split("; ").map(v=>{const i=v.indexOf("=");return {name:v.slice(0,i),value:v.slice(i+1),url:base};});}
async function layout(page,label,width){const locale=label.match(/-(kk|ru|en)-\d+$/)?.[1];if(locale)await page.waitForFunction(l=>document.documentElement.lang===l,locale);await page.waitForTimeout(100);const measure=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,menuCenter:(()=>{const r=document.querySelector('header nav').getBoundingClientRect();return r.x+r.width/2;})(),overflow:[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left< -1).map(e=>e.tagName+"."+e.className).slice(0,5)}));assert.ok(measure.scroll<=width+1,`${label} overflow: ${JSON.stringify(measure)}`);if(width===1440)assert.ok(Math.abs(measure.menuCenter-width/2)<2,`${label}: menu centering`);results.push({label,...measure});}
try{
 const guest=await browser.newContext();let page=await guest.newPage();page.on("pageerror",e=>errors.push(e.message));
 await goto(page,base+"/equipment");await page.waitForSelector("main h1");const equipmentId=fixture.equipmentId;
 for(const width of [375,1440])for(const locale of ["kk","ru","en"]){
  await page.setViewportSize({width,height:1000});await page.evaluate(l=>{localStorage.setItem("taula-language",l);},locale);
  for(const [name,url] of [["home","/"],["catalogue","/equipment"],["detail",`/equipment/${equipmentId}`],["empty","/equipment?q=definitely-no-equipment-match"]]){await goto(page,base+url);await page.waitForSelector("main h1");await layout(page,`${name}-${locale}-${width}`,width);}
 }
 // Add by the actual UI, retain through navigation/reload, and test safe sign-in return.
 await goto(page,base+`/equipment/${equipmentId}`);await page.getByRole("button",{name:"Add to cart",exact:true}).click();
 await goto(page,base+"/equipment/cart");assert.equal(await page.locator('input[type="number"]').first().inputValue(),"1");await page.waitForTimeout(2200);await page.reload();assert.equal(await page.locator('input[type="number"]').first().inputValue(),"1");
 await page.getByRole("link",{name:"Sign in to check out",exact:true}).click();await page.waitForURL("**/login?returnTo=%2Fequipment%2Fcart");
 await page.locator('main a[href="/register?returnTo=%2Fequipment%2Fcart"]').click();await page.waitForURL("**/register?returnTo=%2Fequipment%2Fcart");
 console.log("Guest catalogue, cart retention and safe auth return passed");
 await guest.close();
 for(const who of ["admin","tourist"]){const context=await browser.newContext();await context.addCookies(cookies(who));page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
  for(const width of [375,1440])for(const locale of ["kk","ru","en"]){
   await page.setViewportSize({width,height:1000});await goto(page,base+"/equipment");await page.evaluate(l=>localStorage.setItem("taula-language",l),locale);
   const paths=who==="admin"?["/admin","/admin/equipment","/admin/equipment/new",`/admin/equipment/${equipmentId}`,"/admin/rental-settings","/admin/rentals"]:["/account","/account/rentals","/equipment/cart"];
   for(const url of paths){await goto(page,base+url);await page.waitForSelector("main h1");await layout(page,`${who}-${url}-${locale}-${width}`,width);}
  }
  if(who==="tourist"){
   await goto(page,base+`/equipment/${equipmentId}`);await page.getByRole("button",{name:"Add to cart",exact:true}).click();await goto(page,base+"/equipment/cart");
   const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Almaty",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const date=new Date(Date.parse(today+"T00:00:00Z")+40*86400000).toISOString().slice(0,10);
   const dates=page.locator('input[type="date"]');await dates.nth(0).fill(date);await dates.nth(1).fill(date);
   await page.getByRole("button",{name:"Calculate on server",exact:true}).click();await page.getByText("Available for dates:",{exact:false}).waitFor();
   await page.locator('input[name="recipientName"]').fill("BROWSER ISOLATED TEST");await page.locator('input[name="phone"]').fill("+12025550123");
   await page.setViewportSize({width:375,height:1000});await layout(page,"checkout-filled-375",375);await page.screenshot({path:".auth-test/rental-checkout-375.png",fullPage:true});
   await page.getByRole("button",{name:"Submit request",exact:true}).click();await page.waitForURL("**/account/rentals");assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem("taula-rental-cart-v1"))).items,[]);
   await page.getByText("BROWSER ISOLATED TEST",{exact:true}).first().waitFor();
  }
  for(const width of [375,1440]){await page.setViewportSize({width,height:1000});await goto(page,base+(who==="admin"?"/admin/rental-settings":"/account/rentals"));await page.waitForSelector("main h1");await page.screenshot({path:`.auth-test/rental-${who}-${width}.png`,fullPage:true});}
  console.log(`${who} responsive pages passed`);
  await context.close();
 }
 assert.deepEqual(errors,[]);await writeFile(".auth-test/rentals-browser-results.json",JSON.stringify({checks:results.length,errors,results},null,2));console.log(`Browser checks: ${results.length} layouts, 3 languages, cart retention, safe return and UI checkout passed; no page errors.`);
}finally{await browser.close();}
