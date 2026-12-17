import { teacherApi, errorMessage } from '../../../services/api';

// These routes and fields mirror CurriculumDtos and the Phase 6 controllers.
const paths = {
  batches: { list: () => '/teacher/batches', create: () => '/batches' },
  semesters: { list: (parent) => `/batches/${id(parent)}/semesters`, create: (parent) => `/batches/${id(parent)}/semesters` },
  subjects: { list: (parent) => `/semesters/${id(parent)}/subjects`, create: () => '/subjects' },
  classes: { list: (parent) => `/subjects/${id(parent)}/classes`, create: () => '/classes' },
};
function id(value) {
  const text = String(value);
  if (!/^[1-9]\d*$/.test(text) || BigInt(text) > 9223372036854775807n) throw new Error('Invalid record ID');
  return text;
}
function parentNumber(value) {
  const number = Number(id(value));
  if (!Number.isSafeInteger(number)) throw new Error('This parent ID cannot be represented safely by the current API request format.');
  return number;
}
function name(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Invalid curriculum fields');
  return value.trim();
}
export function curriculumPayload(kind, values, parent, creating) {
  switch (kind) {
    case 'batches': return { batchName: name(values.batchName, 120) };
    case 'semesters': {
      const semesterNumber = Number(values.semesterNumber);
      if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 32767) throw new Error('Semester number must be between 1 and 32767.');
      return { semesterNumber };
    }
    case 'subjects': return { subjectName: name(values.subjectName, 160), subjectCode: name(values.subjectCode, 40), ...(creating ? { semesterId: parentNumber(parent) } : {}) };
    case 'classes': return { className: name(values.className, 160), ...(creating ? { subjectId: parentNumber(parent) } : {}) };
    default: throw new Error('Unknown curriculum resource');
  }
}
function resource(kind) {
  if (!Object.hasOwn(paths, kind)) throw new Error('Unknown curriculum resource');
  return paths[kind];
}
export const curriculumApi = {
  async list(kind, parent, page = 0, signal) {
    const route = resource(kind);
    if (!Number.isSafeInteger(page) || page < 0 || page > 107374182) throw new Error('Invalid page');
    return (await teacherApi.get(route.list(parent), { params: { page, size: 20 }, signal })).data;
  },
  async create(kind, parent, values) {
    const route = resource(kind);
    return (await teacherApi.post(route.create(parent), curriculumPayload(kind, values, parent, true))).data;
  },
  async update(kind, recordId, values) {
    resource(kind);
    return (await teacherApi.put(`/${kind}/${id(recordId)}`, curriculumPayload(kind, values, null, false))).data;
  },
  async remove(kind, recordId) {
    resource(kind);
    await teacherApi.delete(`/${kind}/${id(recordId)}`);
  },
};
export function curriculumError(error) {
  if (error.response?.status === 400) return 'Check the required fields and try again.';
  if (error.response?.status === 404) return 'The selected academic record no longer exists. Select it again.';
  if (error.response?.status === 409) return 'This conflicts with existing academic data. Check for duplicate names, codes or semester numbers, then refresh.';
  return errorMessage(error);
}
