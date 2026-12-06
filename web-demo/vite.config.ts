import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = fileURLToPath(new URL('..', import.meta.url));

// Builds the extension dashboard as a plain web page at tabstyr.com/dashboard/ for outside testing tools.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/dashboard/',
  publicDir: `${root}public`,
  plugins: [vue()],
  resolve: {
    alias: {
      'wxt/browser': fileURLToPath(new URL('browser.ts', import.meta.url)),
      '@': root,
    },
  },
  build: {
    target: 'es2022',
    outDir: `${root}landing/public/dashboard`,
    emptyOutDir: true,
  },
});
