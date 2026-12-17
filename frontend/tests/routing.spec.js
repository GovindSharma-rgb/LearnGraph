import { test, expect } from '@playwright/test';
const api = 'http://localhost:5173/api';
async function mockLogin(page, { status = 200, role = 'TEACHER', expiresIn = 900 } = {}) {
  // Dashboard and management screens load the signed-in teacher's paginated batches.
  await page.route(`${api}/teacher/batches?*`, (route) => route.fulfill({
    json: { items: [], page: 0, size: 20, totalPages: 0, totalElements: 0 },
  }));
  await page.route(`${api}/auth/teacher/login`, (route) => route.fulfill({ status, json: status === 200 ? { accessToken: 'test-token', tokenType: 'Bearer', expiresIn } : { code: 'INVALID_CREDENTIALS' } }));
  await page.route(`${api}/auth/teacher/me`, (route) => {
    expect(route.request().headers().authorization).toBe('Bearer test-token');
    return route.fulfill({ json: { teacherId: '42', role } });
  });
}
async function signIn(page) {
  await page.getByLabel('Teacher ID', { exact: true }).fill('teacher-01');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
for (const [path, heading] of [['/student', 'Student portal'], ['/student/curriculum', 'Academic curriculum'], ['/student/subjects', 'Student subjects'], ['/student/classes', 'Student classes'], ['/student/topic/42', 'Topic details']]) {
  test(`public route ${path} loads directly without authentication`, async ({ page }) => {
    const requests = [];
    await page.route(`${api}/**`, (route) => route.fulfill({ json: route.request().url().endsWith('/topics/42') ? { topic: { id: '42', classId: '1', topicName: 'Test topic', description: '', notesUrl: null, lectureUrl: null }, prerequisites: [] } : { items: [], page: 0, size: 20, totalPages: 0, totalElements: 0 } }));
    page.on('request', (request) => { if (request.url().startsWith(api)) requests.push(request); });
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    for (const request of requests) {
      expect(request.method()).toBe('GET');
      expect(request.headers().authorization).toBeUndefined();
      expect(request.url()).not.toContain('/auth/');
    }
    await page.reload();
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  });
}
for (const path of ['/teacher/dashboard', '/teacher/setup', '/teacher/subjects', '/teacher/classes', '/teacher/topics']) {
  test(`anonymous teacher route ${path} redirects to login`, async ({ page }) => {
    await page.goto(path); await expect(page).toHaveURL(/\/teacher\/login$/);
    await expect(page.getByRole('heading', { name: 'Teacher sign in' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });
}
test('verified login returns to requested route and sign-out protects history', async ({ page }) => {
  await mockLogin(page); await page.goto('/teacher/subjects?semesterId=12'); await signIn(page);
  await expect(page).toHaveURL(/\/teacher\/subjects\?semesterId=12$/);
  await expect(page.getByRole('heading', { name: 'Subject management' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Teacher navigation' }).getByRole('link', { name: 'Classes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Class management' })).toBeVisible();
  expect(await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }))).toEqual({ local: [], session: [] });
  await page.getByRole('button', { name: 'Sign out' }).click(); await expect(page).toHaveURL(/\/teacher\/login$/);
  await page.goBack(); await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
});
test('failed login displays safe error without entering protected route', async ({ page }) => {
  await mockLogin(page, { status: 401 }); await page.goto('/teacher/login'); await signIn(page);
  await expect(page.getByRole('alert')).toContainText('teacher ID or password');
  await expect(page).toHaveURL(/\/teacher\/login$/); await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
});
test('network error is recoverable and students remain public', async ({ page }) => {
  await page.route(`${api}/auth/teacher/login`, (route) => route.abort());
  await page.goto('/teacher/login'); await signIn(page);
  await expect(page.getByRole('alert')).toContainText('Unable to connect');
  await page.getByRole('link', { name: 'Student portal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible();
});
test('server identity must confirm teacher role', async ({ page }) => {
  await mockLogin(page, { role: 'STUDENT' }); await page.goto('/teacher/dashboard'); await signIn(page);
  await expect(page.getByRole('alert')).toBeVisible(); await expect(page).toHaveURL(/\/teacher\/login$/);
});
test('full reload ends the memory-only session', async ({ page }) => {
  await mockLogin(page); await page.goto('/teacher/login'); await signIn(page);
  await expect(page).toHaveURL(/\/teacher\/dashboard$/); await page.reload(); await expect(page).toHaveURL(/\/teacher\/login$/);
});
test('session expiry locks teacher routes', async ({ page }) => {
  await page.clock.install(); await mockLogin(page, { expiresIn: 60 });
  await page.goto('/teacher/login'); await signIn(page); await expect(page).toHaveURL(/\/teacher\/dashboard$/);
  await page.clock.fastForward(61000); await expect(page).toHaveURL(/\/teacher\/login$/);
});
test('verification displays a loading state and prevents repeated submissions', async ({ page }) => {
  let release; const waiting = new Promise((resolve) => { release = resolve; });
  await mockLogin(page);
  await page.route(`${api}/auth/teacher/me`, async (route) => { await waiting; await route.fulfill({ json: { teacherId: '42', role: 'TEACHER' } }); });
  await page.goto('/teacher/login'); await signIn(page);
  await expect(page.getByRole('status')).toContainText('Signing in');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeDisabled();
  release(); await expect(page).toHaveURL(/\/teacher\/dashboard$/);
});
test('unknown routes and malformed topic IDs show not-found', async ({ page }) => {
  for (const path of ['/missing', '/student/missing', '/student/topic/invalid']) {
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  }
});
test('failed route module shows recoverable error page', async ({ page }) => {
  await page.route('**/src/features/student/StudentPages.jsx*', (route) => route.abort()); await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Unable to load this page' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
test('central API client attaches tokens only to teacher calls and handles 401', async ({ page }) => {
  await mockLogin(page); await page.goto('/teacher/login'); await signIn(page); await expect(page).toHaveURL(/\/teacher\/dashboard$/);
  await page.route(`${api}/batches`, (route) => { expect(route.request().headers().authorization).toBeUndefined(); return route.fulfill({ json: { items: [] } }); });
  await page.evaluate(async () => { const { publicApi } = await import('/src/services/api.js'); await publicApi.get('/batches'); });
  await page.route(`${api}/teacher/batches`, (route) => { expect(route.request().headers().authorization).toBe('Bearer test-token'); return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }); });
  await page.evaluate(async () => { const { teacherApi } = await import('/src/services/api.js'); await teacherApi.get('/teacher/batches').catch(() => {}); });
  await expect(page).toHaveURL(/\/teacher\/login$/);
});
test('403 retains the valid session', async ({ page }) => {
  await mockLogin(page); await page.goto('/teacher/login'); await signIn(page); await expect(page).toHaveURL(/\/teacher\/dashboard$/);
  await page.route(`${api}/teacher/batches`, (route) => route.fulfill({ status: 403, json: { code: 'FORBIDDEN' } }));
  await page.evaluate(async () => { const { teacherApi } = await import('/src/services/api.js'); await teacherApi.get('/teacher/batches').catch(() => {}); });
  await expect(page.getByRole('heading', { name: 'Teacher dashboard' })).toBeVisible();
});
test('return destinations stay inside teacher routes', async ({ page }) => {
  await page.goto('/');
  const destinations = await page.evaluate(async () => {
    const { safeTeacherDestination } = await import('/src/features/teacher/auth/ProtectedRoute.jsx');
    return ['https://evil.invalid', '//evil.invalid', '/teacher/../student', '/teacher/login', '/teacher/classes?subjectId=1'].map(safeTeacherDestination);
  });
  expect(destinations).toEqual(['/teacher/dashboard', '/teacher/dashboard', '/teacher/dashboard', '/teacher/dashboard', '/teacher/classes?subjectId=1']);
});
test('mobile scaffold does not overflow horizontally', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await page.goto('/student/curriculum');
  await expect(page.getByRole('heading', { name: 'Academic curriculum' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
