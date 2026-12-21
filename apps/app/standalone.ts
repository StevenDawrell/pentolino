import type { Plugin } from 'vite';

/**
 * Erzeugt zusätzlich `dist/pentolino.html`: eine einzelne Datei mit eingebettetem
 * JS, CSS und (lateinischen) Schriften. Die lässt sich per Doppelklick öffnen –
 * Browser blockieren unter `file://` sonst das Nachladen von Modulen (CORS).
 * Die normale `index.html` bleibt für Server, GitHub Pages und PWA unverändert.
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
      for (const m of String(html.source).matchAll(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/g)) {
        const chunk = m[1] ? bundle[m[1]] : undefined;
        if (chunk && chunk.type === 'chunk') {
          const code = chunk.code.replace(/\/\/# sourceMappingURL=.*$/m, '').replace(/<\/script/gi, '<\\/script');
          scripts.push(`<script type="module">${code}</script>`);
        }
      }
      out = out
        .replace(/<link rel="modulepreload"[^>]*>/g, '')
        .replace(/<link rel="manifest"[^>]*>/g, '')
        .replace('</body>', `${scripts.join('\n')}\n</body>`);

      this.emitFile({ type: 'asset', fileName, source: out });
    },
  };
}
