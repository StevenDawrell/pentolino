// Normalenbewusste Netzvereinfachung. Aufruf: node simplify.mjs ein.bin aus.bin zielDreiecke gewicht
// ein.bin: uint32 nVert, uint32 nIdx, float32 pos[3n], float32 nor[3n], uint32 idx
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire((process.env.BAU_NODE || process.cwd()) + '/x.js')
const { MeshoptSimplifier: S } = require('meshoptimizer')
await S.ready
const [, , src, dst, goal, weight, flags = ''] = process.argv
const b = readFileSync(src); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length)
const [n, m] = new Uint32Array(ab, 0, 2)
const pos = new Float32Array(ab, 8, n * 3), nor = new Float32Array(ab, 8 + n * 12, n * 3), idx = new Uint32Array(ab, 8 + n * 24, m)
const w = Number(weight)
const [out, err] = S.simplifyWithAttributes(idx, pos, 3, nor, 3, [w, w, w], null, Number(goal) * 3, 1, flags ? flags.split(',') : [])
writeFileSync(dst, Buffer.from(out.buffer, out.byteOffset, out.byteLength))
console.log(`${m / 3} -> ${out.length / 3}, Fehler ${err.toFixed(5)}`)
