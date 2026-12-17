// Private, real-browser verification. Intentionally no traces, screenshots or response dumps.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const require = createRequire(`${process.cwd()}/package.json`);
let browser;
let stage = 'browser setup';
try {
  const { chromium } = require('@playwright/test');
  const code = process.env.PROVISION_TEACHER_CODE;
  const password = process.env.PROVISION_TEACHER_PASSWORD;
  if (!code || !password) throw new Error();
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://localhost:5173/teacher/login');
  async function login(id, secret, status) {
    await page.getByLabel('Teacher ID', { exact: true }).fill(id);
    await page.getByLabel('Password', { exact: true }).fill(secret);
    const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/auth/teacher/login') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    const response = await responsePromise;
    if (response.status() !== status) throw new Error();
    if (status === 200) {
      await page.waitForURL('**/teacher/dashboard');
      const body = await response.json();
      if (!body.accessToken) throw new Error();
      const result = await context.request.get('http://localhost:5173/api/auth/teacher/me', { headers: { Authorization: `Bearer ${body.accessToken}` } });
      if (result.status() !== 200 || (await result.json()).role !== 'TEACHER') throw new Error();
    }
  }
  stage = 'valid login and protected access';
  await login(code, password, 200);
  stage = 'session refresh';
  await page.reload();
  await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  stage = 'logout';
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL('**/teacher/login');
  stage = 'incorrect password rejection';
  await login(code, randomUUID(), 401);
  stage = 'nonexistent Teacher ID rejection';
  await login(`missing-${randomUUID()}`, randomUUID(), 401);
  console.log('BROWSER PASSED: login, protected access, refresh, logout and both invalid-credential checks.');
} catch {
  console.error(`Browser verification did not pass at: ${stage}. The created account is retained; do not rerun creation.`);
  process.exitCode = 2;
} finally { await browser?.close(); }
