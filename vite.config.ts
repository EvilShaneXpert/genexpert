import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';

// Everything is inlined into one index.html so the app opens by double-clicking
// it. Served as ES modules from separate files, file:// would be blocked by CORS
// and the app would need a local web server just to start.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: { cssCodeSplit: false, assetsInlineLimit: 100_000_000 },
});
