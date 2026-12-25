import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { cspMeta } from './offline.ts';

/**
 * Erzeugt zusätzlich `dist/pentolino.html`: eine einzelne Datei mit eingebettetem
 * JS, CSS, Bildern, 3D-Modell und (lateinischen) Schriften. Die lässt sich per Doppelklick öffnen –
 * Browser blockieren unter `file://` sonst das Nachladen von Modulen (CORS).
 * Die normale `index.html` bleibt für die Web-App unverändert.
 */
export function standalone(fileName = 'pentolino.html'): Plugin {
  return {
    name: 'pentolino-standalone',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      // Erst danach stehen im Programm keine Platzhalter von Vite mehr.
      order: 'post',
      handler(_opts, bundle) {
        const html = bundle['index.html'];
        if (!html || html.type !== 'asset') return;
        let out = String(html.source);

        const assetData = (name: string): Uint8Array | string | undefined => {
          const a = bundle[name];
          return a && a.type === 'asset' ? a.source : undefined;
        };

        // Schriften: nur latin/latin-ext und nur woff2 einbetten, Rest weglassen.
        const inlineFonts = (css: string): string =>
          css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
            const m = /url\(\s*["']?\.?\/?(?:assets\/)?([^"')]+\.woff2)["']?\s*\)/.exec(block);
            const file = m?.[1];
            if (!file || !/-latin(-ext)?-/.test(file)) return '';
            const data = assetData(`assets/${file}`);
            if (!data) return '';
            const b64 = Buffer.from(data as Uint8Array).toString('base64');
            return block.replace(/src:[^;}]*/, `src:url(data:font/woff2;base64,${b64}) format("woff2")`);
          });

        out = out.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g, (tag, name: string) => {
          const css = assetData(name);
          return css === undefined ? tag : `<style>${inlineFonts(String(css))}</style>`;
        });

        // Modul-Skripte aus dem <head> entfernen und eingebettet ans Body-Ende setzen.
        out = out.replace(/<script type="module"[^>]*src="\.\/assets\/[^"]+\.js"[^>]*><\/script>/g, '');
        const scripts: string[] = [];
        const hashes: string[] = [];
        const add = (code: string) => {
          const safe = code.replace(/<\/script/gi, '<\\/script');
          hashes.push(`'sha256-${createHash('sha256').update(safe).digest('base64')}'`);
          scripts.push(`<script type="module">${safe}</script>`);
        };
        /** Bilder und das 3D-Modell: Neben einer einzelnen Datei liegt kein Ordner, aus dem sie kommen könnten. */
        const inlineAssets = (code: string): string =>
          code.replace(/new URL\((["'`])([^"'`]+\.(webp|glb))\1,import\.meta\.url\)\.href/g, (_all, _q, name: string, ext: string) => {
            const data = assetData(`assets/${name}`);
            if (!data) throw new Error(`Fehlt in der Einzeldatei: ${name}`);
            return `"data:${ext === 'glb' ? 'model/gltf-binary' : 'image/webp'};base64,${Buffer.from(data as Uint8Array).toString('base64')}"`;
          });
        /** Nachgeladene Teile kommen als eigenes Skript davor und melden sich an, statt über das Netz geholt zu werden. */
        const parts = new Set<string>();
        const inlineParts = (code: string): string =>
          code.replace(/import\((["'`])\.\/(part-[^"'`]+\.js)\1\)/g, (_all, _q, name: string) => {
            const chunk = bundle[`assets/${name}`];
            if (chunk?.type !== 'chunk' || chunk.imports.length || chunk.dynamicImports.length) throw new Error(`Einzeldatei: ${name} lässt sich nicht einbetten.`);
            if (!parts.has(name)) {
              parts.add(name);
              const body = chunk.code.replace(/\/\/# sourceMappingURL=.*$/m, '');
              const wrapped = body.replace(/export\s*\{([^}]*)\};?\s*$/, (_e, list: string) =>
                `(globalThis.pentolinoParts??={})[${JSON.stringify(name)}]={${list.split(',').map((x) => x.trim().split(/\s+as\s+/)).map(([own, as]) => `${JSON.stringify(as ?? own)}:${own}`).join(',')}};`);
              if (wrapped === body) throw new Error(`Einzeldatei: ${name} hat keine Ausfuhr.`);
              add(wrapped);
            }
            return `Promise.resolve(globalThis.pentolinoParts[${JSON.stringify(name)}])`;
          });
        for (const m of String(html.source).matchAll(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/g)) {
          const chunk = m[1] ? bundle[m[1]] : undefined;
          if (chunk && chunk.type === 'chunk') {
            const code = inlineParts(inlineAssets(chunk.code.replace(/\/\/# sourceMappingURL=.*$/m, '')));
            if (/\.(?:webp|glb)["'`],\s*import\.meta\.url/.test(code) || /import\(["'`]\.\/|__VITE_/.test(code)) throw new Error('Einzeldatei: Etwas ist nicht eingebettet.');
            add(code);
          }
        }
        out = out
          .replace(/<link rel="modulepreload"[^>]*>/g, '')
          .replace(/<link rel="(?:manifest|apple-touch-icon|canonical)"[^>]*>/g, '')
          .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, () => cspMeta(hashes.join(' ')))
          .replace('href="icon.svg"', () => `href="data:image/svg+xml;base64,${readFileSync(new URL('public/icon.svg', import.meta.url)).toString('base64')}"`)
          // Als Funktion: Im Programmtext vorkommende `$&` oder `$'` würden sonst ersetzt.
          .replace('</body>', () => `${scripts.join('\n')}\n</body>`);

        this.emitFile({ type: 'asset', fileName, source: out });
      },
    },
  };
}
