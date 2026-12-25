// Erzeugt alle Texturen aus Pfaden und Rauschen. Keine Fotos, keine fremden Vorlagen.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { anzeigeSvg } from './anzeige.mjs'
const require = createRequire((process.env.BAU_NODE || process.cwd()) + '/x.js'); const sharp = require('sharp')
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'textures'); mkdirSync(join(OUT, 'symbole'), { recursive: true })

// ---- Strichschrift (nur benoetigte Zeichen), 10 x 16 ----
const S = { T: 'M0 0H10M5 0V16', U: 'M0 0V11Q0 16 5 16T10 11V0', R: 'M0 16V0H6Q10 0 10 4.500T6 9H0M5 9L10 16', B: 'M0 0V16H6Q10 16 10 12T6 8H0M6 8Q9.500 8 9.500 4T6 0H0', O: 'M5 0Q0 0 0 8T5 16T10 8T5 0', S: 'M10 3Q9 0 5 0T0 4T5 8T10 12T5 16T0 13', A: 'M0 16L5 0L10 16M2 10.500H8', P: 'M0 16V0H6Q10 0 10 4.500T6 9H0', M: 'M0 16V0L5 9L10 0V16', X: 'M0 0L10 16M10 0L0 16', 1: 'M2 3L6 0V16', 5: 'M9 0H1V7Q9 4 9 11T0 15', 0: 'M5 0Q0 0 0 8T5 16T10 8T5 0', 2: 'M0 4Q1 0 5 0T10 4Q10 7 0 16H10', 4: 'M8 16V0L0 11H10', 6: 'M9 1Q0 0 0 10Q0 16 5 16T10 11T5 7T0 11', 8: 'M5 0Q1 0 1 4T5 8T9 4T5 0M5 8Q0 8 0 12T5 16T10 12T5 8', ',': 'M3 15L1 19', m: 'M0 16V6M0 9Q3 4 5 8V16M5 9Q8 4 10 8V16', l: 'M3 0V13Q3 16 6 16', ' ': '' }
const wort = (t, x, y, h, w = 2.2) => { const k = h / 16; let p = ''; for (const c of t) { p += `<path transform="translate(${x} ${y}) scale(${k})" d="${S[c]}" stroke-width="${w / k}"/>`; x += (c === ',' ? 7 : c === ' ' ? 8 : 14) * k } return p }
const breite = (t, h) => [...t].reduce((a, c) => a + (c === ',' ? 7 : c === ' ' ? 8 : 14), -4) * h / 16

