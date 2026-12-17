import { before, beforeEach, afterEach, after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
let server, dom, rawRender, screen, fireEvent, waitFor, cleanup, ui, pages, api;
const render = element => rawRender(React.createElement(MemoryRouter, null, element));
let rows, calls, nextId;
const response = (config, data) => ({ config, data, status: 200, headers: {} });
before(async () => {
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173' });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ render: rawRender, screen, fireEvent, waitFor, cleanup } = await import('@testing-library/react'));
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  ui = await server.ssrLoadModule('/src/features/teacher/management/ResourceManager.jsx');
  pages = await server.ssrLoadModule('/src/features/teacher/TeacherPages.jsx');
});
beforeEach(() => {
  rows = []; calls = []; nextId = 1; api.configureSession('test-token');
  api.teacherApi.defaults.adapter = async (config) => {
    calls.push(config); assert.equal(config.headers.Authorization, 'Bearer test-token');
    if (config.method === 'get') return response(config, { items: [...rows], page: 0, size: 20, totalElements: rows.length, totalPages: rows.length ? 1 : 0 });
    const body = config.data ? JSON.parse(config.data) : {};
    if (config.method === 'post') { const row = { ...body, id: String(nextId++) }; rows.push(row); return response(config, row); }
    const id = config.url.split('/').at(-1);
    if (config.method === 'put') { rows = rows.map((row) => row.id === id ? { ...row, ...body } : row); return response(config, rows.find((row) => row.id === id)); }
    rows = rows.filter((row) => row.id !== id); return response(config, null);
  };
});
afterEach(() => cleanup());
after(async () => { await server?.close(); dom?.window.close(); });
for (const [kind, label, fields] of [
  ['batches', 'batch', { 'Batch name': 'Batch A' }],
  ['semesters', 'semester', { 'Semester number': '1' }],
  ['subjects', 'subject', { 'Subject name': 'Math', 'Subject code': 'M1' }],
  ['classes', 'class', { 'Class name': 'Algebra' }],
]) {
  test(`${kind} component: add, view, edit, cancel deletion and confirm deletion`, async () => {
    render(React.createElement(ui.ResourceManager, { kind, parent: '12' }));
    await screen.findByText(`No ${kind} yet.`);
    fireEvent.click(screen.getByRole('button', { name: `Add ${label}`, exact: true }));
    for (const [name, value] of Object.entries(fields)) fireEvent.change(screen.getByLabelText(name), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: `Save ${label}` }));
    await screen.findByText(`${label} saved successfully.`);
    await waitFor(() => assert.equal(rows.length, 1));
    fireEvent.click(await screen.findByRole('button', { name: /^Edit / }));
    const first = Object.keys(fields)[0];
    fireEvent.change(screen.getByLabelText(first), { target: { value: kind === 'semesters' ? '2' : 'Updated' } });
    fireEvent.click(screen.getByRole('button', { name: `Save ${label}` }));
    await waitFor(() => assert.equal(calls.filter((r) => r.method === 'put').length, 1));
    fireEvent.click(await screen.findByRole('button', { name: /^Delete / }));
    assert.match(screen.getByRole('alertdialog').textContent, /cannot be undone/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel deletion' }));
    assert.equal(calls.filter((r) => r.method === 'delete').length, 0);
    fireEvent.click(screen.getByRole('button', { name: /^Delete / }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    await screen.findByText(`${label} deleted successfully.`);
    await screen.findByText(`No ${kind} yet.`);
    assert.equal(rows.length, 0);
  });
}
test('409 keeps form values and does not claim success', async () => {
  render(React.createElement(ui.ResourceManager, { kind: 'batches' }));
  await screen.findByText('No batches yet.');
  fireEvent.click(screen.getByRole('button', { name: 'Add batch' }));
  fireEvent.change(screen.getByLabelText('Batch name'), { target: { value: 'Duplicate' } });
  api.teacherApi.defaults.adapter = async (config) => { throw Object.assign(new Error('private SQL'), { config, response: { status: 409 } }); };
  fireEvent.click(screen.getByRole('button', { name: 'Save batch' }));
  assert.match((await screen.findByRole('alert')).textContent, /conflicts/);
  assert.equal(screen.getByLabelText('Batch name').value, 'Duplicate');
  assert.equal(screen.queryByText('batch saved successfully.'), null);
});
test('loading then safe error allows retry', async () => {
  api.teacherApi.defaults.adapter = async () => { throw new Error('internal hostname'); };
  render(React.createElement(ui.ResourceManager, { kind: 'batches' }));
  assert.match(screen.getByRole('status').textContent, /Loading/);
  assert.match((await screen.findByRole('alert')).textContent, /Unable to connect/);
  api.teacherApi.defaults.adapter = async (config) => response(config, { items: [], totalPages: 0, totalElements: 0 });
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('No batches yet.');
});
test('parent picker pagination clears selection and requests the next page', async () => {
  const selections = [];
  api.teacherApi.defaults.adapter = async (config) => { calls.push(config); return response(config, { items: [{ id: '1', batchName: 'Owned' }], totalPages: 2, totalElements: 21 }); };
  render(React.createElement(ui.ParentPicker, { kind: 'batches', value: null, onChange: (row) => selections.push(row) }));
  fireEvent.change(await screen.findByLabelText('Select batch'), { target: { value: '1' } });
  assert.equal(selections[0].id, '1');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => assert.equal(calls.at(-1).params.page, 1));
  assert.equal(selections.at(-1), null);
});
test('changing the owned batch clears semester and management context', async () => {
  api.teacherApi.defaults.adapter = async (config) => response(config, { items: config.url === '/teacher/batches' ? [{ id: '1', batchName: 'Batch A' }, { id: '2', batchName: 'Batch B' }] : config.url.includes('/semesters') ? [{ id: '3', semesterNumber: 1 }] : [], totalPages: 1, totalElements: 2 });
  render(React.createElement(pages.Subjects));
  fireEvent.change(await screen.findByLabelText('Select batch'), { target: { value: '1' } });
  fireEvent.change(await screen.findByLabelText('Select semester'), { target: { value: '3' } });
  await screen.findByRole('button', { name: 'Add subject' });
  fireEvent.change(screen.getByLabelText('Select batch'), { target: { value: '2' } });
  await waitFor(() => assert.equal(screen.queryByRole('button', { name: 'Add subject' }), null));
  assert.equal((await screen.findByLabelText('Select semester')).value, '');
});

test('403 rejects a mutation without removing the displayed record', async () => {
  rows = [{ id: '7', batchName: 'Owned record' }];
  const adapter = api.teacherApi.defaults.adapter;
  api.teacherApi.defaults.adapter = async (config) => config.method === 'delete'
    ? Promise.reject(Object.assign(new Error('internal details'), { config, response: { status: 403 } }))
    : adapter(config);
  render(React.createElement(ui.ResourceManager, { kind: 'batches' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Owned record' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  assert.match((await screen.findByRole('alert')).textContent, /do not have access/);
  assert.equal(rows.length, 1);
  assert.ok(screen.getByRole('alertdialog'));
  assert.equal(screen.queryByText('batch deleted successfully.'), null);
});

test('pending save disables submission and does not send duplicate mutations', async () => {
  let finish;
  const adapter = api.teacherApi.defaults.adapter;
  api.teacherApi.defaults.adapter = (config) => config.method === 'post'
    ? new Promise((resolve) => { calls.push(config); finish = () => resolve(response(config, { id: '9' })); })
    : adapter(config);
  render(React.createElement(ui.ResourceManager, { kind: 'batches' }));
  await screen.findByText('No batches yet.');
  fireEvent.click(screen.getByRole('button', { name: 'Add batch' }));
  fireEvent.change(screen.getByLabelText('Batch name'), { target: { value: 'One save' } });
  const form = screen.getByRole('form', { name: 'Add batch' });
  fireEvent.submit(form); fireEvent.submit(form);
  await waitFor(() => assert.equal(calls.filter((r) => r.method === 'post').length, 1));
  assert.equal(screen.getByRole('button', { name: 'Save batch' }).disabled, true);
  finish(); await screen.findByText('batch saved successfully.');
});

test('deleting the last record on a later page returns to the previous page', async () => {
  let deleted = false;
  api.teacherApi.defaults.adapter = async (config) => {
    calls.push(config);
    if (config.method === 'delete') { deleted = true; return response(config, null); }
    return response(config, { items: config.params.page === 1 ? (deleted ? [] : [{ id: '21', batchName: 'Last batch' }]) : [{ id: '1', batchName: 'First batch' }], totalPages: deleted ? 1 : 2, totalElements: deleted ? 20 : 21 });
  };
  render(React.createElement(ui.ResourceManager, { kind: 'batches' }));
  await screen.findByText('First batch');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Last batch' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  await screen.findByText('First batch');
  assert.equal(screen.getByRole('button', { name: 'Previous' }).disabled, true);
});
