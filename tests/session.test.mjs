import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
let server, session, api;
const identity = { teacherId: '42', role: 'TEACHER' };
const response = (config, data) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
const reject = (config, status) => Promise.reject(Object.assign(new Error('Request failed'), { config, response: { status } }));
before(async () => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } };
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  session = await server.ssrLoadModule('/src/features/teacher/auth/session.js');
});
beforeEach(() => {
  session.logout();
  api.publicApi.defaults.adapter = async (config) => response(config, { accessToken: 'test-token', tokenType: 'Bearer', expiresIn: 900 });
  api.teacherApi.defaults.adapter = async (config) => response(config, identity);
});
after(async () => { session?.logout(); await server?.close(); delete globalThis.window; });
test('login uses the real controller contract and verifies identity before authenticating', async () => {
  api.publicApi.defaults.adapter = async (config) => {
    assert.equal(config.baseURL, 'http://localhost:5173/api');
    assert.equal(config.url, '/auth/teacher/login');
    assert.deepEqual(JSON.parse(config.data), { teacherId: 'teacher-01', password: 'test-password' });
    assert.equal(config.headers.Authorization, undefined);
    return response(config, { accessToken: 'test-token', tokenType: 'Bearer', expiresIn: 900 });
  };
  api.teacherApi.defaults.adapter = async (config) => {
    assert.equal(config.url, '/auth/teacher/me');
    assert.equal(config.headers.Authorization, 'Bearer test-token');
    assert.equal(session.getSession().status, 'authenticating');
    return response(config, identity);
  };
  assert.equal(await session.login({ teacherId: 'teacher-01', password: 'test-password' }), true);
  assert.deepEqual(session.getSession(), { status: 'authenticated', teacher: identity });
});
test('invalid credentials leave the session anonymous', async () => {
  api.publicApi.defaults.adapter = (config) => reject(config, 401);
  await assert.rejects(session.login({}));
  assert.equal(session.getSession().status, 'anonymous');
});
test('invalid token responses and non-teacher identity cannot authenticate', async () => {
  api.publicApi.defaults.adapter = async (config) => response(config, { accessToken: 'x', tokenType: 'Bearer', expiresIn: -1 });
  await assert.rejects(session.login({}));
  api.publicApi.defaults.adapter = async (config) => response(config, { accessToken: 'x', tokenType: 'Bearer', expiresIn: 900 });
  api.teacherApi.defaults.adapter = async (config) => response(config, { ...identity, role: 'STUDENT' });
  await assert.rejects(session.login({}));
  assert.equal(session.getSession().status, 'anonymous');
});
test('public calls omit tokens, teacher calls attach tokens, 401 clears session', async () => {
  await session.login({});
  api.publicApi.defaults.adapter = async (config) => { assert.equal(config.headers.Authorization, undefined); return response(config, {}); };
  await api.publicApi.get('/batches');
  api.teacherApi.defaults.adapter = (config) => { assert.equal(config.headers.Authorization, 'Bearer test-token'); return reject(config, 401); };
  await assert.rejects(api.teacherApi.get('/teacher/batches'));
  assert.equal(session.getSession().status, 'anonymous');
});
test('403 does not clear a valid session', async () => {
  await session.login({});
  api.teacherApi.defaults.adapter = (config) => reject(config, 403);
  await assert.rejects(api.teacherApi.get('/teacher/batches'));
  assert.equal(session.getSession().status, 'authenticated');
});
test('logout cancels pending login and prevents restoration', async () => {
  let finish, started;
  const pending = new Promise((resolve) => { started = resolve; });
  api.teacherApi.defaults.adapter = (config) => new Promise((resolve) => { finish = () => resolve(response(config, identity)); started(); });
  const login = session.login({});
  await pending; session.logout(); finish();
  assert.equal(await login, false);
  assert.equal(session.getSession().status, 'anonymous');
});
test('network errors leave anonymous state and return a safe message', async () => {
  api.publicApi.defaults.adapter = async () => { throw new Error('private infrastructure details'); };
  await assert.rejects(session.login({}), (error) => {
    assert.equal(api.errorMessage(error), 'Unable to connect. Check your connection and try again.'); return true;
  });
  assert.equal(session.getSession().status, 'anonymous');
});

test('token expiry during identity verification returns to anonymous state', async () => {
  const now = Date.now;
  api.teacherApi.defaults.adapter = async (config) => {
    Date.now = () => now() + 901000;
    return response(config, identity);
  };
  try {
    await assert.rejects(session.login({}));
    assert.equal(session.getSession().status, 'anonymous');
  } finally { Date.now = now; }
});
