import axios from 'axios';

import { apiBase } from './apiBase.js';

const base = apiBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.PROD);
const options = { baseURL: new URL(base, window.location.origin).href.replace(/\/$/, ''), timeout: 15000, withCredentials: false };
// Public requests intentionally never attach teacher credentials.
export const publicApi = axios.create(options);
export const teacherApi = axios.create(options);
let accessToken = null;
let onUnauthorized = () => {};
export function configureSession(token, callback = onUnauthorized) {
  accessToken = token;
  onUnauthorized = callback;
}
teacherApi.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) config.headers.Authorization = `Bearer ${accessToken}`;
  config.sessionToken = config.headers.Authorization?.replace(/^Bearer /, '') || null;
  return config;
});
teacherApi.interceptors.response.use((response) => response, (error) => {
  // A late failure from an older request must not log out a newer login.
  if (error.response?.status === 401 && accessToken && error.config?.sessionToken === accessToken) onUnauthorized();
  return Promise.reject(error);
});
export function errorMessage(error) {
  if (error.response?.status === 401) return 'Your teacher ID or password is incorrect, or your session has expired.';
  if (error.response?.status === 403) return 'You do not have access to this resource.';
  if (error.response?.status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (!error.response) return 'Unable to connect. Check your connection and try again.';
  return 'The request could not be completed. Please try again.';
}
