import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    watch: { ignored: ['**/export/**', '**/stills/**', '**/music/**'] },
  },
  build: {
    target: 'es2022',
  },
});
