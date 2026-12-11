import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    // Route /api/* to the main dev server (npm run dev at the repo root) so
    // the console talks to the real local DB instead of falling back to
    // seed data. On Vercel this proxying is done by vercel.json rewrites.
    proxy: {
      '/api': {
        target: process.env.ADMIN_API_TARGET || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
}));
