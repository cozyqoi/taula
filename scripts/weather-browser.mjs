import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const live=process.argv.includes('live'),state=JSON.parse(await readFile(`.auth-test/weather-${live?'live':'test'}.json`,'utf8'));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE||'C:/Users/Samat/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright/index.mjs').href);
const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[],results=[];
try{
 const context=await browser.newContext({timezoneId:'America/Los_Angeles'}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/hydrat|server.render|window is not defined/i.test(m.text()))errors.push(m.text());});
 // Keep unrelated anonymous auth polling out of the auth rate limit.
 await context.route('**/api/auth/get-session*',route=>route.fulfill({json:null}));
 await context.addInitScript(()=>localStorage.setItem('taula-language',window.name||'ru'));
 const section=()=>page.locator('.taula-weather:visible');
 async function visit(item,kind,locale,width){await page.setViewportSize({width,height:1000});await page.goto(state.base);await page.evaluate(l=>{window.name=l;localStorage.setItem('taula-language',l);},locale);await page.goto(`${state.base}/${kind}/${item.slug}`);await section().waitFor();await page.waitForFunction(()=>document.querySelector('.taula-weather[aria-busy="false"]'));}
 async function layout(label,width){const sizes=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth,hours:document.querySelector('.weather-hourly')?.scrollWidth}));assert.ok(sizes.page<=width+1,JSON.stringify(sizes));results.push({label,width,...sizes});}
 if(!process.argv.includes('loading-only'))for(const locale of ['kk','ru','en'])for(const width of [375,1440]){
  await visit(state.peaks.normal,'peaks',locale,width);assert.equal(await section().locator('.weather-hour').count(),24);assert.equal(await section().locator('.weather-day').count(),5);assert.equal(await section().locator('a[href="https://open-meteo.com/"]').count(),1);assert.equal(await section().locator('a[href="https://creativecommons.org/licenses/by/4.0/"]').count(),1);
  const text=await section().innerText();assert.ok(text.includes({ru:'Сейчас · модельный прогноз',kk:'Қазір · модельдік болжам',en:'Now · model forecast'}[locale]));if(!live)assert.ok(text.includes('-12')&&/0\s*(мм|mm)/.test(text));await layout('peak-'+locale,width);
  const scroll=section().locator('.weather-hourly');await scroll.focus();await page.keyboard.press('ArrowRight');await page.waitForTimeout(150);assert.ok(await scroll.evaluate(e=>e.scrollLeft)>0,'hour strip scrolls internally');
  if(locale==='ru')await section().screenshot({path:`.auth-test/weather-${live?'live':'controlled'}-${width}.png`});
  if(!live){await visit(state.routes.normal,'routes',locale,width);assert.ok((await section().locator('h2').innerText()).includes({ru:'Погода у вершины',kk:'шыңы маңындағы ауа райы',en:'Weather near peak'}[locale]));await layout('route-'+locale,width);}
 }
 if(!live){
  if(!process.argv.includes('loading-only')){for(const locale of ['kk','ru','en']){
   await visit(state.peaks.missing,'peaks',locale,375);assert.equal(await section().locator('.weather-hour').count(),0);assert.ok((await section().innerText()).includes({ru:'Для прогноза нужны координаты вершины',kk:'Болжам үшін шың координаттары қажет',en:'Peak coordinates are required for a forecast'}[locale]));await layout('missing-'+locale,375);
   await visit(state.peaks.partial,'peaks',locale,375);assert.ok((await section().innerText()).includes({ru:'Нет данных',kk:'Дерек жоқ',en:'No data'}[locale]));await layout('partial-'+locale,375);
   await visit(state.peaks.limited,'peaks',locale,375);await section().getByRole('alert').waitFor();const retry=section().getByRole('button',{name:{ru:'Повторить',kk:'Қайталау',en:'Retry'}[locale],exact:true});await retry.click();await section().getByRole('alert').waitFor();await layout('provider429-'+locale,375);
  }
  for(const name of ['timeout','service','invalid','offline']){await visit(state.peaks[name],'peaks','ru',375);await section().getByRole('alert').waitFor();await layout(name,375);}
  await visit(state.peaks.unknown,'peaks','en',375);assert.ok((await section().innerText()).includes("The provider's elevation"));
  for(const name of ['closed','none']){await page.goto(`${state.base}/routes/${state.routes[name].slug}`);await page.locator('main h1:visible').waitFor();assert.equal(await page.locator('.taula-weather:visible').count(),0);}
  }const pending=[];await context.route('**/api/peaks/*/weather',async route=>{pending.push(route);});await page.goto(`${state.base}/peaks/${state.peaks.normal.slug}`);await section().locator('[role="status"]').waitFor();assert.ok(await page.locator('main h1:visible').isVisible(),'main page does not wait for weather');const before=await section().boundingBox();while(pending.length)await pending.shift().continue();await context.unroute('**/api/peaks/*/weather');await page.waitForFunction(()=>document.querySelector('.taula-weather[aria-busy="false"]'));const after=await section().boundingBox();results.push({label:'loading-height',before:before.height,after:after.height});console.log('LOADING HEIGHT',before.height,after.height);assert.ok(Math.abs(before.height-after.height)<180,'weather reserves loading height');
 }
 assert.deepEqual(errors,[],'no SSR/hydration or page errors');await writeFile(`.auth-test/weather-${live?'live':'controlled'}-browser.json`,JSON.stringify({results,errors},null,2));console.log(`Weather browser: ${results.length} viewport/state checks passed; no hydration errors`);
}finally{await browser.close();}
