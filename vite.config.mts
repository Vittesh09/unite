import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { outDir: 'www', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 700 },
  server: { port: 5173, strictPort: true },
});
