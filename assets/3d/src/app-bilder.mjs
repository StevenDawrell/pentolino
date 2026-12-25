// Bewegte Bilder fuer die Kochschritte der App: rendert Szenen aus compact.glb in Chromium und schreibt je Szene
// <name>.webp (Animation) und <name>-still.webp (Standbild) nach apps/app/src/assets/steps. Aufruf siehe README.
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const HIER = dirname(fileURLToPath(import.meta.url)), P = process.env.MODELL_ORDNER || join(HIER, '..'), ZIEL = process.env.ZIEL || join(HIER, '../../../apps/app/src/assets/steps')
const N = process.env.BAU_NODE || process.cwd(), r1 = createRequire(N + '/x.js'), sharp = r1('sharp'); let pw; try { pw = r1('playwright') } catch { pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright') }

/** Hoehe in Pixeln: In der App rund 210 hoch, also scharf bis zur doppelten Dichte. */
const HOCH = 420, BREITE_MAX = 640, MS = 100
const OBEN = { pos: [.1, 1.04, .5], ziel: [0, .15, .03] }, VORN = { pos: [.27, .8, .98], ziel: [0, .18, 0] }, FELD = { pos: [0, .56, .62], ziel: [0, .1, .07] }
/** von/bis: Ausschnitt des Clips in s. halt: So lange (ms) bleibt das letzte Bild stehen. still: Stelle fuer das Standbild, sonst das Ende. */
const SZENEN = {
  'lid-on': { clip: 'deckel_aufsetzen', ...VORN, halt: 1600, still: .5 },
  'lid-off': { clip: 'deckel_abnehmen', ...VORN, halt: 1600, still: .5 },
  'cup-off': { clip: 'messbecher_abnehmen', ...VORN, halt: 1600, still: .5 },
  basket: { clip: 'kocheinsatz_einsetzen', ...VORN, halt: 1600, still: .5 },
  steamer: { clip: 'dampfgaren', pos: [.4, .6, 1.5], ziel: [0, .235, 0], still: .5 },
  add: { clip: 'gemuese_einfuellen', ...VORN, halt: 1200, still: .45 },
  whisk: { clip: 'ruehraufsatz_aufstecken', ...VORN, halt: 1600, still: .45 },
  saute: { clip: 'anbraten', ...OBEN, durchsicht: true },
  stir: { clip: 'ruehren', ...OBEN, durchsicht: true },
  blades: { clip: 'messer_rechtslauf', ...OBEN, durchsicht: true },
  pour: { clip: 'umfuellen', pos: [.3, .66, 1.72], ziel: [.08, .19, .02], halt: 1200, still: .62, raffung: 2.2 },
  // Tasten, die am Geraet gedrueckt werden muessen, leuchten im Takt.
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
      return s.taste ? 1.2 : g.clips[s.clip].duration
    }, s)
    const foto = async (sek) => Buffer.from((await p.evaluate(([c, t, taste]) => { const g = V.bereit(); if (taste) g.leuchte(taste, .5 - .5 * Math.cos(t / 1.2 * 2 * Math.PI)); else g.zeige(c, t); V.bild(); return document.getElementById('c').toDataURL('image/png') }, [s.clip, sek, s.taste])).split(',')[1], 'base64')
    const schleife = !s.halt, anzahl = Math.max(8, Math.round(dauer * 1000 / MS / (s.raffung ?? (dauer > 3 && s.halt ? 1.6 : 1)))), roh = []
    for (let i = 0; i < anzahl; i++) roh.push(await foto(dauer * i / (schleife ? anzahl : anzahl - 1)))
    roh.push(await foto(dauer * (s.still ?? (s.taste ? .5 : 0)))); if (s.taste) await foto(0)
    // Gemeinsamer Ausschnitt aller Bilder, damit das Geraet so gross wie moeglich ist
    const rand = await Promise.all(roh.map(async (r) => { const { info } = await sharp(r).trim({ background: '#0000', threshold: 12 }).toBuffer({ resolveWithObject: true }); return [-info.trimOffsetLeft, -info.trimOffsetTop, -info.trimOffsetLeft + info.width, -info.trimOffsetTop + info.height] }))
    const [l, o] = [0, 1].map((k) => Math.min(...rand.map((r) => r[k]))), [r, u] = [2, 3].map((k) => Math.max(...rand.map((x) => x[k]))), faktor = Math.min(1, HOCH / (u - o), BREITE_MAX / (r - l))
    const klein = (x) => sharp(x).extract({ left: l, top: o, width: r - l, height: u - o }).resize(Math.round((r - l) * faktor), Math.round((u - o) * faktor))
    const still = await klein(roh.pop()).webp({ quality: 78, alphaQuality: 80, effort: 6 }).toBuffer()
    const bilder = await Promise.all(roh.map((x) => klein(x).png().toBuffer()))
    const delay = bilder.map((_, i) => (s.halt && i === bilder.length - 1 ? s.halt : MS))
    const lauf = await sharp(bilder, { join: { animated: true } }).webp({ quality: 55, alphaQuality: 60, effort: 5, loop: 0, delay, mixed: true, minSize: true }).toBuffer()
    await writeFile(join(ZIEL, `${name}.webp`), lauf); await writeFile(join(ZIEL, `${name}-still.webp`), still); summe += lauf.length + still.length
    console.log(name.padEnd(8), `${Math.round((r - l) * faktor)}x${Math.round((u - o) * faktor)}`, `${bilder.length} Bilder`, `${(lauf.length / 1024).toFixed(0)} KB, Standbild ${(still.length / 1024).toFixed(0)} KB`)
  }
}
await Promise.all([arbeiter(), arbeiter(), arbeiter()])
await b.close(); srv.close(); console.log(`zusammen ${(summe / 1024).toFixed(0)} KB`, log.length ? log : 'ohne Fehler')
