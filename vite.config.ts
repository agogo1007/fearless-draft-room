import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' keeps the built bundle portable: it runs from GitHub Pages,
// a subdirectory on any static host, or a USB stick at an event booth.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
