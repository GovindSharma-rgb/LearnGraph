import { before, beforeEach, afterEach, after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
let server, dom, render, screen, fireEvent, waitFor, cleanup, pages, api, student;
let requests;
const fixtures = {
  '/batches': [{ id: '1', batchName: 'Batch A' }],
  '/batches/1/semesters': [{ id: '2', batchId: '1', semesterNumber: 1 }],
  '/semesters/2/subjects': [{ id: '3', semesterId: '2', subjectName: 'Math', subjectCode: 'M1' }],
  '/subjects/3/classes': [{ id: '4', subjectId: '3', className: 'Algebra' }],
  '/classes/4/topics': [{ id: '5', classId: '4', topicName: 'Equations' }],
};
const detail = { id: '5', classId: '4', topicName: 'Equations', description: '<script>unsafe()</script>\nPlain notes', notesUrl: 'https://example.com/notes.pdf', lectureUrl: 'https://example.com/lecture' };
const response = (config, data) => ({ config, status: 200, headers: {}, data });
before(async () => {
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173' });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ render, screen, fireEvent, waitFor, cleanup } = await import('@testing-library/react'));
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  student = await server.ssrLoadModule('/src/features/student/studentApi.js');
  pages = await server.ssrLoadModule('/src/features/student/StudentPages.jsx');
});
beforeEach(() => {
  requests = []; api.configureSession('expired-teacher-token');
  api.publicApi.defaults.adapter = async (config) => {
    requests.push(config);
    assert.equal(config.method, 'get'); assert.equal(config.headers.Authorization, undefined);
    if (config.url === '/topics/5') return response(config, { topic: detail, prerequisites: [{ id: '99' }] });
    assert.ok(fixtures[config.url], `Unexpected endpoint ${config.url}`);
    return response(config, { items: fixtures[config.url], page: config.params.page, size: 20, totalElements: 1, totalPages: 1 });
  };
});
afterEach(() => cleanup());
after(async () => { api.configureSession(null); await server.close(); dom.window.close(); });
function mount(path = '/student/curriculum') {
  const paths = [['/student', 'StudentHome'], ['/student/curriculum', 'Curriculum'], ['/student/subjects', 'Subjects'], ['/student/classes', 'Classes'], ['/student/topics', 'Topics'], ['/student/topic/:id', 'Topic']];
  return render(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(Routes, null, ...paths.map(([path, name]) => React.createElement(Route, { key: path, path, element: React.createElement(pages[name]) })))));
}
test('public API contract uses exact GET paths, paging and no teacher credentials', async () => {
  for (const [kind, parent, url] of [['batches', null, '/batches'], ['semesters', '1', '/batches/1/semesters'], ['subjects', '2', '/semesters/2/subjects'], ['classes', '3', '/subjects/3/classes'], ['topics', '4', '/classes/4/topics']]) {
    await student.studentApi.list(kind, parent, 2);
    assert.equal(requests.at(-1).url, url);
    assert.deepEqual(requests.at(-1).params, { page: 2, size: 20 });
  }
  assert.deepEqual(await student.studentApi.topic('5'), detail);
  assert.equal(requests.at(-1).url, '/topics/5');
});
test('invalid IDs and pages cannot trigger API calls; safe bigint strings are preserved', async () => {
  for (const id of ['0', '-1', '1.5', '../1', '9223372036854775808']) await assert.rejects(student.studentApi.topic(id));
  await assert.rejects(student.studentApi.list('batches', null, -1));
  await assert.rejects(student.studentApi.list('teacher/batches', null));
  assert.equal(requests.length, 0);
  api.publicApi.defaults.adapter = async (config) => { assert.equal(config.url, '/topics/9007199254740993'); return response(config, { topic: detail }); };
  await student.studentApi.topic('9007199254740993');
});
test('resource URLs reject scripts, relative paths, embedded credentials and malformed URLs', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '//evil.test', '/file', 'https://user:password@example.com', null, '']) assert.equal(student.safeResourceUrl(url), null);
  assert.equal(student.safeResourceUrl('https://example.com/notes'), 'https://example.com/notes');
});
test('complete public browsing flow reaches details and navigates back without mutation controls', async () => {
  mount();
  assert.match(screen.getByRole('status').textContent, /Loading batches/);
  for (const name of ['Batch A', 'Semester 1', 'Math (M1)', 'Algebra', 'Equations']) fireEvent.click(await screen.findByRole('link', { name, exact: true }));
  await screen.findByRole('heading', { name: 'Equations' });
  assert.equal(document.querySelector('script'), null);
  assert.ok(screen.getByText(/<script>unsafe/));
  const notes = screen.getByRole('link', { name: /Open notes/ });
  assert.equal(notes.getAttribute('href'), detail.notesUrl); assert.equal(notes.getAttribute('rel'), 'noopener noreferrer');
  assert.ok(screen.getByRole('link', { name: /Open lecture/ }));
  assert.equal(screen.queryByRole('button', { name: /add|edit|delete|sign in/i }), null);
  fireEvent.click(screen.getByRole('link', { name: 'Classes', exact: true }));
  await screen.findByRole('link', { name: 'Algebra' });
  assert.ok(requests.every((request) => !request.url.includes('dependencies') && !request.url.includes('graph')));
});
test('direct URL restores class context; missing selection offers batches', async () => {
  mount('/student/classes?batchId=1&semesterId=2&subjectId=3');
  await screen.findByRole('link', { name: 'Algebra' });
  cleanup(); mount('/student/classes');
  assert.ok(screen.getByRole('link', { name: 'Browse batches' }));
});
test('empty list and out-of-range page offer recovery', async () => {
  api.publicApi.defaults.adapter = async (config) => response(config, { items: [], totalPages: 0, totalElements: 0 });
  mount('/student?page=2');
  await screen.findByText('No batches available on this page.');
  fireEvent.click(screen.getByRole('button', { name: 'First page' }));
  await waitFor(() => assert.equal(screen.getByRole('button', { name: 'Previous page' }).disabled, true));
});
test('safe error and retry recover without asking for login', async () => {
  api.publicApi.defaults.adapter = async () => { throw Object.assign(new Error('secret'), { response: { status: 403 } }); };
  mount(); assert.match((await screen.findByRole('alert')).textContent, /No student login/);
  api.publicApi.defaults.adapter = async (config) => response(config, { items: fixtures['/batches'], totalPages: 1, totalElements: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByRole('link', { name: 'Batch A' });
});
test('topic 404 and missing or unsafe resources render safe states', async () => {
  api.publicApi.defaults.adapter = async () => { throw Object.assign(new Error('secret SQL'), { response: { status: 404 } }); };
  mount('/student/topic/5'); assert.match((await screen.findByRole('alert')).textContent, /no longer available/);
  api.publicApi.defaults.adapter = async (config) => response(config, { topic: { ...detail, description: '', notesUrl: null, lectureUrl: 'javascript:alert(1)' } });
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('No notes available.'); assert.ok(screen.getByText('No lecture available.'));
  assert.ok(screen.getByText('No description available.'));
});
test('malformed URL parameters show not-found without HTTP requests', () => {
  for (const path of ['/student/topic/nope', '/student/classes?subjectId=0', '/student?page=-1']) {
    mount(path); assert.ok(screen.getByRole('heading', { name: 'Page not found' })); cleanup();
  }
  assert.equal(requests.length, 0);
});
test('pagination requests the selected page and disables the last next button', async () => {
  api.publicApi.defaults.adapter = async (config) => { requests.push(config); return response(config, { items: fixtures['/batches'], totalPages: 2, totalElements: 21 }); };
  mount(); await screen.findByRole('link', { name: 'Batch A' });
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => assert.equal(requests.at(-1).params.page, 1));
  await screen.findByRole('link', { name: 'Batch A' });
  assert.equal(screen.getByRole('button', { name: 'Next page' }).disabled, true);
});

test('leaving a pending curriculum request ignores its late response', async () => {
  let release;
  const adapter = api.publicApi.defaults.adapter;
  api.publicApi.defaults.adapter = (config) => config.url === '/batches/1/semesters'
    ? new Promise((resolve) => { release = () => resolve(response(config, { items: [{ id: '99', semesterNumber: 9 }], totalPages: 1, totalElements: 1 })); })
    : adapter(config);
  mount('/student/curriculum?batchId=1');
  await waitFor(() => assert.equal(typeof release, 'function'));
  fireEvent.click(screen.getByRole('link', { name: 'Batches', exact: true }));
  await screen.findByRole('link', { name: 'Batch A' });
  release();
  await waitFor(() => assert.equal(screen.queryByRole('link', { name: 'Semester 9' }), null));
});