// ---- Symbole: eigene, schlichte Liniengrafik ----
const Y = {
  menue: '<path d="M26 40H102M26 64H102M26 88H102"/>',
  turbo: `<path d="M34 42A36 36 0 0 1 90 38M94 86A36 36 0 0 1 38 90"/><path d="M92 22V40H74M36 106V88H54"/>${wort('TURBO', 64 - breite('TURBO', 21) / 2, 54, 21, 5)}`,
  waage: '<path d="M26 28H102L94 44H34ZM64 44V54M34 54H94L102 104H26Z"/><circle cx="64" cy="79" r="15"/><path d="M64 79L72 70"/>',
  linkslauf: '<path d="M44 26L26 42L44 58M26 42H80Q104 42 104 64M84 70L102 86L84 102M102 86H48Q24 86 24 64"/>',
  temperatur: '<path d="M52 74V30A12 12 0 0 1 76 30V74A20 20 0 1 1 52 74Z"/><path d="M64 48V84"/><circle cx="64" cy="90" r="7" fill="#fff"/><path d="M88 32H102M88 48H98M88 64H102"/>',
  zeit: '<circle cx="64" cy="72" r="36"/><path d="M64 72V50M64 72L78 80M54 20H74M64 20V36M94 38L102 46"/>',
  geschwindigkeit: '<path d="M22 34L62 64L22 94ZM64 34L104 64L64 94Z"/>',
  auf: '<path d="M32 82L64 46L96 82"/>', ab: '<path d="M32 46L64 82L96 46"/>',
  kochmuetze: '<path d="M38 74A20 20 0 0 1 38 36A27 27 0 0 1 90 36A20 20 0 0 1 90 74V104H38Z"/><path d="M38 88H90M56 62V74M72 62V74"/>',
  schloss_zu: '<rect x="30" y="58" width="68" height="48" rx="8" fill="#fff"/><path d="M44 58V42A20 20 0 0 1 84 42V58" stroke-width="10"/>',
  schloss_auf: '<rect x="30" y="58" width="68" height="48" rx="8" fill="#fff"/><path d="M44 58V34A20 20 0 0 1 80 22" stroke-width="10"/>',
  heiss: '<path d="M64 18L114 106H14Z"/><path d="M48 88Q42 80 48 72T48 56M64 88Q58 80 64 72T64 56M80 88Q74 80 80 72T80 56"/>',
  ein: '<path d="M64 22V106" stroke-width="14"/>', aus: '<circle cx="64" cy="64" r="36" stroke-width="13"/>'
}
const STIL = 'fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"'
const WEIT = { // 256 x 128
  start_stop: `<rect x="10" y="12" width="236" height="104" rx="52" stroke-width="7"/><path d="M44 64H212" stroke-width="5"/>${wort('START', 128 - breite('START', 27) / 2, 27, 27, 6.5)}${wort('STOP', 128 - breite('STOP', 27) / 2, 75, 27, 6.5)}`,
  marke_max: `${wort('MAX', 8, 48, 28, 7)}<rect x="92" y="56" width="44" height="12" rx="5" fill="#fff" stroke="none"/>${wort('1,5 l', 148, 48, 28, 7)}`,
  marke_1l: `<rect x="92" y="56" width="44" height="12" rx="5" fill="#fff" stroke="none"/>${wort('1,0 l', 148, 48, 28, 7)}`,
  skala: [100, 80, 60, 40, 20].map((v, i) => `<path d="M20 ${20 + i * 22}H${i % 2 ? 60 : 84}" stroke-width="4"/>${wort(`${v} ml`, 100, 13 + i * 22, 14, 3.4)}`).join('')
}
const B = 1024, H = 512, atlas = {}, teile = []; let i = 0
for (const [k, v] of Object.entries(Y)) { const x = (i % 8) * 128, y = Math.floor(i / 8) * 128; i++; teile.push(`<g transform="translate(${x} ${y})">${v}</g>`); atlas[k] = [x, y, x + 128, y + 128]; writeFileSync(join(OUT, 'symbole', `${k}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><g ${STIL}>${v}</g></svg>\n`) }
i = 0; for (const [k, v] of Object.entries(WEIT)) { const x = i * 256, y = 256; i++; teile.push(`<g transform="translate(${x} ${y})">${v}</g>`); atlas[k] = [x, y, x + 256, y + 128]; if (k === 'start_stop') writeFileSync(join(OUT, 'symbole', `${k}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 128"><g ${STIL}>${v}</g></svg>\n`) }
const H2 = 384, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H2}" viewBox="0 0 ${B} ${H2}"><g ${STIL}>${teile.join('')}</g></svg>`
writeFileSync(join(OUT, 'symbole_atlas.svg'), svg + '\n')
for (const k in atlas) { const [a, b, c, d] = atlas[k]; atlas[k] = [a / B, b / H2, c / B, d / H2] }
writeFileSync(join(OUT, 'symbole_atlas.json'), JSON.stringify({ breite: B, hoehe: H2, felder: atlas }, null, 1) + '\n')
const alpha = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).raw().toBuffer()
const weiss = Buffer.alloc(B * H2 * 4, 255); for (let p = 0; p < B * H2; p++) weiss[p * 4 + 3] = alpha[p]
const roh = { raw: { width: B, height: H2, channels: 4 } }
await sharp(weiss, roh).webp({ lossless: true, effort: 6, exact: true }).toFile(join(OUT, 'symbole_atlas.webp'))
await sharp(weiss, roh).resize(512).webp({ quality: 40, alphaQuality: 90, effort: 6 }).toFile(join(OUT, 'symbole_atlas_lite.webp'))

