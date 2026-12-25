import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { starteCompact, TASTEN } from './compact.mjs'
import { SCHRITTE, zeigeSchritt, beendeSchritt } from './schritte.mjs'

const $ = (i) => document.getElementById(i), eingebettet = globalThis.MODELLE ?? null
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(26, 1, .05, 20), steuer = new OrbitControls(kamera, $('c')); steuer.enableDamping = true; steuer.maxPolarAngle = 1.62; steuer.minDistance = .25; steuer.maxDistance = 4
// Umgebung nur aus eigenen Leuchtflaechen (kein HDRI)
{
  const u = new THREE.Scene(); u.background = new THREE.Color(0x6d7075); const f = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); u.add(m) }
  f(5, 3, -5, 5, 3.5, 7); f(2.4, 4.4, 6, 2.6, 2.4, 5); f(6, 3, 0, 7, -2, 4); f(1.4, 4, -6, 1.5, -2.5, 4); f(5, .7, 1, 2.2, 7, 2.6); const boden = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: 0x9b9a97 })); boden.rotation.x = -Math.PI / 2; boden.position.y = -1.6; u.add(boden)
  const p = new THREE.PMREMGenerator(renderer); szene.environment = p.fromScene(u, .015).texture; p.dispose()
}
const licht = new THREE.DirectionalLight(0xffffff, 1.6); licht.position.set(-.9, 1.5, 1.1); licht.castShadow = true; licht.shadow.mapSize.set(1024, 1024); licht.shadow.radius = 6; licht.shadow.bias = -.0004; licht.shadow.normalBias = .004; Object.assign(licht.shadow.camera, { left: -.7, right: .7, top: .7, bottom: -.7, near: .3, far: 4 }); szene.add(licht)
const boden = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: .28 })); boden.rotation.x = -Math.PI / 2; boden.receiveShadow = true; szene.add(boden)

