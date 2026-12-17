// Used by Vite at build time and by both Axios clients at runtime.
export function apiBase(value, production) {
  const base = value || '/api';
  const invalid = () => { throw new Error('Invalid VITE_API_BASE_URL: use an absolute path or HTTPS API URL (HTTP only for local testing in production builds).'); };
  if (/\s|\\|[?#]/.test(base) || !/^(?:\/(?!\/)|https?:\/\/[^/])/.test(base)) invalid();
  const url = new URL(base, 'https://example.invalid');
  if (url.username || url.password || (production && url.protocol === 'http:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) invalid();
  return base;
}
