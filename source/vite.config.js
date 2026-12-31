import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 5179, strictPort: true },
  build: { target: 'chrome120', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});
