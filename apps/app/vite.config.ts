import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { standalone } from './standalone.ts';

export default defineConfig({
  plugins: [preact(), standalone()],
  // Relativ, damit die App auch aus einem Unterordner (GitHub Pages) und in Capacitor läuft.
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
    // Programmdateien heißen „app-…“, damit nur die echte Seite „index.html“ heißt.
    rolldownOptions: {
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames: 'assets/app-[name]-[hash].js',
        assetFileNames: (info) =>
          info.names.some((n) => n.endsWith('.css')) ? 'assets/app-[hash][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: { host: true },
});