const BLICK = { dreiviertel: [[.36, .3, 1.06], [0, .135, 0]], vorn: [[0, .25, 1.16], [0, .14, 0]], hinten: [[.62, .4, -.98], [-.03, .12, 0]], schalter: [[1.0, .25, -.15], [.1, .1, -.08]], bedienfeld: [[0, .42, .52], [0, .07, .15]], topf: [[.18, .82, .5], [0, .16, .016]], weit: [[.7, .75, 2.5], [0, .2, 0]] }
const blicke = (n) => { const [p, z] = BLICK[n]; kamera.position.set(...p); steuer.target.set(...z); steuer.update() }
let geraet = null, spielt = false, puls = new Set(), modell = null
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function lade(name) {
  const daten = eingebettet ? Uint8Array.from(atob(eingebettet[name]), (c) => c.charCodeAt(0)).buffer : await (await fetch(`../models/${name}.glb`)).arrayBuffer()
  const g = await lader.parseAsync(daten, ''); if (modell) szene.remove(modell); modell = g.scene
  modell.traverse((o) => { if (o.isMesh) { const t = o.material.transparent; o.castShadow = !t; o.receiveShadow = !t; o.frustumCulled = false; if (o.material.name === 'klarkunststoff') o.renderOrder = 2 } })
  szene.add(modell); geraet = starteCompact(g, { dampf: matchMedia('(prefers-color-scheme: dark)').matches ? 0xffffff : 0x8e979f }); globalThis.geraet = geraet
  const s = $('clip'), alt = s.value; s.replaceChildren(...g.animations.map((c) => new Option(`${c.name} (${c.duration.toFixed(1)} s)`, c.name))); if (alt) s.value = alt; clipinfo(); aktuell()
  for (const b of $('fassung').children) b.setAttribute('aria-pressed', b.dataset.n === name); $('info').textContent = `${name}.glb · ${(daten.byteLength / 1024).toFixed(0)} KB`; document.body.dataset.fertig = name
}
const clipinfo = () => { $('clipinfo').textContent = geraet?.clips[$('clip').value]?.userData?.info ?? '' }
const aktuell = () => geraet?.anzeige({ temperatur: $('a_t').value, zeit: $('a_z').value, tempo: $('a_s').value, zeichen: ['temp', 'wlan'] })
const knopf = (ziel, text, fn, daten) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (daten) b.dataset.n = daten; b.onclick = () => fn(b); $(ziel).append(b); return b }
knopf('fassung', 'Standard', () => lade('compact'), 'compact'); knopf('fassung', 'Lite', () => lade('compact-lite'), 'compact-lite')
for (const n in SCHRITTE) knopf('schritte', n.replaceAll('_', ' '), () => { zeigeSchritt(geraet, n, { kamera, steuerung: steuer, laufen: true }); $('clip').value = SCHRITTE[n].clip; clipinfo(); spielt = true })
for (const n in BLICK) knopf('blick', n, () => blicke(n))
for (const t of [...TASTEN, 'schalter']) knopf('tasten', t.replace('_', '/'), (b) => { const an = !puls.has(t); an ? puls.add(t) : (puls.delete(t), geraet.leuchte(t, 0)); b.setAttribute('aria-pressed', an) })
knopf('zustand', 'aus', () => geraet.ein(false)); knopf('zustand', 'ein', () => geraet.ein(true)); knopf('zustand', '250 g', () => geraet.anzeige({ gewicht: 250, zeit: '00:00', tempo: '' })); knopf('zustand', 'Deckel offen', () => geraet.anzeige({ temperatur: 0, zeit: '00:00', tempo: 0, zeichen: ['deckel'] }))
for (const i of ['a_t', 'a_z', 'a_s']) $(i).oninput = aktuell
$('clip').onchange = () => { clipinfo(); start() }; const start = () => { beendeSchritt(geraet); geraet.spiele($('clip').value, { tempo: +$('tempo').value }); spielt = true }
$('play').onclick = start; $('ruhe').onclick = () => { beendeSchritt(geraet); aktuell(); spielt = false }
$('zeit').oninput = () => { spielt = false; geraet.zeige($('clip').value, +$('zeit').value * geraet.clips[$('clip').value].duration) }
$('tempo').oninput = () => { if (spielt) geraet.mixer.existingAction(geraet.clips[$('clip').value])?.setEffectiveTimeScale(+$('tempo').value) }
$('liter').oninput = () => { geraet.fuellstand(+$('liter').value); $('lw').textContent = `${(+$('liter').value).toFixed(2).replace('.', ',')} l` }
const passt = () => { const w = $('buehne').clientWidth, h = $('buehne').clientHeight; renderer.setSize(w, h, false); kamera.aspect = w / h; kamera.fov = w / h < 1 ? 38 : 26; kamera.updateProjectionMatrix() }
new ResizeObserver(passt).observe($('buehne')); passt(); blicke('dreiviertel')
const ruhig = matchMedia('(prefers-reduced-motion: reduce)'); let zuletzt = performance.now()
const bild = (jetzt) => { const dt = Math.min(.05, (jetzt - zuletzt) / 1000); zuletzt = jetzt; steuer.update(); if (geraet) { if (spielt) { geraet.update(dt); const a = geraet.mixer.existingAction(geraet.clips[$('clip').value]); if (a) $('zeit').value = a.time / a.getClip().duration } for (const t of puls) geraet.leuchte(t, ruhig.matches ? 1 : .5 + .5 * Math.sin(jetzt / 260)) } renderer.render(szene, kamera) }
if (!globalThis.HANDBETRIEB) renderer.setAnimationLoop(bild)
globalThis.V = { SCHRITTE, zeigeSchritt, beendeSchritt, lade, blicke, kamera, steuer, renderer, szene, puls, bild: () => { steuer.update(); renderer.render(szene, kamera) }, bereit: () => geraet }
lade('compact').catch((e) => { $('info').textContent = `Fehler: ${e.message}`; console.error(e) })
