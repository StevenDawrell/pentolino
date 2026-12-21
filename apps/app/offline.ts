import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Nur das eigene Programm darf laufen. WebSockets bleiben offen, denn der lokale Server steht im Heimnetz. */
export const csp = (script: string) => [
  "default-src 'none'", `script-src ${script}`, "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data:",
  "manifest-src 'self'", "worker-src 'self'", "connect-src 'self' ws: wss:", "base-uri 'none'", "form-action 'none'",
].join('; ');
export const cspMeta = (script: string) => `<meta http-equiv="Content-Security-Policy" content="${csp(script)}" />`;

/**
 * Erzeugt `sw.js` mit der vollständigen Dateiliste, damit die App schon nach dem ersten
 * Öffnen ohne Netz läuft, und setzt die Content-Security-Policy in `index.html`.
 */
export function offline(): Plugin {
  return {
    name: 'pentolino-offline',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', (m) => `${m}\n    ${cspMeta("'self'")}`),
    generateBundle: {
      order: 'post',
      handler(_opts, bundle) {
        // Schriften nur lateinisch vorhalten; andere holt der Browser bei Bedarf.
        const built = Object.keys(bundle).filter((f) => !/\.(map|woff|html)$/.test(f) && (!f.endsWith('.woff2') || /-latin(-ext)?-/.test(f)));
        const statics = readdirSync(new URL('public', import.meta.url));
        const files = ['./', ...[...built, ...statics].sort().map((f) => `./${f}`)];
        const html = bundle['index.html'];
        const page = html?.type === 'asset' ? String(html.source) : '';
        const version = createHash('sha256').update(page + files.join()).digest('hex').slice(0, 12);
        const source = readFileSync(new URL('sw.js', import.meta.url), 'utf8')
          .replace('__FILES__;', () => `${JSON.stringify(files)};`)
          .replace("-__VERSION__'", () => `-${version}'`);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
