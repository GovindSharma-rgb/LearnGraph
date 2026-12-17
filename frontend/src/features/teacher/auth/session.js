import { configureSession, publicApi, teacherApi } from '../../../services/api';

let state = { status: 'anonymous', teacher: null };
const listeners = new Set();
let generation = 0;
let pending = null;
let expirationTimer = null;
function publish(next) { state = next; listeners.forEach((listener) => listener()); }
export const getSession = () => state;
export function subscribeSession(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function logout() {
  generation += 1;
  pending?.abort();
  pending = null;
  clearTimeout(expirationTimer);
  configureSession(null);
  publish({ status: 'anonymous', teacher: null });
}
configureSession(null, logout);
export async function login(credentials) {
  logout();
  const attempt = generation;
  const controller = new AbortController();
  pending = controller;
  publish({ status: 'authenticating', teacher: null });
  try {
    const { data } = await publicApi.post('/auth/teacher/login', credentials, { signal: controller.signal });
    if (typeof data.accessToken !== 'string' || data.tokenType !== 'Bearer' || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0 || data.expiresIn > 3600) {
      throw new Error('Invalid login response');
    }
    const expiresAt = Date.now() + data.expiresIn * 1000;
    // Do not trust token presence or client-decoded claims to unlock teacher routes.
    const { data: teacher } = await teacherApi.get('/auth/teacher/me', {
      signal: controller.signal, headers: { Authorization: `Bearer ${data.accessToken}` },
    });
    if (teacher.role !== 'TEACHER' || typeof teacher.teacherId !== 'string' || !/^[1-9]\d*$/.test(teacher.teacherId)) throw new Error('Invalid teacher response');
    if (attempt !== generation || controller.signal.aborted) return false;
    if (Date.now() >= expiresAt) throw new Error('Session expired during verification');
    configureSession(data.accessToken);
    publish({ status: 'authenticated', teacher });
    expirationTimer = setTimeout(logout, expiresAt - Date.now());
    return true;
  } catch (error) {
    if (attempt !== generation || controller.signal.aborted) return false;
    configureSession(null);
    publish({ status: 'anonymous', teacher: null });
    throw error;
  } finally {
    if (attempt === generation) pending = null;
  }
}
