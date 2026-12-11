/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  // A relative base makes every built asset URL relative to the page itself, so the
  // same build works at a domain root (npm run dev) and under a sub-path such as
  // GitHub Pages' /milasi/, with no env var to set. Vite only honours a relative
  // base for `build`; dev must stay at '/'.
  base: command === 'build' ? './' : '/',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  test: {
    globals: true,
    environment: 'node',
    reporters: ['verbose'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.wt-mutation-*/**'],
  },
}));
