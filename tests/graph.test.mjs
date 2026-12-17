import { before, beforeEach, afterEach, after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

let server, dom, api, model, Page, render, screen, fireEvent, cleanup, waitFor;
let payload, calls;
function fixture() {
  const names = ['Foundations', 'Methods', 'Practice', 'Applications'];
  const nodes = names.map((topicName, i) => ({ id: String(i + 1), topicName, classId: '9' }));
  const edges = [['1','2'], ['1','3'], ['2','4'], ['3','4']].map(([source,target], i) => ({ id: String(i + 1), source, target }));
  return { targetTopicId: '4', nodes, edges, learningOrder: nodes.map((node) => node.id) };
}
before(async () => {
  dom = new JSDOM('<html><body></body></html>', { url: 'http://localhost:5173', pretendToBeVisual: true });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.ResizeObserver = dom.window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ render, screen, fireEvent, cleanup, waitFor } = await import('@testing-library/react'));
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  model = await server.ssrLoadModule('/src/features/student/graph/graphModel.js');
  api = await server.ssrLoadModule('/src/services/api.js');
  ({ Component: Page } = await server.ssrLoadModule('/src/features/student/graph/GraphPage.jsx'));
});
beforeEach(() => {
  payload = fixture();
  calls = [];
  api.configureSession('unused-teacher-token');
  api.publicApi.defaults.adapter = async (config) => {
    assert.equal(config.headers.Authorization, undefined);
    assert.equal(config.method, 'get');
    calls.push(config.url);
    if (config.url === '/topics/4/graph') return { config, data: payload, status: 200, headers: {} };
    const node = payload.nodes.find((row) => config.url === '/topics/' + row.id);
    assert.ok(node);
    return { config, data: { topic: { ...node, description: 'Details for ' + node.topicName, notesUrl: 'https://example.com/notes', lectureUrl: null } }, status: 200, headers: {} };
  };
});
afterEach(() => cleanup());
after(async () => { await server?.close(); dom?.window.close(); });
function mount(id = '4') {
  render(React.createElement(MemoryRouter, { initialEntries: ['/student/topic/' + id + '/graph'] },
    React.createElement(Routes, null, React.createElement(Route, { path: '/student/topic/:id/graph', element: React.createElement(Page) }))));
}

test('diamond graph shares prerequisites and deduplicates equivalent directed edges', () => {
  payload.nodes.push(payload.nodes[0]);
  payload.edges.push({ ...payload.edges[0], id: '99' });
  const graph = model.buildGraph(payload, '4');
  const drawing = model.graphWindow(graph, '4');
  assert.equal(drawing.nodes.length, 4);
  assert.equal(drawing.edges.length, 4);
  const positions = new Map(drawing.nodes.map((n) => [n.id, n.position.x]));
  for (const e of drawing.edges) assert.ok(positions.get(e.source) < positions.get(e.target));
  assert.deepEqual(graph.topics.get('4').before, ['2','3']);
  assert.deepEqual(graph.topics.get('1').after, ['2','3']);
});
test('at the service node limit the neighborhood pages cover every incoming edge', () => {
  const nodes = Array.from({ length: 1000 }, (_, i) => ({ id: String(i+1), topicName: String(i+1) }));
  const edges = nodes.slice(0,-1).map(({ id }) => ({ source: id, target: '1000', id }));
  const graph = model.buildGraph({ targetTopicId: '1000', nodes, edges, learningOrder: nodes.map(n => n.id) }, '1000');
  const seen = new Set();
  for (let i = 0; i < model.graphWindow(graph, '1000').pages; i++) {
    const view = model.graphWindow(graph, '1000', i);
    assert.ok(view.nodes.length <= 13);
    for (const e of view.edges) seen.add(e.source);
  }
  assert.equal(seen.size, 999);
});
test('malformed or oversized graphs fail safely', () => {
  for (const edges of [[{ source:'4',target:'1' }],[{ source:'8',target:'4' }],Array(10001).fill(payload.edges[0])]) {
    assert.throws(() => model.buildGraph({ ...payload, edges }, '4'), model.GraphFormatError);
  }
});
test('graph mounts real React Flow nodes and selecting a node loads its public detail', async () => {
  mount();
  assert.match(screen.getByRole('status').textContent, /Loading prerequisite/);
  await screen.findByText('Details for Applications');
  const node = document.querySelector('.react-flow__node[data-id="2"]');
  assert.ok(node);
  fireEvent.click(node);
  await screen.findByText('Details for Methods');
  assert.ok(screen.getByRole('link', { name: /Open notes/ }));
  fireEvent.change(screen.getByLabelText('Go to a direct prerequisite'), { target: { value: '1' } });
  await screen.findByText('Details for Foundations');
  assert.ok(screen.getByText('This topic has no prerequisites.'));
  assert.equal(screen.getByRole('link', { name: 'Open topic page' }).getAttribute('href'), '/student/topic/1');
  fireEvent.click(screen.getByRole('button', { name: 'Return to target topic' }));
  await screen.findByText('Details for Applications');
  assert.deepEqual(calls, ['/topics/4/graph','/topics/4','/topics/2','/topics/1','/topics/4']);
});
test('empty and target-only responses show distinct empty states', async () => {
  payload = { targetTopicId: '4', nodes: [], edges: [], learningOrder: [] };
  mount(); await screen.findByText('No topics are available in this graph.');
  assert.deepEqual(calls, ['/topics/4/graph']);
  cleanup(); payload = { ...payload, nodes: [fixture().nodes[3]], learningOrder: ['4'] };
  mount(); await screen.findByText('This topic has no prerequisites.'); await screen.findByText('Details for Applications');
});
test('server limits and timeouts display recoverable messages', async () => {
  const adapter = api.publicApi.defaults.adapter;
  for (const [status, message] of [[422,/1,000 topics/],[503,/temporarily unavailable/],[404,/no longer available/]]) {
    api.publicApi.defaults.adapter = async () => { throw Object.assign(new Error('sensitive'), { response: { status } }); };
    mount();
    assert.match((await screen.findByRole('alert')).textContent, message);
    api.publicApi.defaults.adapter = adapter;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Details for Applications');
    cleanup();
  }
});
test('late detail response cannot replace the newer selection', async () => {
  const adapter = api.publicApi.defaults.adapter;
  let release;
  api.publicApi.defaults.adapter = (config) => config.url === '/topics/2'
    ? new Promise((resolve) => { release = () => resolve({ config, headers: {}, status: 200, data: { topic: { topicName: 'Stale', description: 'Old details' } } }); })
    : adapter(config);
  mount(); await screen.findByText('Details for Applications');
  fireEvent.change(screen.getByLabelText('Select a topic'), { target: { value: '2' } });
  await waitFor(() => assert.equal(typeof release, 'function'));
  fireEvent.change(screen.getByLabelText('Select a topic'), { target: { value: '3' } });
  await screen.findByText('Details for Practice'); release();
  assert.equal(screen.queryByText('Old details'), null);
});
