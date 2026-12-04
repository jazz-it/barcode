import { defineConfig } from 'vite';

export default defineConfig({
  // Relativne putanje omogućuju rad i na GitHub Pages projektu (/naziv-repozitorija/).
  base: './',
  server: { host: '0.0.0.0' },
  preview: { host: '0.0.0.0' },
  build: {
    target: 'es2022',
    sourcemap: true
  }
});
