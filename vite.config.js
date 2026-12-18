import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { htmlPartials } from './build/html-partials.js';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [htmlPartials({ root })],
  server: { host: '0.0.0.0' },
  preview: { host: '0.0.0.0' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: [
        path.resolve(root, 'index.html'),
        path.resolve(root, 'datenschutz.html'),
      ],
    },
  },
});
