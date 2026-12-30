import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';

// The black hole's sound is kept out of the repository until its makers allow it.
// Without the file the app is built without its player.
const sound = existsSync(new URL('./public/sound/perseus.m4a', import.meta.url));

export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_PERSEUS': JSON.stringify(sound ? 'here' : '') },
  build: { outDir: 'www', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 700 },
  server: { port: 5173, strictPort: true },
});