// ---- Beispielanzeigen ----
const bsp = { aus: { an: false }, bereit: { temperatur: 0, zeit: '00:00', tempo: 0 }, kochen: { temperatur: 100, zeit: '12:30', tempo: 1, zeichen: ['temp', 'wlan'] }, anbraten: { temperatur: 130, zeit: '07:00', tempo: 1, zeichen: ['temp', 'pfanne', 'links'] }, waage: { gewicht: 250, zeit: '00:00', tempo: ' ' }, deckel: { temperatur: 0, zeit: '00:00', tempo: 0, zeichen: ['deckel'] } }
for (const [k, z] of Object.entries(bsp)) await sharp(Buffer.from(anzeigeSvg(z))).resize(512, 128).webp({ quality: 82, effort: 6 }).toFile(join(OUT, `display_${k}.webp`))

// ---- Rauschen (kachelbar) ----
const zufall = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296
function wertrauschen(w, h, gx, gy, saat) { // bilinear mit weicher Stufe, periodisch
  const r = zufall(saat); const g = Float32Array.from({ length: gx * gy }, () => r()); const o = new Float32Array(w * h), f = (t) => t * t * (3 - 2 * t)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w * gx, v = y / h * gy, a = Math.floor(u), b = Math.floor(v), s = f(u - a), t = f(v - b), q = (i, j) => g[((j % gy) + gy) % gy * gx + ((i % gx) + gx) % gx]; o[y * w + x] = (q(a, b) * (1 - s) + q(a + 1, b) * s) * (1 - t) + (q(a, b + 1) * (1 - s) + q(a + 1, b + 1) * s) * t }
  return o
}
const misch = (w, h, l) => { const o = new Float32Array(w * h); for (const [gx, gy, a, s] of l) wertrauschen(w, h, gx, gy, s).forEach((v, i) => { o[i] += v * a }); return o }
{ // Edelstahl: feiner Rundschliff, Streifen entlang u
  const w = 256, h = 512, n = misch(w, h, [[2, 512, .4, 7], [5, 384, .3, 11], [9, 512, .3, 3]]), rgb = Buffer.alloc(w * h * 3), orm = Buffer.alloc(w * h * 3)
  n.forEach((v, i) => { const c = 222 + (v - .5) * 30; rgb[i * 3] = c; rgb[i * 3 + 1] = c * .985; rgb[i * 3 + 2] = c * .962; orm[i * 3] = 255; orm[i * 3 + 1] = Math.max(0, Math.min(255, 78 + (v - .5) * 34)); orm[i * 3 + 2] = 255 })
  const r = { raw: { width: w, height: h, channels: 3 } }; await sharp(rgb, r).webp({ quality: 62, effort: 6 }).toFile(join(OUT, 'edelstahl_farbe.webp')); await sharp(orm, r).webp({ quality: 62, effort: 6 }).toFile(join(OUT, 'edelstahl_orm.webp'))
}
{ // Kunststoff: feine Narbung als Normalenkarte
  const w = 256, n = misch(w, w, [[64, 64, .6, 21], [110, 110, .4, 5], [28, 28, .5, 9]]), b = Buffer.alloc(w * w * 3), g = (x, y) => n[((y + w) % w) * w + (x + w) % w]
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const dx = (g(x - 1, y) - g(x + 1, y)) * .9, dy = (g(x, y + 1) - g(x, y - 1)) * .9, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 3; b[i] = (dx / l * .5 + .5) * 255; b[i + 1] = (dy / l * .5 + .5) * 255; b[i + 2] = (1 / l * .5 + .5) * 255 }
  await sharp(b, { raw: { width: w, height: w, channels: 3 } }).webp({ quality: 55, effort: 6 }).toFile(join(OUT, 'kunststoff_normal.webp'))
}
{ // Dampf: weiche Schwaden mit Alphakanal
  const w = 192, h = 288, n = misch(w, h, [[4, 5, .5, 31], [8, 11, .3, 17], [17, 23, .2, 13]]), b = Buffer.alloc(w * h * 4, 255)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y / h, m = .5 + .09 * Math.sin(v * 6.5 + 1), br = .10 + .20 * (1 - v), q = (x / w - m) / br, huelle = Math.exp(-q * q) * Math.min(1, (1 - v) * 7) * Math.min(1, v * 3.2); b[(y * w + x) * 4 + 3] = Math.max(0, Math.min(255, huelle * Math.max(0, n[y * w + x] * 1.9 - .45) * 215)) }
  await sharp(b, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 40, alphaQuality: 70, effort: 6 }).toFile(join(OUT, 'dampf.webp'))
}
console.log('Texturen fertig')
