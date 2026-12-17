import { publicApi } from '../../services/api';

export function validId(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && BigInt(value) <= 9223372036854775807n;
}
const paths = {
  batches: () => '/batches',
  semesters: (id) => `/batches/${id}/semesters`,
  subjects: (id) => `/semesters/${id}/subjects`,
  classes: (id) => `/subjects/${id}/classes`,
  topics: (id) => `/classes/${id}/topics`,
};
export const studentApi = {
  async list(kind, parent, page = 0, signal) {
    if (!Object.hasOwn(paths, kind) || (kind !== 'batches' && !validId(parent))) throw new Error('Invalid curriculum address');
    if (!Number.isInteger(page) || page < 0 || page > 107374182) throw new Error('Invalid page');
    return (await publicApi.get(paths[kind](parent), { params: { page, size: 20 }, signal })).data;
  },
  async graph(id, signal) {
    if (!validId(id)) throw new Error('Invalid topic address');
    return (await publicApi.get(`/topics/${id}/graph`, { signal })).data;
  },
  async topic(id, signal) {
    if (!validId(id)) throw new Error('Invalid topic address');
    return (await publicApi.get(`/topics/${id}`, { signal })).data.topic;
  },
};
export function studentError(error) {
  if (error.response?.status === 404) return 'This academic content is no longer available. Choose another item or try again.';
  if (error.response?.status === 400) return 'This curriculum address is invalid. Return to batches and select the content again.';
  if ([401, 403].includes(error.response?.status)) return 'This public content is currently unavailable. No student login is required.';
  if (!error.response) return 'Unable to load content. Check your connection and try again.';
  return 'Content could not be loaded. Please try again.';
}
export function safeResourceUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
