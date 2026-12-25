// Standbilder fuer Geraete ohne 3D: rendert je Handgriff der App ein Bild aus compact.glb in Chromium
// nach apps/app/src/assets/steps/<name>-still.webp. Aufruf siehe README.
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const HIER = dirname(fileURLToPath(import.meta.url)), P = process.env.MODELL_ORDNER || join(HIER, '..'), ZIEL = process.env.ZIEL || join(HIER, '../../../apps/app/src/assets/steps')
const N = process.env.BAU_NODE || process.cwd(), r1 = createRequire(N + '/x.js'), sharp = r1('sharp'); let pw; try { pw = r1('playwright') } catch { pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright') }

/** Hoehe in Pixeln: In der App rund 200 hoch, also scharf bis zur doppelten Dichte. */
const HOCH = 420, BREITE_MAX = 640
const OBEN = { pos: [.1, 1.04, .5], ziel: [0, .15, .03] }, VORN = { pos: [.27, .8, .98], ziel: [0, .18, 0] }, FELD = { pos: [0, .56, .62], ziel: [0, .1, .07] }
/** still: Stelle im Clip, 0 bis 1. Tasten leuchten. */
const SZENEN = {
  'lid-on': { clip: 'deckel_aufsetzen', ...VORN, still: .5 },
  'lid-off': { clip: 'deckel_abnehmen', ...VORN, still: .5 },
  'cup-off': { clip: 'messbecher_abnehmen', ...VORN, still: .5 },
  basket: { clip: 'kocheinsatz_einsetzen', ...VORN, still: .5 },
  steamer: { clip: 'dampfgaren', pos: [.4, .6, 1.5], ziel: [0, .235, 0], still: .5 },
  add: { clip: 'gemuese_einfuellen', ...VORN, still: .45 },
  whisk: { clip: 'ruehraufsatz_aufstecken', ...VORN, still: .45 },
  saute: { clip: 'anbraten', ...OBEN, durchsicht: true },
  stir: { clip: 'ruehren', ...OBEN, durchsicht: true },
  blades: { clip: 'messer_rechtslauf', ...OBEN, durchsicht: true },
  pour: { clip: 'umfuellen', pos: [.3, .66, 1.72], ziel: [.08, .19, .02], still: .62 },
  start: { taste: 'start_stop', ...FELD },
  turbo: { taste: 'turbo', ...FELD }
}
const TYP = { html: 'text/html', js: 'text/javascript', glb: 'model/gltf-binary' }
const srv = createServer(async (q, a) => { try { const f = normalize(join(P, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'))); if (!f.startsWith(P)) throw 0; a.setHeader('content-type', TYP[f.split('.').pop()] ?? 'application/octet-stream'); a.end(await readFile(f)) } catch { a.statusCode = 404; a.end() } }).listen(0, '127.0.0.1'); await new Promise((f) => srv.once('listening', f))
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
await mkdir(ZIEL, { recursive: true })
const nur = process.argv.slice(2), alle = Object.entries(SZENEN).filter(([n]) => !nur.length || nur.includes(n)); let summe = 0; const log = []

async function arbeiter() {
  const p = await b.newPage({ viewport: { width: 960, height: 720 } }); p.on('pageerror', (e) => log.push(e.message)); await p.addInitScript(() => { globalThis.HANDBETRIEB = true })
  await p.goto(`http://127.0.0.1:${srv.address().port}/preview/`); await p.waitForFunction(() => document.body.dataset.fertig, null, { timeout: 60000 })
  await p.addStyleTag({ content: 'aside,#info{display:none!important}html,body{background:transparent!important}body{grid-template-columns:1fr!important;grid-template-rows:1fr!important}' }); await p.waitForTimeout(300)
  for (let x; (x = alle.shift());) {
    const [name, s] = x
    const dauer = await p.evaluate((s) => {
      const g = V.bereit(); V.beendeSchritt(g); g.ein(true); g.durchsicht(s.durchsicht ? .16 : 1)
      for (const k of ['netzkabel', 'netzstecker', 'kabelaufwicklung']) g.sichtbar(k, false) // ein loser Stecker wuerde nur verwirren
      V.szene.traverse((o) => { if (o.isDirectionalLight) o.position.set(-.35, 1.8, .7); if (o.material?.type === 'ShadowMaterial') o.material.opacity = .2 })
      V.steuer.enableDamping = false; V.kamera.position.set(...s.pos); V.steuer.target.set(...s.ziel); V.kamera.fov = 26; V.kamera.updateProjectionMatrix(); V.steuer.update()
      return s.taste ? 0 : g.clips[s.clip].duration
    }, s)
    const roh = Buffer.from((await p.evaluate(([c, t, taste]) => { const g = V.bereit(); if (taste) g.leuchte(taste, 1); else g.zeige(c, t); V.bild(); const url = document.getElementById('c').toDataURL('image/png'); if (taste) g.leuchte(taste, 0); return url }, [s.clip, dauer * (s.still ?? 0), s.taste])).split(',')[1], 'base64')
    const bild = await sharp(roh).trim({ background: '#0000', threshold: 12 }).resize({ width: BREITE_MAX, height: HOCH, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, alphaQuality: 80, effort: 6 }).toBuffer()
    await writeFile(join(ZIEL, `${name}-still.webp`), bild); summe += bild.length
    console.log(name.padEnd(8), `${(bild.length / 1024).toFixed(0)} KB`)
  }
}
await Promise.all([arbeiter(), arbeiter(), arbeiter()])
await b.close(); srv.close(); console.log(`zusammen ${(summe / 1024).toFixed(0)} KB`, log.length ? log : 'ohne Fehler')
