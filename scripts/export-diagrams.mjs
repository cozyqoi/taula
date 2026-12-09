import { pathToFileURL } from "node:url";
import path from "node:path";
const source=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(source?pathToFileURL(source).href:"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL??"chrome"});
try{const page=await browser.newPage({deviceScaleFactor:1});for(const name of (process.argv.includes("--use-case-only")?["use-case"]:["er","use-case"])){await page.goto(pathToFileURL(path.resolve(`docs/diagrams/${name}.svg`)).href);await page.locator("svg").screenshot({path:`docs/diagrams/${name}.png`,timeout:60000});console.log(`Exported ${name}.png`);}}finally{await browser.close();}
