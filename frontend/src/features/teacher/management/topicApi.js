import { teacherApi } from '../../../services/api';
import { validId, safeResourceUrl } from '../../student/studentApi';
function id(value) { if (!validId(String(value))) throw new Error('Invalid topic ID'); return String(value); }
function numericId(value) { const number = Number(id(value)); if (!Number.isSafeInteger(number)) throw new Error('ID exceeds the supported write format.'); return number; }
export function topicPayload(values, classId) {
  const topicName = values.topicName?.trim();
  if (!topicName || topicName.length > 200 || (values.description || '').length > 20000) throw new Error('Check topic name and description.');
  const resource = value => { if (!value?.trim()) return null; const url = safeResourceUrl(value); if (!url || url.length > 2048) throw new Error('Use a valid HTTP or HTTPS resource URL without credentials.'); return url; };
  const prerequisites = [...new Set(values.prerequisiteTopicIds || [])];
  if (prerequisites.length > 100) throw new Error('A topic supports at most 100 direct prerequisites.');
  return { topicName, description:values.description || '', lectureUrl:resource(values.lectureUrl), notesUrl:resource(values.notesUrl), prerequisiteTopicIds:prerequisites.map(numericId), ...(classId ? { classId:numericId(classId) } : {}) };
}
export const topicApi = {
  async detail(topicId, signal) { return (await teacherApi.get(`/topics/${id(topicId)}`, { signal })).data; },
  async save(topicId, classId, values) { const payload = topicPayload(values, topicId ? null : classId); return (await (topicId ? teacherApi.put(`/topics/${id(topicId)}`, payload) : teacherApi.post('/topics', payload))).data; },
  async remove(topicId) { await teacherApi.delete(`/topics/${id(topicId)}`); },
};
export function topicError(error) {
  if (error.response?.status === 409) return 'This change conflicts with the prerequisite graph. A topic cannot depend on itself or form a cycle.';
  if (error.response?.status === 403) return 'You can only change topics in your own curriculum.';
  if (error.response?.status === 400) return 'Check the topic fields and prerequisite selection.';
  if (error.response?.status === 404) return 'This topic or class is no longer available. Refresh the curriculum.';
  return 'Unable to save this change. Check the fields and connection, then try again.';
}
