import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
let server, api, curriculum;
const requests = [];
before(async () => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } };
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  curriculum = await server.ssrLoadModule('/src/features/teacher/management/curriculumApi.js');
  api.configureSession('test-token');
  api.teacherApi.defaults.adapter = async (config) => {
    requests.push(config);
    assert.equal(config.headers.Authorization, 'Bearer test-token');
    return { config, status: 200, headers: {}, data: { id: '1', items: [], page: 0, totalPages: 0 } };
  };
});
after(async () => { api?.configureSession(null); await server?.close(); delete globalThis.window; });
for (const [kind, parent, fields, list, create, body] of [
  ['batches', null, { batchName: ' Batch ' }, '/teacher/batches', '/batches', { batchName: 'Batch' }],
  ['semesters', '12', { semesterNumber: '2' }, '/batches/12/semesters', '/batches/12/semesters', { semesterNumber: 2 }],
  ['subjects', '23', { subjectName: 'Math', subjectCode: 'M1' }, '/semesters/23/subjects', '/subjects', { subjectName: 'Math', subjectCode: 'M1', semesterId: 23 }],
  ['classes', '34', { className: 'Algebra' }, '/subjects/34/classes', '/classes', { className: 'Algebra', subjectId: 34 }],
]) {
  test(`${kind}: list, create, update and delete use the exact authenticated API contracts`, async () => {
    requests.length = 0;
    await curriculum.curriculumApi.list(kind, parent, 2);
    await curriculum.curriculumApi.create(kind, parent, { ...fields, teacherId: 'injected', id: 'injected' });
    await curriculum.curriculumApi.update(kind, '45', { ...fields, semesterId: 999, subjectId: 999 });
    await curriculum.curriculumApi.remove(kind, '45');
    assert.deepEqual(requests.map((r) => [r.method, r.url]), [['get', list], ['post', create], ['put', `/${kind}/45`], ['delete', `/${kind}/45`]]);
    assert.deepEqual(requests[0].params, { page: 2, size: 20 });
    assert.deepEqual(JSON.parse(requests[1].data), body);
    const update = { ...body }; delete update.semesterId; delete update.subjectId;
    assert.deepEqual(JSON.parse(requests[2].data), update);
  });
}
test('unsafe parent integers, blank fields, invalid semesters and invalid IDs never send requests', async () => {
  requests.length = 0;
  await assert.rejects(curriculum.curriculumApi.create('subjects', '9007199254740993', { subjectName: 'Math', subjectCode: 'M1' }));
  await assert.rejects(curriculum.curriculumApi.create('batches', null, { batchName: '  ' }));
  await assert.rejects(curriculum.curriculumApi.create('semesters', '1', { semesterNumber: '1.5' }));
  await assert.rejects(curriculum.curriculumApi.remove('classes', '../1'));
  await assert.rejects(curriculum.curriculumApi.list('batches', null, -1));
  assert.equal(requests.length, 0);
});
test('path IDs preserve bigint precision and errors never expose backend details', async () => {
  await curriculum.curriculumApi.remove('classes', '9007199254740993');
  assert.equal(requests.at(-1).url, '/classes/9007199254740993');
  for (const status of [400, 401, 403, 404, 409, 500]) {
    const message = curriculum.curriculumError({ response: { status, data: { message: 'secret SQL' } } });
    assert.ok(message); assert.ok(!message.includes('secret'));
  }
});
