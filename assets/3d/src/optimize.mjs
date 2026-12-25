// Komprimiert die Rohfassungen (Meshopt + Quantisierung), prueft sie und schreibt models/*.glb
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const N = process.env.BAU_NODE || process.cwd(); const require = createRequire(N + '/x.js'); const imp = (p) => import(require.resolve(p))
const { NodeIO, PropertyType } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions')
const { dedup, prune, reorder, quantize, meshopt, weld } = await imp('@gltf-transform/functions'); const { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer'); const validator = require('gltf-validator')
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const HIER = dirname(fileURLToPath(import.meta.url)), ROH = process.env.BAU_CACHE || '/tmp/pentolino-3d-cache', ZIEL = join(HIER, '..', 'models'); mkdirSync(ZIEL, { recursive: true })
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
// Verlustfrei: glTF-Standardwerte und leere Angaben aus dem JSON-Teil entfernen, Knotenwerte auf 7 Stellen
function schlank(glb) {
  const v = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), n = v.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + n))), rest = glb.subarray(20 + n)
  const weg = (o, k, wert) => { if (o[k] === wert) delete o[k] }, kurz = (l) => l.map((x) => +x.toPrecision(7))
  for (const a of J.accessors) { weg(a, 'normalized', false); weg(a, 'byteOffset', 0) }
  for (const b of J.bufferViews) { weg(b, 'byteOffset', 0); const m = b.extensions?.EXT_meshopt_compression; if (m) weg(m, 'byteOffset', 0) }
  for (const m of J.meshes) for (const p of m.primitives) weg(p, 'mode', 4)
  for (const a of J.animations) { for (const s of a.samplers) weg(s, 'interpolation', 'LINEAR'); if (a.extras) { weg(a.extras, 'info', ''); weg(a.extras, 'schleife', false); if (!Object.keys(a.extras).length) delete a.extras } }
  for (const k of J.nodes) for (const f of ['translation', 'rotation', 'scale']) if (k[f]) k[f] = kurz(k[f])
  let j = JSON.stringify(J); while (Buffer.byteLength(j) % 4) j += ' '
  const t = Buffer.from(j), aus = Buffer.alloc(20 + t.length + rest.length); aus.set(glb.subarray(0, 20)); aus.set(t, 20); aus.set(rest, 20 + t.length); aus.writeUInt32LE(aus.length, 8); aus.writeUInt32LE(t.length, 12); return aus
}
let schlecht = 0
for (const [roh, aus, opt] of [['std.glb', 'compact.glb', { quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }], ['lite.glb', 'compact-lite.glb', { quantizePosition: 12, quantizeNormal: 8, quantizeTexcoord: 11 }]]) {
  let doc; try { doc = await io.read(join(ROH, roh)) } catch (e) { console.log(aus, 'fehlt:', e.message); schlecht++; continue }
  await doc.transform(weld(), dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.MESH] }), meshopt({ encoder: MeshoptEncoder, level: 'medium', ...opt }))
  const bytes = schlank(await io.writeBinary(doc)); writeFileSync(join(ZIEL, aus), bytes)
  const r = await validator.validateBytes(new Uint8Array(bytes), { maxIssues: 50, ignoredIssues: [] }); const i = r.issues
  console.log(`${aus}: ${(bytes.length / 1024).toFixed(0)} KB, ${r.info.totalTriangleCount} Dreiecke, ${r.info.totalVertexCount} Punkte, ${r.info.animationCount} Clips | Validator: ${i.numErrors} Fehler, ${i.numWarnings} Warnungen, ${i.numInfos} Hinweise`)
  const art = {}; for (const m of i.messages) (art[m.code + ' (' + m.severity + ')'] ??= []).push(m.pointer); for (const k in art) console.log('   ', k, art[k].length + 'x', art[k][0] ?? '')
  if (i.numErrors) schlecht++
  // Eigene Kontrolle: jede Taste braucht ihr eigenes Material (sonst leuchten beim Hervorheben alle)
  for (const k of doc.getRoot().listNodes()) if (k.getName().startsWith('taste_') && k.getMesh().listPrimitives()[0].getMaterial()?.getName() !== k.getName()) { console.log('    FEHLER: falsches Material an', k.getName()); schlecht++ }
}
process.exit(schlecht ? 1 : 0)
