// Explicit opt-in: run only against a disposable local verification database.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const baseURL = process.env.PHASE9_API_URL;
if (!baseURL || !process.env.PHASE9_TEST_PASSWORD) throw new Error('Provide PHASE9_API_URL and PHASE9_TEST_PASSWORD for a disposable test backend.');
let server, api, session, curriculum;
const credentials = (teacherId) => ({ teacherId, password: process.env.PHASE9_TEST_PASSWORD });
before(async () => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } };
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  api = await server.ssrLoadModule('/src/services/api.js');
  api.publicApi.defaults.baseURL = baseURL; api.teacherApi.defaults.baseURL = baseURL;
  session = await server.ssrLoadModule('/src/features/teacher/auth/session.js');
  ({ curriculumApi: curriculum } = await server.ssrLoadModule('/src/features/teacher/management/curriculumApi.js'));
  await session.login(credentials('phase9-owner'));
});
after(async () => { session?.logout(); await server?.close(); delete globalThis.window; });
test('real Spring Boot/PostgreSQL hierarchy CRUD, duplicates, pagination, ownership, cascade and 401', async () => {
  let batch;
  try {
    batch = await curriculum.create('batches', null, { batchName: `Phase9-${Date.now()}` });
    const semester = await curriculum.create('semesters', batch.id, { semesterNumber: 1 });
    const subject = await curriculum.create('subjects', semester.id, { subjectName: 'Math', subjectCode: 'M1' });
    const classRow = await curriculum.create('classes', subject.id, { className: 'Algebra' });
    assert.ok((await curriculum.list('batches', null)).items.some((r) => r.id === batch.id));
    assert.equal((await curriculum.list('semesters', batch.id)).items[0].id, semester.id);
    assert.equal((await curriculum.list('subjects', semester.id)).items[0].id, subject.id);
    assert.equal((await curriculum.list('classes', subject.id)).items[0].id, classRow.id);
    assert.equal((await curriculum.update('batches', batch.id, { batchName: 'Updated phase9' })).batchName, 'Updated phase9');
    assert.equal((await curriculum.update('semesters', semester.id, { semesterNumber: 2 })).semesterNumber, 2);
    assert.equal((await curriculum.update('subjects', subject.id, { subjectName: 'Math revised', subjectCode: 'M2' })).subjectCode, 'M2');
    assert.equal((await curriculum.update('classes', classRow.id, { className: 'Algebra revised' })).className, 'Algebra revised');
    await assert.rejects(curriculum.create('semesters', batch.id, { semesterNumber: 2 }), (error) => error.response?.status === 409);
    const otherSemester = await curriculum.create('semesters', batch.id, { semesterNumber: 3 });
    await assert.rejects(curriculum.update('semesters', otherSemester.id, { semesterNumber: 2 }), (error) => error.response?.status === 409);
    assert.ok((await curriculum.list('semesters', batch.id)).items.some((r) => r.semesterNumber === 3));
    assert.equal((await curriculum.list('classes', subject.id, 1)).items.length, 0);
    await session.login(credentials('phase9-other'));
    assert.equal((await curriculum.list('batches', null)).totalElements, 0);
    for (const [kind, row, values] of [['batches', batch, { batchName: 'Foreign' }], ['semesters', semester, { semesterNumber: 5 }], ['subjects', subject, { subjectName: 'Foreign', subjectCode: 'X' }], ['classes', classRow, { className: 'Foreign' }]]) {
      await assert.rejects(curriculum.update(kind, row.id, values), (error) => error.response?.status === 403);
      await assert.rejects(curriculum.remove(kind, row.id), (error) => error.response?.status === 403);
    }
    await assert.rejects(curriculum.create('semesters', batch.id, { semesterNumber: 6 }), (error) => error.response?.status === 403);
    await session.login(credentials('phase9-owner'));
    assert.equal((await curriculum.list('classes', subject.id)).items[0].className, 'Algebra revised');
    await curriculum.remove('classes', classRow.id);
    assert.equal((await curriculum.list('classes', subject.id)).totalElements, 0);
    await curriculum.remove('subjects', subject.id);
    assert.equal((await curriculum.list('subjects', semester.id)).totalElements, 0);
    await curriculum.remove('semesters', semester.id);
    await curriculum.remove('batches', batch.id);
    await assert.rejects(curriculum.list('semesters', batch.id), (error) => error.response?.status === 404);
    await assert.rejects(curriculum.list('subjects', otherSemester.id), (error) => error.response?.status === 404);
    batch = null;
    session.logout();
    await assert.rejects(curriculum.create('batches', null, { batchName: 'Unauthenticated' }), (error) => error.response?.status === 401);
  } finally {
    if (batch) { await session.login(credentials('phase9-owner')); await curriculum.remove('batches', batch.id); }
  }
});
