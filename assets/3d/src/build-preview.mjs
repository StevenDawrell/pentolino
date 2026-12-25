// Buendelt die Vorschau: preview/index.html (laedt ../models) und eine Einzeldatei mit allem (Pfad als Argument).
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const N = process.env.BAU_NODE || process.cwd(), require = createRequire(N + '/x.js'), esbuild = require('esbuild'), P = join(dirname(fileURLToPath(import.meta.url)), '..')
const r = await esbuild.build({ entryPoints: [join(P, 'preview/vorschau.mjs')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, nodePaths: [join(N, 'node_modules')], legalComments: 'inline', logLevel: 'error' })
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script'), html = readFileSync(join(P, 'preview/index.src.html'), 'utf8')
writeFileSync(join(P, 'preview/vorschau.js'), js); writeFileSync(join(P, 'preview/index.html'), html.replace('<script type="module">/*SKRIPT*/</script>', () => '<script type="module" src="./vorschau.js"></script>'))
console.log('vorschau.js', (js.length / 1024).toFixed(0), 'KB')
if (process.argv[2]) { const b = (f) => readFileSync(join(P, 'models', f + '.glb')).toString('base64'); const e = html.replace('<script type="module">/*SKRIPT*/</script>', () => `<script>globalThis.MODELLE={"compact":"${b('compact')}","compact-lite":"${b('compact-lite')}"}</script><script type="module">${js}</script>`); writeFileSync(process.argv[2], e); console.log(process.argv[2], (e.length / 1048576).toFixed(2), 'MB') }
