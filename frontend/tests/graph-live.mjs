// Opt-in public GET verification on a disposable, pre-seeded PostgreSQL hierarchy.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const ids = JSON.parse(process.env.PHASE11_GRAPH_IDS || '{}');
if (!process.env.PHASE11_API_URL || !ids.target || !ids.prerequisite) {
  throw new Error('Provide PHASE11_API_URL and PHASE11_GRAPH_IDS for a two-topic test hierarchy.');
}
let server, api, student, model;
before(async () => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } };
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  api.publicApi.defaults.baseURL = process.env.PHASE11_API_URL;
  api.configureSession('unused-teacher-token');
  api.publicApi.interceptors.request.use((config) => {
    assert.equal(config.method, 'get');
    assert.equal(config.headers.Authorization, undefined);
    return config;
  });
  ({ studentApi: student } = await server.ssrLoadModule('/src/features/student/studentApi.js'));
  model = await server.ssrLoadModule('/src/features/student/graph/graphModel.js');
});
after(async () => { api?.configureSession(null); await server?.close(); delete globalThis.window; });
test('live graph preserves prerequisite direction and resolves public topic resources', async () => {
  const graph = model.buildGraph(await student.graph(ids.target), ids.target);
  assert.deepEqual(graph.topics.get(ids.target).before, [ids.prerequisite]);
  assert.deepEqual(graph.order, [ids.prerequisite, ids.target]);
  assert.deepEqual(graph.edges.map(({ source, target }) => [source, target]), [[ids.prerequisite, ids.target]]);
  const detail = await student.topic(ids.prerequisite);
  assert.equal(detail.id, ids.prerequisite);
  assert.ok(detail.description);
  assert.ok(detail.lectureUrl);
  assert.ok(detail.notesUrl);
  const leaf = model.buildGraph(await student.graph(detail.id), detail.id);
  assert.equal(leaf.topics.size, 1);
  assert.equal(leaf.edges.length, 0);
  await assert.rejects(student.graph('9223372036854775807'), (e) => e.response?.status === 404);
});
