// Read-only smoke test of the normal local frontend -> Vite proxy -> backend path.
import { chromium, expect } from '@playwright/test';
const origin='http://localhost:5173';
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
try {
 const page=await browser.newPage();const responses=[],errors=[],failed=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>failed.push(new URL(r.url()).pathname));
 page.on('response',r=>{if(r.url().includes('/api/'))responses.push({url:r.url(),status:r.status(),method:r.request().method()});});
 for(const [width,height] of [[1440,900],[768,1024],[390,844]]) {
  await page.setViewportSize({width,height});
  const read=page.waitForResponse(r=>r.url().startsWith(origin+'/api/batches?'));
  await page.goto(origin+'/student');expect((await read).status()).toBe(200);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const list=page.waitForResponse(r=>r.url().startsWith(origin+'/api/batches?'));
  await page.getByRole('link',{name:'Browse all batches'}).click();expect((await list).status()).toBe(200);
 }
 expect(responses.every(r=>r.url.startsWith(origin+'/api/') && r.method==='GET' && r.status===200)).toBe(true);
 expect(errors).toEqual([]);expect(failed).toEqual([]);
 const health=await page.request.get('http://localhost:8081/actuator/health');expect(health.status()).toBe(200);expect(await health.json()).toEqual({status:'UP'});
 const denied=await page.request.get(origin+'/api/teacher/batches');expect(denied.status()).toBe(401);
 await page.goto(origin+'/teacher/dashboard');await expect(page).toHaveURL(/\/teacher\/login$/);
 console.log('PASS: normal same-origin /api browser requests, public navigation and no network/console errors at all three sizes.');
 console.log('PASS: backend 8081 health UP, proxied protected request 401, anonymous teacher route redirects to login.');
} finally {await browser.close();}
