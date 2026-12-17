import { test, expect } from '@playwright/test';

test('127.0.0.1 login navigation becomes the authorized localhost origin before authentication', async ({ page }) => {
  const requests=[];page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r);});
  await page.goto('http://127.0.0.1:5173/teacher/login');
  await expect(page).toHaveURL('http://localhost:5173/teacher/login');
  await expect(page.getByRole('heading',{name:'Teacher sign in'})).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(requests).toHaveLength(0);
  await page.getByRole('button',{name:'How to get teacher access'}).click();
  await expect(page.getByText('Contact your college administrator with your full name, institutional email and preferred Teacher ID. They must approve and create your account.')).toBeVisible();
  expect(requests).toHaveLength(0);
  await expect(page.getByRole('button',{name:'How to get teacher access'})).toHaveAttribute('aria-expanded','true');
});

test('blocked login explains the connection problem instead of implying missing teacher permissions', async ({ page }) => {
  await page.route('**/api/auth/teacher/login',r=>r.fulfill({status:403,body:'Invalid CORS request'}));
  await page.goto('/teacher/login');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByLabel('Teacher ID',{exact:true}).fill('test-teacher');await page.getByLabel('Password',{exact:true}).fill('test-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Sign-in was blocked by the server');
  await expect(page.getByRole('alert')).not.toContainText('You do not have access to this resource.');
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
});
