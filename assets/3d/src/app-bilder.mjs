// Standbilder fuer Geraete ohne 3D: laesst die App selbst jede ihrer Szenen zeichnen (apps/app/src/stage-gl.ts) und legt sie
// als apps/app/src/assets/steps/<name>-still.webp ab. So zeigen Standbild und 3D immer dasselbe.
// Braucht Chrome mit Grafikchip, denn mit dem Prozessor zeichnet die App kein 3D. Aufruf siehe README.
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const HIER = dirname(fileURLToPath(import.meta.url)), REPO = join(HIER, '../../..'), APP = join(REPO, 'apps/app'), ZIEL = process.env.ZIEL || join(APP, 'src/assets/steps')
const laden = (ordner, name) => import(pathToFileURL(createRequire(join(ordner, 'x.js')).resolve(name)).href).then((m) => m.default?.chromium || m.default?.createServer ? m.default : m)
const pw = await laden(process.env.BAU_NODE || REPO, process.env.PLAYWRIGHT || 'playwright'), vite = await laden(APP, 'vite')

/** In der App hoechstens rund 200 Pixel hoch, also scharf bis zur doppelten Dichte. */
const BREIT = 620, HOCH = 420
const server = await vite.createServer({ root: APP, logLevel: 'error', optimizeDeps: { entries: ['src/stage-gl.ts'] }, server: { host: '127.0.0.1', port: 0, hmr: false } }); await server.listen()
const b = await pw.chromium.launch({ channel: process.env.CHROME || 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.error(e.message))
  // Eine leere Seite desselben Servers, damit nur die Buehne laeuft und nicht die ganze App.
  await p.route('**/leer', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' })); await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/leer`)
  const alle = await p.evaluate(async ([model, w, h]) => {
    const { createStage } = await import('/src/stage-gl.ts'), { SCENES } = await import('/src/scene.ts')
    const s = (globalThis.S = await createStage(await (await fetch(model)).arrayBuffer(), () => {}))
    document.body.append(s.el); s.el.style.cssText = `width:${w}px;height:${h}px`; s.el.firstChild.style.cssText = 'display:block;width:100%;height:100%'; s.resize()
    return [...SCENES, 'pair']
  }, [`/@fs/${join(REPO, 'assets/3d/models/compact-lite.glb').replaceAll('\\', '/')}`, BREIT, HOCH])
  await mkdir(ZIEL, { recursive: true })
  const nur = process.argv.slice(2); let summe = 0
  for (const scene of alle.filter((n) => !nur.length || nur.includes(n))) {
    const url = await p.evaluate(async (scene) => {
      S.leave(); S.show({ kind: 'scene', scene, program: /^(start|speed)$/.test(scene) ? { temperatur: 100, zeit: '15:00', tempo: 1 } : undefined }, true)
      const c = S.el.firstChild, k = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }), x = k.getContext('2d'); x.drawImage(c, 0, 0)
      // Leeren Rand abschneiden
      const { data } = x.getImageData(0, 0, k.width, k.height); let [l, o, r, u] = [k.width, k.height, 0, 0]
      for (let i = 3, n = 0; i < data.length; i += 4, n++) if (data[i] > 12) { const a = n % k.width, z = (n / k.width) | 0; l = Math.min(l, a); r = Math.max(r, a); o = Math.min(o, z); u = Math.max(u, z) }
      const aus = Object.assign(document.createElement('canvas'), { width: r - l + 1, height: u - o + 1 }); aus.getContext('2d').drawImage(k, -l, -o)
      return aus.toDataURL('image/webp', 0.8)
    }, scene)
    const bild = Buffer.from(url.split(',')[1], 'base64'); summe += bild.length
    await writeFile(join(ZIEL, `${scene}-still.webp`), bild); console.log(scene.padEnd(14), `${(bild.length / 1024).toFixed(0)} KB`)
  }
  console.log(`zusammen ${(summe / 1024).toFixed(0)} KB`)
} finally { await b.close(); await server.close() }
