import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Nur das eigene Programm darf laufen. WebSockets bleiben offen, denn der lokale Server steht im Heimnetz. */
export const csp = (script: string) => [
  "default-src 'none'", `script-src ${script}`, "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data:",
  "manifest-src 'self'", "worker-src 'self'", "connect-src 'self' ws: wss:", "base-uri 'none'", "form-action 'none'",
].join('; ');
export const cspMeta = (script: string) => `<meta http-equiv="Content-Security-Policy" content="${csp(script)}" />`;

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

/**
 * Erzeugt `sw.js` mit der vollständigen Dateiliste, damit die App schon nach dem ersten
 * Öffnen ohne Netz läuft, und setzt die Content-Security-Policy in `index.html`.
 * `web`: legt auch die Bilder dazu, die Android beim Installieren zeigt (aus docs/media).
 */
export function offline(web: boolean): Plugin {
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
        // Auch ein geändertes Symbol oder Manifest ist eine neue Version, sonst käme es nie an.
        const hash = createHash('sha256').update(page + files.join()).update(read('sw.js'));
        for (const f of statics) hash.update(read(`public/${f}`));
        const version = hash.digest('hex').slice(0, 12);
        const source = read('sw.js').toString()
          .replace('__FILES__;', () => `${JSON.stringify(files)};`)
          .replace("-__VERSION__'", () => `-${version}'`);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
        if (!web) return;
        const { screenshots } = JSON.parse(read('public/manifest.webmanifest').toString()) as { screenshots: { src: string }[] };
        for (const { src } of screenshots) this.emitFile({ type: 'asset', fileName: src, source: read(`../../docs/media/${src.split('/').pop()}`) });
      },
    },
  };
}
