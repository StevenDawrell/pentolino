import { starteBuehne, Color, Mesh, MeshBasicMaterial, TorusGeometry, Plane, Vector3, DoubleSide } from './buehne.mjs'
import { Box3 } from 'three'
const LINIE = .72
globalThis.probe = async (canvas, glb, foto) => {
  const b = await starteBuehne(canvas, glb, { foto }), ge = b.ge
  // Topfmasse aus dem Modell lesen
  const fl = ge.knoten('fluessigkeit'); ge.fuellstand(1.5); b.szene.updateMatrixWorld(true)
  const nur = (n) => { let r; ge.knoten(n).traverse((o) => { if (o.isMesh) r ??= o }); return r }
  const w = nur('fluessigkeit'); const voll = new Box3().setFromObject(w, true); w.morphTargetInfluences[0] = 0; const leer = new Box3().setFromObject(w, true)
  const mitte = voll.getCenter(new Vector3()), y0 = leer.max.y, y1 = voll.max.y, R = (voll.max.x - voll.min.x) / 2
  const hoch = (a) => y0 + (y1 - y0) * a
  const topf = []; ge.knoten('mixbehaelter').traverse((o) => { if (o.isMesh && /edelstahl|stahl/.test(o.material.name)) topf.push(o) })
  const stoff = w.material = w.material.clone(); stoff.transparent = false; stoff.opacity = 1; stoff.roughness = .55; stoff.metalness = 0; stoff.depthWrite = true
  // Ziellinie: gestrichelter Ring um den Topf
  const linie = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), striche = []
  for (let i = 0; i < 28; i++) { const m = new Mesh(new TorusGeometry(R + .002, .0015, 6, 6, Math.PI * 2 / 28 * .58), linie); m.rotation.set(-Math.PI / 2, 0, i / 28 * Math.PI * 2, 'XYZ'); m.position.set(mitte.x, hoch(LINIE), mitte.z); m.renderOrder = 5; b.szene.add(m); striche.push(m) }
  const farbe = { low: new Color('#f0a24a'), ok: new Color('#38b466'), over: new Color('#d9731f') }
  const ZEIG = { zu: 1, glas: .22 }
  let wie = 'glas', stand = 0, ziel = 0, zustand = 'low', strahl = 0
  const wand = (v) => { wie = v; for (const m of topf) { m.userData.dicht ??= m.material; const k = m.userData.klar ??= Object.assign(m.userData.dicht.clone(), { transparent: true, opacity: .26, depthWrite: false, side: DoubleSide }); const s = m.userData.schnitt ??= Object.assign(m.userData.dicht.clone(), { side: DoubleSide, clippingPlanes: [EBENE] }); m.material = v === 'glas' ? k : v === 'schnitt' ? s : m.userData.dicht; m.castShadow = v !== 'glas'; m.renderOrder = v === 'glas' ? 3 : 0 } }
  const setze = (a) => { stand = a; w.morphTargetInfluences[0] = Math.max(0, a); fl.scale.setScalar(a > .004 ? 1 : 1e-4) }
  const BLICKE = { glas: [[.16, .56, .86], [0, .165, .01], 24], oben: [[.08, .86, .5], [0, .165, .02], 24], schnitt: [[.36, .56, .8], [.006, .132, .024], 25] }
  const offen = () => { ge.ruhelage(); ge.sichtbar('deckel', false) }
  const EBENE = new Plane(new Vector3(0, 0, -1), 0)
  let basis = null, dreh = 0
  const drehe = () => { const [p, z, f] = basis, x = p[0] - z[0], t = p[2] - z[2], c = Math.cos(dreh), q = Math.sin(dreh); b.blick([z[0] + x * c + t * q, p[1], z[2] - x * q + t * c], z, f); const n = new Vector3(b.kamera.position.x - mitte.x, 0, b.kamera.position.z - mitte.z).normalize(); EBENE.normal.copy(n).negate(); EBENE.constant = n.dot(mitte) + .006 }
  const api = { b, wand, hoch, drehen(d) { dreh = Math.max(-.9, Math.min(.9, dreh + d)); drehe(); b.los(); if (!b.beschaeftigt) b.bild() },
    wiegen(art = 'glas') { offen(); wand(art === 'oben' ? 'zu' : art); basis = BLICKE[art]; dreh = 0; drehe(); for (const s of striche) s.visible = true; api.art = art; ge.durchsicht(1); setze(stand); b.modus((dt) => { const d = ziel - stand; if (Math.abs(d) < .002) { setze(ziel); strahl = Math.max(0, strahl - dt); ge.sichtbar('wasserstrahl', false); return false } setze(stand + d * Math.min(1, dt * 6)); return true }) },
    menge(g, soll, tol = .05, sofort) { const a = g / soll; zustand = a < 1 - tol ? 'low' : a > 1 + tol ? 'over' : 'ok'; ziel = Math.min(.95, zustand === 'over' ? Math.max(a * LINIE, LINIE + .07) : a * LINIE); if (sofort) setze(ziel); stoff.color.copy(farbe[zustand]); ge.anzeige({ gewicht: Math.round(g), zeit: '00:00', tempo: '' }); b.los(); return zustand },
    griff(clip, blick, { pause = 1.4, tempo = 1, klar } = {}) { for (const s of striche) s.visible = false; wand('zu'); ge.sichtbar('deckel', true); setze(0); ge.durchsicht(klar ? .16 : 1); basis = blick; dreh = 0; drehe(); ge.leuchte('start_stop', 0); ge.spiele(clip, { tempo }); let t = 0; const L = ge.clips[clip].duration / tempo; ge.anzeige({ temperatur: 0, zeit: '00:00', tempo: 0 }); b.modus((dt) => { t += dt; ge.update(dt); if (t > L + pause) { t = 0; ge.spiele(clip, { tempo }) } return true }) },
    taste(name, blick) { for (const s of striche) s.visible = false; wand('zu'); ge.ruhelage(); ge.sichtbar('deckel', true); setze(0); ge.durchsicht(1); basis = blick; dreh = 0; drehe(); let t = 0; b.modus((dt) => { t += dt; ge.leuchte(name, .5 - .5 * Math.cos(t * 5)); return true }) },
    halt() { b.modus(null) } }
  return api
}
