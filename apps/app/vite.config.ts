import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import pkg from '../../package.json' with { type: 'json' };
import { offline } from './offline.ts';
import { standalone } from './standalone.ts';

/** In der Android-App ersetzen native Bausteine, was ein WebView nicht kann: Bluetooth, Ansagen, Zwischenablage, Teilen, Rezeptseiten, Statusleiste, Hintergrundbetrieb. */
const native = {
  find: /^\.{1,2}\/(bluetooth|speech|wakelock|share|incoming|systembars|notify)$/,
  replacement: `${fileURLToPath(new URL('./src/native', import.meta.url)).replaceAll('\\', '/')}/$1.ts`,
};

export default defineConfig(({ mode }) => ({
  plugins: mode === 'android' ? [offline(false)] : [offline(true), standalone()],
  resolve: { alias: mode === 'android' ? [native] : [] },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Relativ, damit die App auch aus einem Unterordner (GitHub Pages) und in Capacitor läuft.
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js für die 3D-Bilder wird erst geladen, wenn eins gebraucht wird.
    chunkSizeWarningLimit: 800,
    // Programmdateien heißen „app-…“, damit nur die echte Seite „index.html“ heißt. Nachgeladenes heißt „part-…“,
    // denn sw.js erwartet jede „app-…“-Datei in der Startseite.
    rolldownOptions: {
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames: 'assets/part-[name]-[hash].js',
        assetFileNames: (info) =>
          info.names.some((n) => n.endsWith('.css')) ? 'assets/app-[hash][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: { host: true },
}));
