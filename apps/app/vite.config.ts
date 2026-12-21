import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { standalone } from './standalone.ts';

export default defineConfig({
  plugins: [preact(), standalone()],
  // Relativ, damit die App auch aus einem Unterordner (GitHub Pages) und in Capacitor läuft.
  base: './',
  build: { target: 'es2022', sourcemap: true },
  server: { host: true },
});
