// Kontrollbilder: laedt preview/ in Chromium (Playwright) und schreibt renders/*.webp aus den ausgelieferten GLBs.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const N = process.env.BAU_NODE || process.cwd(), r1 = createRequire(N + '/x.js'), sharp = r1('sharp'); let pw; try { pw = r1('playwright') } catch { pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright') }
const P = join(dirname(fileURLToPath(import.meta.url)), '..'), TYP = { html: 'text/html', js: 'text/javascript', glb: 'model/gltf-binary' }
const srv = createServer(async (q, a) => { try { const f = normalize(join(P, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'))); if (!f.startsWith(P)) throw 0; a.setHeader('content-type', TYP[f.split('.').pop()] ?? 'application/octet-stream'); a.end(await readFile(f)) } catch { a.statusCode = 404; a.end() } }).listen(0, '127.0.0.1'); await new Promise((f) => srv.once('listening', f))
const BILDER = [
  ['vorn', { blick: 'vorn' }], ['dreiviertel', { blick: 'dreiviertel' }], ['hinten', { blick: 'hinten' }],
  ['bedienfeld', { kam: [[0, .4, .42], [0, .075, .125]], leuchte: ['start_stop'] }],
  ['explosion', { kam: [[.5, .66, 2.15], [-.02, .335, 0]], clip: ['explosionsansicht', 4], hoch: true }],
  ['zubehoer', { kam: [[0, .92, 1.5], [.035, .03, .1]], clip: ['zubehoer_ansicht', .5] }]
]
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 1400, height: 1050 } }); const log = []
p.on('console', (m) => m.type() === 'error' && log.push(m.text())); p.on('pageerror', (e) => log.push(e.message)); await p.addInitScript(() => { globalThis.HANDBETRIEB = true }); await p.goto(`http://127.0.0.1:${srv.address().port}/preview/`); await p.waitForFunction(() => document.body.dataset.fertig)
await p.addStyleTag({ content: 'aside,#info{display:none!important}body{grid-template-columns:1fr!important;grid-template-rows:1fr!important;background:#e9e6e0!important}' })
let summe = 0
for (const [name, s] of BILDER) {
  await p.setViewportSize(s.hoch ? { width: 1050, height: 1400 } : { width: 1400, height: 1050 }); await p.waitForTimeout(400)
  await p.evaluate((s) => { V.steuer.enableDamping = false; geraet.ruhelage(); if (s.clip) geraet.zeige(...s.clip); if (s.blick) V.blicke(s.blick); if (s.kam) { V.kamera.position.set(...s.kam[0]); V.steuer.target.set(...s.kam[1]) } V.kamera.fov = 26; V.kamera.updateProjectionMatrix(); for (const t of s.leuchte ?? []) geraet.leuchte(t, 1); V.bild(); V.bild() }, s)
  const i = await sharp(await p.screenshot()).webp({ quality: 84, effort: 6 }).toFile(join(P, 'renders', `${name}.webp`)); summe += i.size; await p.evaluate((l) => l.forEach((t) => geraet.leuchte(t, 0)), s.leuchte ?? [])
}
await b.close(); srv.close(); console.log(`${BILDER.length} Bilder, ${(summe / 1024).toFixed(0)} KB`, log.length ? log : 'keine Konsolenfehler')
