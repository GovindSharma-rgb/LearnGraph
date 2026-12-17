import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { apiBase } from './src/services/apiBase.js';
import { canonicalLocalOrigin } from './devCanonicalOrigin';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (command === 'build') apiBase(env.VITE_API_BASE_URL, true);
  return { plugins: [canonicalLocalOrigin(), react(), tailwindcss()], server: {
    proxy: { '/api': { target: 'http://127.0.0.1:8081', changeOrigin: true } },
  } };
});
