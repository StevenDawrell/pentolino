import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { cspMeta } from './offline.ts';

/**
 * Erzeugt zusätzlich `dist/pentolino.html`: eine einzelne Datei mit eingebettetem
 * JS, CSS, Bildern und (lateinischen) Schriften. Die lässt sich per Doppelklick öffnen –
 * Browser blockieren unter `file://` sonst das Nachladen von Modulen (CORS).
 * Die normale `index.html` bleibt für die Web-App unverändert.
 */
export function standalone(fileName = 'pentolino.html'): Plugin {
  return {
    name: 'pentolino-standalone',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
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
      for (const m of String(html.source).matchAll(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/g)) {
        const chunk = m[1] ? bundle[m[1]] : undefined;
        if (chunk && chunk.type === 'chunk') {
          const code = chunk.code.replace(/\/\/# sourceMappingURL=.*$/m, '')
            // Bilder zu den Kochschritten: Neben einer einzelnen Datei liegt kein Ordner, aus dem sie kommen könnten.
            .replace(/new URL\((["'`])([^"'`]+\.webp)\1,import\.meta\.url\)\.href/g, (_all, _q, name: string) => {
              const data = assetData(`assets/${name}`);
              if (!data) throw new Error(`Bild fehlt in der Einzeldatei: ${name}`);
              return `"data:image/webp;base64,${Buffer.from(data as Uint8Array).toString('base64')}"`;
            }).replace(/<\/script/gi, '<\\/script');
          if (/["'`][^"'`]*\.webp["'`],\s*import\.meta\.url/.test(code)) throw new Error('Einzeldatei: Ein Bild ist nicht eingebettet.');
          hashes.push(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);
          scripts.push(`<script type="module">${code}</script>`);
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
  };
}
