// Kleine Laufzeithilfe rund um compact.glb: Clips, Tasten, Anzeige, Fuellstand. Ohne DOM-Abhaengigkeit ausser <canvas>.
import { AnimationMixer, Box3, CanvasTexture, Color, LoopOnce, LoopRepeat, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three'
import { zeichneAnzeige } from '../src/anzeige.mjs'

export const TASTEN = ['menue', 'turbo', 'waage', 'linkslauf', 'temperatur', 'zeit', 'geschwindigkeit', 'auf', 'ab', 'start_stop', 'kochmuetze']

export function starteCompact(gltf, { canvas, dampf } = {}) { // dampf: Farbe des Dampfs, auf hellem Grund z. B. 0x8e979f
  const szene = gltf.scene, knoten = (n) => szene.getObjectByName(n), netze = (n) => { const l = []; knoten(n)?.traverse((o) => o.isMesh && l.push(o)); return l }
  const mixer = new AnimationMixer(szene), clips = Object.fromEntries(gltf.animations.map((c) => [c.name, c]))
  let aktion = null
  // Anzeige: eigene Canvas-Textur auf dem Display-Netz
  const flaeche = canvas ?? Object.assign(document.createElement('canvas'), { width: 512, height: 128 }), ctx = flaeche.getContext('2d'), tex = new CanvasTexture(flaeche)
  tex.colorSpace = SRGBColorSpace; tex.flipY = false; tex.anisotropy = 4
  for (const m of netze('display')) { m.material.emissiveMap = tex; m.material.needsUpdate = true }
  if (dampf !== undefined) szene.traverse((o) => { if (o.isMesh && o.material.name === 'dampf') o.material.color.set(dampf) })
  // Grundfarben der Tasten merken
  const taste = Object.fromEntries(TASTEN.map((t) => { const m = netze(`taste_${t}`)[0].material; return [t, { m, leuchten: m.emissive.clone(), farbe: m.color.clone() }] }))
  // Leuchtring um Taste oder Schalter; entsteht erst beim ersten Hervorheben
  const ringe = {}; let ringbild = null
  const ring = (name) => {
    if (ringe[name]) return ringe[name]
    if (!ringbild) { const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 30, 64, 64, 63); for (const [s, a] of [[0, .10], [.45, .22], [.6, 1], [.7, 1], [.82, .3], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); ringbild = new CanvasTexture(c) }
    const k = knoten(name === 'schalter' ? 'schalter' : `taste_${name}`), n = name === 'schalter' ? new Vector3(1, 0, 0) : new Vector3(0, 1, .428).normalize() // Flaechennormale
    szene.updateWorldMatrix(true, true); const b = new Box3().setFromObject(k), g = b.getSize(new Vector3()), m = b.getCenter(new Vector3()), h = name === 'schalter' ? .034 : Math.max(g.z * 1.09 + .011, .02), w = name === 'schalter' ? h : Math.max(g.x + .011, .02)
    const r = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: ringbild, transparent: true, depthWrite: false, toneMapped: false })); k.parent.worldToLocal(m); r.position.copy(m).addScaledVector(n, name === 'schalter' ? .005 : .0008); r.lookAt(r.position.clone().add(n)); if (name !== 'schalter') r.rotation.set(-Math.atan2(1, .428), 0, 0)
    r.renderOrder = 3; k.parent.add(r); return (ringe[name] = r)
  }
  const wasser = netze('fluessigkeit')[0], liter = knoten('fluessigkeit').userData.literZuGewicht
  const api = {
    mixer, clips, knoten,
    /** Clip abspielen. Schleifen laufen durch, alle anderen bleiben am Ende stehen. */
    spiele(name, { tempo = 1, neu = true } = {}) {
      const c = clips[name]; if (!c) throw new Error(`Clip fehlt: ${name}`)
      if (neu) mixer.stopAllAction()
      aktion = mixer.clipAction(c); const schleife = c.userData?.schleife ?? /lauf$|steigen$/.test(name)
      aktion.setLoop(schleife ? LoopRepeat : LoopOnce, Infinity); aktion.clampWhenFinished = true; aktion.timeScale = tempo; aktion.reset().play()
      mixer.update(0) // sofort in die Startpose, sonst steht ein Bild lang alles in Grundstellung und der Deckel zuckt
      return aktion
    },
    /** Clip an fester Stelle zeigen (Sekunden). */
    zeige(name, sek) { mixer.stopAllAction(); aktion = mixer.clipAction(clips[name]); aktion.setLoop(LoopOnce, 1); aktion.clampWhenFinished = true; aktion.reset().play(); aktion.paused = false; mixer.setTime(Math.min(sek, clips[name].duration - 1e-4)) },
    ruhelage() { mixer.stopAllAction(); aktion = null },
    /** Taste (Name aus TASTEN) oder 'schalter' hervorheben: staerke 0 = normal, 1 = volles Leuchten. */
    leuchte(name, staerke = 1, farbe = 0xffb02e) {
      const s = Math.max(0, Math.min(1, staerke)), r = ring(name); r.visible = s > 0; r.material.color.set(farbe); r.material.opacity = s; r.scale.setScalar(1.12 - .12 * s)
      if (name === 'schalter') return
      const { m, leuchten, farbe: grund } = taste[name]; if (m.toneMapped !== (s === 0)) { m.toneMapped = s === 0; m.needsUpdate = true }
      m.emissive.copy(leuchten).lerp(new Color(farbe), s); m.color.copy(grund).multiplyScalar(1 - s)
    },
    /** Deckel durchsichtig machen, damit man bei geschlossenem Deckel in den Topf sieht (0 bis 1 = deckend). */
    durchsicht(deckkraft = .16) {
      for (const m of netze('deckel')) {
        if (m.material.name === 'klarkunststoff') continue
        m.userData.dicht ??= m.material; m.material = deckkraft >= 1 ? m.userData.dicht : (m.userData.klar ??= m.userData.dicht.clone())
        if (deckkraft < 1) Object.assign(m.material, { transparent: true, opacity: deckkraft, depthWrite: false }); m.renderOrder = deckkraft < 1 ? 1 : 0
      }
    },
    anzeige(zustand) { zeichneAnzeige(ctx, zustand); tex.needsUpdate = true },
    /** Fuellstand 0 bis 1,5 l. */
    fuellstand(l) { const x = Math.max(0, Math.min(1.5, l)) * 10, i = Math.min(14, Math.floor(x)); wasser.morphTargetInfluences[0] = liter[i] + (liter[i + 1] - liter[i]) * (x - i); knoten('fluessigkeit').scale.setScalar(l > 0 ? 1 : 1e-4) },
    sichtbar(name, an) { knoten(name).scale.setScalar(an ? 1 : 1e-4) },
    ein(an) { for (const m of netze('schalter')) m.material.emissive.setHex(m.material.name === 'schalter' ? (an ? 0x3a0805 : 0) : (an ? 0xffb8a8 : 0)); api.anzeige(an ? { temperatur: 0, zeit: '00:00', tempo: 0 } : { an: false }) },
    update(dt) { mixer.update(dt) }
  }
  api.anzeige({ temperatur: 0, zeit: '00:00', tempo: 0 })
  return api
}
