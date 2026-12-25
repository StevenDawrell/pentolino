// Probeseite „Topf in echtem 3D“ als Einzeldatei: node baue.mjs ausgabe.html (BAU_NODE wie im README). Noch nicht Teil der App.
// Das Modell kommt ohne Meshopt hinein: Der Decoder braucht WebAssembly, das die Sicherheitsregeln der App nicht erlauben.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const N = process.env.BAU_NODE || process.cwd(), require = createRequire(N + '/x.js'), hier = import.meta.dirname
const esbuild = require('esbuild'), { NodeIO } = require('@gltf-transform/core'), { ALL_EXTENSIONS } = require('@gltf-transform/extensions'), { MeshoptDecoder } = require('meshoptimizer')
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), d = await io.read(join(hier, '../../models/compact-lite.glb'))
for (const e of d.getRoot().listExtensionsUsed()) if (/meshopt/i.test(e.extensionName)) e.dispose()
const glb = Buffer.from(await io.writeBinary(d)).toString('base64')
const r = await esbuild.build({ entryPoints: [join(hier, 'probe.mjs')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, nodePaths: [join(N, 'node_modules')], legalComments: 'inline' })
const seite = readFileSync(join(hier, 'seite.src.html'), 'utf8').replace('/*JS*/', () => r.outputFiles[0].text.replaceAll('</script', '<\\/script')).replace('/*GLB*/', () => glb)
writeFileSync(process.argv[2], `<!DOCTYPE html>\n<html lang="de"><meta charset="utf-8">${seite}</html>`)
