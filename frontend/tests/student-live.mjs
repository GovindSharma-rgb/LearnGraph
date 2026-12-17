// Read-only integration test. Fixture IDs refer to a disposable local test hierarchy.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const base = process.env.PHASE10_API_URL;
const ids = JSON.parse(process.env.PHASE10_FIXTURE_IDS || '{}');
if (!base || !['batch', 'semester', 'subject', 'class', 'topic'].every((key) => ids[key])) throw new Error('Set PHASE10_API_URL and PHASE10_FIXTURE_IDS for a known disposable test hierarchy.');
let server, client, student;
before(async () => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } };
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  client = await server.ssrLoadModule('/src/services/api.js');
  client.publicApi.defaults.baseURL = base;
  client.configureSession('deliberately-invalid-teacher-token');
  client.publicApi.interceptors.request.use((config) => { assert.equal(config.method, 'get'); assert.equal(config.headers.Authorization, undefined); return config; });
  ({ studentApi: student } = await server.ssrLoadModule('/src/features/student/studentApi.js'));
});
after(async () => { client?.configureSession(null); await server?.close(); delete globalThis.window; });
test('anonymous public hierarchy, topic resources, pagination and missing content against PostgreSQL', async () => {
  for (const [kind, parent, child] of [['batches', null, ids.batch], ['semesters', ids.batch, ids.semester], ['subjects', ids.semester, ids.subject], ['classes', ids.subject, ids.class], ['topics', ids.class, ids.topic]]) {
    const page = await student.list(kind, parent);
    assert.ok(page.items.some((item) => item.id === child), `${kind} contains fixture`);
    assert.equal(page.page, 0); assert.equal(page.size, 20);
  }
  const topic = await student.topic(ids.topic);
  assert.equal(topic.classId, ids.class);
  assert.equal(topic.topicName, 'Phase 10 public topic');
  assert.equal(topic.description, 'Public description');
  assert.equal(topic.notesUrl, 'https://example.com/notes.pdf');
  assert.equal(topic.lectureUrl, 'https://example.com/lecture');
  assert.equal((await student.list('topics', ids.class, 1)).items.length, 0);
  await assert.rejects(student.topic('9223372036854775807'), (error) => error.response?.status === 404);
});
