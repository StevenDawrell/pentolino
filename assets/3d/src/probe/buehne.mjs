// Echtes 3D auf dem Handy: eine Flaeche fuer Handgriffe und den Topf beim Wiegen. Zeichnet nur, wenn sich etwas bewegt.
import { ACESFilmicToneMapping, BufferGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, LineLoop, LineBasicMaterial, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Plane, Scene, ShadowMaterial, SRGBColorSpace, Texture, TorusGeometry, Vector3, WebGLRenderer, AnimationClip } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { starteCompact } from '../../preview/compact.mjs'

// Bilder aus dem Modell direkt dekodieren: ohne blob:-Adressen, die die Sicherheitsregeln der App sperren.
const bilderDirekt = (parser) => ({ name: 'BILDER_DIREKT', async loadTexture(i) {
  const j = parser.json, t = j.textures[i], q = j.images[t.extensions?.EXT_texture_webp?.source ?? t.source]
  const x = new Texture(await createImageBitmap(new Blob([await parser.getDependency('bufferView', q.bufferView)], { type: q.mimeType })))
  x.flipY = false; x.needsUpdate = true; return x
} })

export async function starteBuehne(canvas, glb, o = {}) {
  const t0 = performance.now(), renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!o.foto, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.localClippingEnabled = true
  const szene = new Scene(), kamera = new PerspectiveCamera(26, 1, .05, 20)
  { const u = new Scene(); u.background = new Color(0x6d7075); const f = (w, h, x, y, z, k) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(k, k, k * 1.02), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); u.add(m) }
    f(5, 3, -5, 5, 3.5, 7); f(2.4, 4.4, 6, 2.6, 2.4, 5); f(6, 3, 0, 7, -2, 4); f(1.4, 4, -6, 1.5, -2.5, 4); f(5, .7, 1, 2.2, 7, 2.6); const p = new PMREMGenerator(renderer); szene.environment = p.fromScene(u, .015).texture; p.dispose() }
  const licht = new DirectionalLight(0xffffff, 1.6); licht.position.set(-.35, 1.8, .7); licht.castShadow = true; licht.shadow.mapSize.set(512, 512); licht.shadow.radius = 6; licht.shadow.bias = -.0004; licht.shadow.normalBias = .004; Object.assign(licht.shadow.camera, { left: -.7, right: .7, top: .7, bottom: -.7, near: .3, far: 4 }); szene.add(licht)
  const boden = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: .2 })); boden.rotation.x = -Math.PI / 2; boden.receiveShadow = true; szene.add(boden)
  const g = await new GLTFLoader().register(bilderDirekt).parseAsync(glb, '')
  for (const c of g.animations) c.userData ??= {}
  g.scene.traverse((m) => { if (m.isMesh) { const t = m.material.transparent; m.castShadow = !t; m.receiveShadow = !t; m.frustumCulled = false; if (m.material.name === 'klarkunststoff') m.renderOrder = 2 } }); szene.add(g.scene)
  const ge = starteCompact(g, { dampf: 0x8e979f }); for (const n of ['netzkabel', 'netzstecker', 'kabelaufwicklung']) { const k = ge.knoten(n); if (k) k.visible = false }
  let laufend = false, vorher = 0, seit = 0, weiter = 0, modus = null, ist = 0, soll = 0
  const stat = { bilder: 0, zeit: 0 }
  const bild = () => { const a = performance.now(); renderer.render(szene, kamera); stat.bilder++; stat.zeit += performance.now() - a }
  const groesse = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); kamera.aspect = w / h; kamera.updateProjectionMatrix(); bild() }
  const blick = (p, z, fov = 26) => { kamera.position.set(...p); kamera.fov = fov; kamera.updateProjectionMatrix(); kamera.lookAt(...z) }
  const los = () => { if (!laufend && !o.foto) { laufend = true; vorher = performance.now(); requestAnimationFrame(takt) } }
  const takt = (t) => { const dt = Math.min(.1, (t - vorher) / 1000); if (dt < .03) return void requestAnimationFrame(takt) // hoechstens 30 Bilder/s
    vorher = t; const noch = schritt(dt); bild(); if (noch) requestAnimationFrame(takt); else laufend = false }
  const api = { ge, szene, kamera, renderer, stat, bild, groesse, blick, licht, boden, ladezeit: 0,
    schritt: (dt) => schritt(dt), los, modus: (m) => { modus = m; los() } }
  const schritt = (dt) => modus?.(dt) ?? false
  api.ladezeit = performance.now() - t0; return api
}
export { AnimationClip, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LineLoop, LineBasicMaterial, Mesh, MeshBasicMaterial, Plane, TorusGeometry, Vector3, CircleGeometry }
