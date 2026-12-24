import fs from "node:fs/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
const base = process.env.BASE_URL || "http://127.0.0.1:3418";
const manifest = JSON.parse(await fs.readFile("content/studio-manifest.json","utf8"));
const witnesses = JSON.parse(await fs.readFile(process.env.STUDIO_WITNESSES || "tests/fixtures/studio-witnesses.json","utf8"));
const output=process.env.STUDIO_OUTPUT || "test-results/studio";
await fs.mkdir(output,{recursive:true});
const routeResults=[];
for(let i=0;i<manifest.items.length;i+=10){
  await Promise.all(manifest.items.slice(i,i+10).map(async row=>{
    try {
      const res=await fetch(new URL("/learn/"+row.id+"/",base),{signal:AbortSignal.timeout(15000)});
      const html=await res.text();
      routeResults.push({id:row.id,status:res.status,hasPlayer:html.includes('data-testid="mx-player"'),title:html.includes('Math Explained')});
    } catch(err){ routeResults.push({id:row.id,status:0,error:String(err)}); }
  }));
}
const failedRoutes=routeResults.filter(x=>x.status!==200||!x.hasPlayer);
console.log("Routes:",routeResults.length-failedRoutes.length,"/",routeResults.length, "failed",failedRoutes);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const results=[];
const browserErrors=[];
const catalog=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
catalog.on("pageerror",e=>browserErrors.push(String(e)));
await catalog.goto(new URL("/learn/",base).href);
await catalog.locator('select').first().selectOption('0');
assert.equal(await catalog.locator(".studio-cards").first().locator("li").count(),11);
await catalog.getByRole("searchbox").fill("not-a-real-topic-abc");
assert.equal(await catalog.locator(".studio-cards").first().locator("li").count(),0);
await catalog.getByRole("searchbox").fill("");
await catalog.screenshot({path:path.join(output,"catalog-mobile.png"),fullPage:false});
assert.equal(await catalog.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await catalog.close();
async function runSkill(skill,idx){
 const viewport=idx%2===0?{width:390,height:844}:{width:1280,height:900};
 const page=await browser.newPage({viewport,reducedMotion:"reduce"});
 const errors=[];const attempts=[];page.on("pageerror",e=>errors.push(String(e)));
 const data=JSON.parse(await fs.readFile("content/studio-lessons/"+skill+".json","utf8"));
 const checks=Object.values(witnesses[skill]);
 try{
  await page.goto(new URL("/learn/"+skill+"/",base).href);
  await page.clock.install();
  await page.locator(".mx-cover button").click();
  async function settle() {
   for(let i=0;i<50;i++){
    const status=await page.locator('[data-testid="mx-player"]').getAttribute('data-status');
    if(status==='checkpoint'||status==='done')return status;
    await page.clock.runFor(2000);
   }
   throw new Error("Did not reach checkpoint or end");
  }
  assert.equal(await settle(),"checkpoint");
  async function act(actions){
   for(const a of actions){
    if(a.type==="TOGGLE") await page.getByTestId("obj-"+a.objectId) .click({timeout:5000});
    else if(a.type==="SET_VAR"){
     const field=page.getByTestId("entry-"+a.interactionId);
     if(await field.count())await field.fill(String(a.value));
     else{
      const slider=page.getByTestId("slider-"+a.interactionId);
      await slider.focus();
      await slider.press("Home");
      const min=Number(await slider.getAttribute("min")),step=Number(await slider.getAttribute("step"))||1;
      for(let i=0;i<Math.round((Number(a.value)-min)/step);i++) await slider.press("ArrowRight");
     }
    } else throw new Error("Unhandled witness action: "+a.type);
   }
   await page.locator(".mx-check:visible").filter({hasText:/./}).first().click();
   await page.clock.runFor(400);
  }
  let i=0;
  for(const w of checks){
   if(i===0){
    await page.screenshot({path:path.join(output,skill+"-checkpoint.png"),fullPage:false});
    await act(w.wrong);
    assert.equal(await settle(),"checkpoint");
    attempts.push("wrong+retry");
   }
   await act(w.correct);
   const state=await settle();
   attempts.push(state);
   i++;
  }
  assert.equal(await page.locator("[data-testid=mx-player]").getAttribute("data-status"),"done");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  results.push({skill,viewport,attempts,errors,pass:errors.length===0});
 } catch(e) {
  await page.screenshot({path:path.join(output,skill+"-failure.png"),fullPage:true}).catch(()=>{});
  results.push({skill,viewport,attempts,errors,error:String(e),pass:false});
 } finally {await page.close();}
}
let skills=Object.keys(witnesses);
if(process.env.STUDIO_SAMPLE_LIMIT)skills=skills.slice(0,+process.env.STUDIO_SAMPLE_LIMIT);
for(let i=0;i<skills.length;i+=3)await Promise.all(skills.slice(i,i+3).map((s,j)=>runSkill(s,i+j)));
await browser.close();
await fs.writeFile(path.join(output,"report.json"),JSON.stringify({base,routeResults,results,browserErrors},null,2));
console.log(JSON.stringify(results,null,2));
if(failedRoutes.length||browserErrors.length||results.some(x=>!x.pass))process.exitCode=1;
