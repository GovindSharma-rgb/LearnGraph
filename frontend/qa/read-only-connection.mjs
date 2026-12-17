// Explicit read-only diagnostic against a running Vite app. Never submits login or mutations.
import { chromium, expect } from '@playwright/test';
const api=process.env.QA_READONLY_API_URL;
if(!api || !/^http:\/\/localhost:\d+\/api$/.test(api)) throw new Error('Set QA_READONLY_API_URL to the local read-only diagnostic backend.');
const browser=await chromium.launch({channel:'chrome'});
try {
 const page=await browser.newPage();
 const initial=page.waitForResponse(r=>r.url().startsWith('http://localhost:5173/api/batches?'));
 await page.goto('http://localhost:5173/student');
 expect((await initial).status()).toBe(200);
 console.log('Default frontend proxy: public batches HTTP 200.');
 await page.evaluate(async base=>{const {publicApi}=await import('/src/services/api.js');publicApi.defaults.baseURL=base;},api);
 const result=page.waitForResponse(r=>r.url().startsWith(api+'/batches?'));
 await page.getByRole('link',{name:'Browse all batches'}).click();
 const response=await result;
 expect(response.status()).toBe(200);
 expect(response.headers()['access-control-allow-origin']).toBe('http://localhost:5173');
 await expect(page.getByRole('alert')).toHaveCount(0);
 console.log('Real frontend hook -> diagnostic Supabase backend: GET batches 200; CORS allowed; public navigation succeeded.');
 for(const [width,height] of [[1440,900],[768,1024],[390,844]]) {
  await page.setViewportSize({width,height});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 const health=await page.request.get(api.replace('/api','/actuator/health'));expect(health.status()).toBe(200);expect(await health.json()).toEqual({status:'UP'});
 for(const headers of [{},{Authorization:'Bearer deliberately-invalid-test-token'}]) {
  const protectedResponse=await page.request.get(api+'/teacher/batches',{headers});expect(protectedResponse.status()).toBe(401);
 }
 console.log('Supabase-backed health UP; unauthenticated and invalid-token protected reads rejected with 401.');
} finally {await browser.close();}
