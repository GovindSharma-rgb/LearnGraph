// Explicit opt-in: local production preview and disposable backend with a provisioned test teacher.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';

const origin = 'http://localhost:5173';
const api = process.env.QA_API_URL || origin + '/api';
const password = process.env.PHASE12_TEST_PASSWORD;
if (!password) throw new Error('Provide PHASE12_TEST_PASSWORD for the disposable phase9-owner account.');

for (const [teacherWidth, teacherHeight] of [[1440, 900], [768, 1024], [390, 844]]) test(`teacher journey ${teacherWidth}x${teacherHeight}, public navigation and prerequisites`, async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  t.after(() => browser.close());
  const resources = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/plain');
    res.end(req.url === '/notes' ? 'QA notes document' : 'QA lecture resource');
  });
  await new Promise((resolve) => resources.listen(0, '127.0.0.1', resolve));
  t.after(() => resources.close());
  const resourceOrigin = 'http://127.0.0.1:' + resources.address().port;
  const teacher = await browser.newPage({ viewport: { width: teacherWidth, height: teacherHeight } });
  await teacher.goto(origin + '/teacher/dashboard');
  await expect(teacher).toHaveURL(/\/teacher\/login$/);
  await teacher.getByLabel('Teacher ID').fill('phase9-owner');
  await teacher.getByLabel('Password').fill(password);
  const login = teacher.waitForResponse(r => r.url() === api + '/auth/teacher/login');
  await teacher.getByRole('button', { name: 'Sign in' }).press('Enter');
  const token = (await (await login).json()).accessToken;
  assert.ok(token);
  await expect(teacher).toHaveURL(/\/teacher\/dashboard$/);
  await expect(teacher.getByRole('heading', { name: 'Teacher dashboard' })).toBeVisible();

  async function request(method, path, body, expected) {
    const response = await fetch(api + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    assert.equal(response.status, expected, method + ' ' + path);
    return response.status === 204 ? null : response.json();
  }
  const nav = teacher.getByRole('navigation', { name: 'Teacher navigation' });
  async function add(kind, path, values) {
    await teacher.getByRole('button', { name: 'Add ' + kind, exact: true }).click();
    for (const [label, value] of Object.entries(values)) await teacher.getByLabel(label, { exact: true }).fill(value);
    const created = teacher.waitForResponse(r => r.url() === api + path && r.request().method() === 'POST');
    await teacher.getByRole('button', { name: 'Save ' + kind }).click();
    const res = await created;
    assert.equal(res.status(), 201);
    await expect(teacher.getByText(kind + ' saved successfully.')).toBeVisible();
    return res.json();
  }
  const batchName = 'QA-' + randomUUID();
  await nav.getByRole('link', { name: 'Batches' }).click();
  await expect(teacher.getByRole('heading', { name: 'Batch management' })).toBeVisible();
  const batch = await add('batch', '/batches', { 'Batch name': batchName });
  t.after(() => request('DELETE', '/batches/' + batch.id, null, 204));
  await nav.getByRole('link', { name: 'Semesters' }).click();
  await expect(teacher.getByRole('heading', { name: 'Semester management' })).toBeVisible();
  await teacher.getByLabel('Select batch').selectOption(batch.id);
  const sem = await add('semester', '/batches/' + batch.id + '/semesters', { 'Semester number': '7' });
  await nav.getByRole('link', { name: 'Subjects' }).click();
  await expect(teacher.getByRole('heading', { name: 'Subject management' })).toBeVisible();
  await teacher.getByLabel('Select batch').selectOption(batch.id);
  await teacher.getByLabel('Select semester').selectOption(sem.id);
  const subject = await add('subject', '/subjects', { 'Subject name': 'QA mechanics', 'Subject code': 'QA7' });
  await nav.getByRole('link', { name: 'Classes' }).click();
  await expect(teacher.getByRole('heading', { name: 'Class management' })).toBeVisible();
  await teacher.getByLabel('Select batch').selectOption(batch.id);
  await teacher.getByLabel('Select semester').selectOption(sem.id);
  await teacher.getByLabel('Select subject').selectOption(subject.id);
  const row = await add('class', '/classes', { 'Class name': 'QA vectors' });
  // Exercise the actual teacher topic editor against the isolated backend.
  const body = (topicName) => ({ classId: Number(row.id), topicName, description: 'Read ' + topicName, notesUrl: resourceOrigin + '/notes', lectureUrl: resourceOrigin + '/lecture', prerequisiteTopicIds: [] });
  await teacher.getByRole('link', { name: 'Explore', exact: true }).click();
  async function addTopic(name, parent) {
    await teacher.getByLabel('Topic name', { exact: true }).fill(name);
    await teacher.getByLabel('Description', { exact: true }).fill('Read ' + name);
    await teacher.getByLabel('Notes link').fill(resourceOrigin + '/notes');
    await teacher.getByLabel('Lecture link').fill(resourceOrigin + '/lecture');
    if (parent) await teacher.getByLabel('Add prerequisite', { exact: true }).selectOption(parent);
    const created = teacher.waitForResponse(r => r.url() === api + '/topics' && r.request().method() === 'POST');
    await teacher.getByRole('button', { name: 'Add Topic', exact: true }).click();
    const response = await created;assert.equal(response.status(), 201);
    await expect(teacher.getByText('Topic and prerequisites saved.')).toBeVisible();
    return response.json();
  }
  const pre = await addTopic('QA foundations');
  const target = await addTopic('QA applications', pre.topic.id);
  const targetId = target.topic.id;
  const preId = pre.topic.id;

  await t.test('concurrent topic replacements preserve one complete scalar and edge set', async () => {
    const path = '/topics/' + targetId;
    const { classId, ...update } = body('QA applications');
    const replace = (description, prerequisiteTopicIds) =>
      request('PUT', path, { ...update, description, prerequisiteTopicIds }, 200);
    await Promise.all([replace('revision A', []), replace('revision B', [Number(preId)])]);
    const persisted = await request('GET', path, null, 200);
    assert.ok(['revision A', 'revision B'].includes(persisted.topic.description));
    assert.deepEqual(persisted.prerequisites.map(edge => edge.prerequisiteTopicId),
      persisted.topic.description === 'revision A' ? [] : [preId]);
    await replace('Read QA applications', [Number(preId)]);
  });

  // A signed-in teacher entering the public portal must also use anonymous GETs.
  const studentLink = teacher.getByRole('link', { name: 'Student portal', exact: true });
  const publicRead = teacher.waitForRequest(r => r.url().startsWith(api + '/batches?'));
  await studentLink.click();
  assert.equal((await publicRead).headers().authorization, undefined);

  for (const [width, height] of [[390,844], [768,1024], [1440,900]]) {
    await t.test('public workflow at ' + width + ' × ' + height, async () => {
      const context = await browser.newContext({ viewport: { width, height } });
      try {
        const page = await context.newPage();
        const calls = [];
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('request', r => { if (r.url().startsWith(api + '/')) calls.push(r); });
        const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.goto(origin + '/student/curriculum');
        for (const name of [batchName, 'Semester 7', 'QA mechanics (QA7)', 'QA vectors', 'QA applications', 'Explore prerequisite graph']) {
          const link = page.getByRole('link', { name, exact: true });
          await expect(link).toBeVisible();
          await fits();
          await link.focus();
          await expect(link).toBeFocused();
          await link.press('Enter');
        }
        await expect(page.locator('.react-flow__edge-path[marker-end]')).toHaveCount(1);
        await fits();
        const select = page.getByLabel('Go to a direct prerequisite');
        await select.focus();
        await select.press('ArrowDown');
        await expect(page.getByRole('heading', { name: 'QA foundations' })).toBeVisible();
        for (const [label, content] of [['Open notes', 'QA notes document'], ['Open lecture', 'QA lecture resource']]) {
          const pop = page.waitForEvent('popup');
          await page.getByRole('link', { name: new RegExp(label) }).press('Enter');
          const tab = await pop;
          await expect(tab.locator('body')).toContainText(content);
          await tab.close();
        }
        await page.getByRole('button', { name: 'Return to target topic' }).press('Enter');
        await expect(page.getByRole('heading', { name: 'QA applications' })).toBeVisible();
        await page.reload();
        await expect(page.getByRole('heading', { name: 'QA applications' })).toBeVisible();
        await page.goBack();
        await expect(page.getByRole('heading', { name: 'Topic details' })).toBeVisible();
        assert.ok(calls.length >= 8);
        assert.ok(calls.every(r => r.method() === 'GET' && !r.headers().authorization));
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    });
  }
  if (teacherWidth === 1440) await t.test('real teacher logout, wrong password, relogin and refresh protection', async () => {
    await teacher.getByRole('link', { name: 'Teacher portal', exact: true }).click();
    await expect(teacher.getByRole('heading', { name: 'Teacher dashboard' })).toBeVisible();
    await teacher.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(teacher).toHaveURL(/\/teacher\/login$/);
    await teacher.getByLabel('Teacher ID', { exact: true }).fill('phase9-owner');
    await teacher.getByLabel('Password', { exact: true }).fill(password + '-wrong');
    const denied = teacher.waitForResponse(r => r.url() === api + '/auth/teacher/login');
    await teacher.getByRole('button', { name: 'Sign in', exact: true }).click();
    assert.equal((await denied).status(), 401);
    await expect(teacher.getByRole('alert')).toContainText('teacher ID or password');
    await expect(teacher.getByLabel('Password', { exact: true })).toHaveValue('');
    await teacher.getByLabel('Password', { exact: true }).fill(password);
    await teacher.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(teacher.getByRole('heading', { name: 'Teacher dashboard' })).toBeVisible();
    await teacher.reload();
    await expect(teacher).toHaveURL(/\/teacher\/login$/);
    await expect(teacher.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(0);
  });

});
