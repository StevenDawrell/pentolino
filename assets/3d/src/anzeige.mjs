// Eigene 7-Segment-Anzeige fuer das Display-Mesh (UV 0..1, Seitenverhaeltnis 4:1).
// Laeuft im Browser (Canvas) und in Node (SVG fuer die Beispieltexturen).
export const BREITE = 512, HOEHE = 128
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' }
const n = (v) => Math.round(v * 100) / 100
/** Ein Segment als Sechseck-Pfad; x,y = linke obere Ecke der Ziffer, b x h = Groesse, d = Strichdicke. */
function segment(s, x, y, b, h, d) {
  const g = 1.2, q = d / 2, m = y + h / 2
  const waag = (yy) => `M${n(x + q + g)} ${n(yy)}l${n(q)} ${n(-q)}h${n(b - 2 * d - 2 * g)}l${n(q)} ${n(q)}l${n(-q)} ${n(q)}h${n(-(b - 2 * d - 2 * g))}z`
  const senk = (xx, y0, y1) => `M${n(xx)} ${n(y0 + g)}l${n(q)} ${n(q)}V${n(y1 - q - g)}l${n(-q)} ${n(q)}l${n(-q)} ${n(-q)}V${n(y0 + q + g)}z`
  return { a: waag(y + q), g: waag(m), d: waag(y + h - q), f: senk(x + q, y + q, m), b: senk(x + b - q, y + q, m), e: senk(x + q, m, y + h - q), c: senk(x + b - q, m, y + h - q) }[s]
}
function ziffern(text, x, y, b, h, d, abst) {
  let p = ''
  for (const z of text) {
    if (z === ':') { p += `M${x} ${y + h * .3}h${d}v${d}h${-d}zM${x} ${y + h * .62}h${d}v${d}h${-d}z`; x += d + abst; continue }
    for (const s of SEG[z] ?? '') p += segment(s, x, y, b, h, d)
    x += b + abst
  }
  return p
}
const MM = Object.freeze({ // kleine Zusatzzeichen als Linienpfade, 24er Raster
  grad: 'M4 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M22 5a7 7 0 1 0 0 11', g: 'M15 6a5 5 0 1 0 0 8M15 4v13a5 5 0 0 1-9 2',
  min: 'M1 17V9m0 1.500q2.500-3 5 0v6.500m0-6.500q2.500-3 5 0v6.500M15 9v8M15 5v.5M19 17V9m0 1.500q3-3 6 0v6.500', wlan: 'M3 10q9-8 18 0M7 14q5-4.500 10 0M12 18.500v.5',
  deckel: 'M4 9h13v9q0 3-3 3H7q-3 0-3-3zM17 11h4v6h-4M3 6l13-2M10.500 12v4M10.500 18.500v.5', temp: 'M9 14V5a2.500 2.500 0 0 1 5 0v9a4 4 0 1 1-5 0M18 4l2 2l3-4',
  kneten: 'M4 15q-1-7 6-7q3-4 7 0q4 4 0 8q-6 5-13-1M3 20L21 5', dampf: 'M7 20q-4-4 0-8t0-8M13 20q-4-4 0-8t0-8M19 20q-4-4 0-8t0-8', pfanne: 'M3 13h13q0 6-6.500 6T3 13M16 13h7M6 9q-1.500-2 0-4M11 9q-1.500-2 0-4',
  ruehr: 'M12 3v12M5 8v11h5M19 8v11h-5M5 12H3M5 16H3M19 12h2M19 16h2M2 2l20 20', links: 'M8 5L4 8l4 3M4 8h12q4 0 4 4M16 19l4-3l-4-3M20 16H8q-4 0-4-4'
})
/** Pfadliste fuer einen Anzeigezustand.
 *  zustand: { an, temperatur, zeit:'12:30', tempo, zeichen:['links','wlan',...] }; Waage: { gewicht, zielgewicht }.
 *  Belegung nach Anleitung 8.5: links Temperatur bzw. Zielgewicht, Mitte Zeit bzw. Gewicht, rechts Stufe. Ohne Temperatur steht links "--". */
export function anzeigePfade(zustand = {}) {
  const { an = true, temperatur, gewicht, zielgewicht, zeit = '00:00', tempo = '0', zeichen = [] } = zustand, waage = gewicht !== undefined, vier = (v) => String(v ?? '').padStart(4).slice(-4)
  if (!an) return { flaechen: [], linien: [] }
  const f = [ziffern(waage ? vier(zielgewicht) : vier(+temperatur ? temperatur : '--'), 18, 56, 30, 58, 7, 8), ziffern(waage ? vier(gewicht) : zeit, waage ? 217 : 210, 56, 30, 58, 7, 8), ziffern(waage ? '' : String(tempo).padStart(2).slice(-2), 398, 56, 30, 58, 7, 8)]
  const l = [], z = (name, x, y, s = 1.35) => l.push({ d: MM[name], x, y, s })
  if (!waage) { z('grad', 170, 52); z('min', 364, 52, .95) } else { z('g', 368, 84); if (zielgewicht !== undefined) z('g', 170, 84) }
  const ort = { deckel: 26, temp: 74, kneten: 150, dampf: 214, pfanne: 262, ruehr: 372, links: 424, wlan: 474 }
  for (const k of zeichen) if (ort[k] !== undefined) z(k, ort[k], k === 'wlan' ? 82 : 8, k === 'wlan' ? 1.2 : 1.6)
  return { flaechen: f, linien: l }
}
export const FARBE = '#cfe0ff', GRUND = '#0b1020'
/** Zeichnet den Zustand auf eine 2D-Zeichenflaeche (z. B. CanvasTexture). */
export function zeichneAnzeige(ctx, zustand, { farbe = FARBE, grund = GRUND } = {}) {
  const { width: w, height: h } = ctx.canvas; ctx.setTransform(w / BREITE, 0, 0, h / HOEHE, 0, 0)
  ctx.fillStyle = zustand?.an === false ? '#05060a' : grund; ctx.fillRect(0, 0, BREITE, HOEHE)
  const p = anzeigePfade(zustand); ctx.fillStyle = ctx.strokeStyle = farbe; ctx.lineWidth = 1.9; ctx.lineCap = ctx.lineJoin = 'round'
  for (const d of p.flaechen) ctx.fill(new Path2D(d))
  for (const { d, x, y, s } of p.linien) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.stroke(new Path2D(d)); ctx.restore() }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
export function anzeigeSvg(zustand, { farbe = FARBE, grund = GRUND } = {}) {
  const p = anzeigePfade(zustand)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BREITE} ${HOEHE}"><rect width="${BREITE}" height="${HOEHE}" fill="${zustand?.an === false ? '#05060a' : grund}"/><g fill="${farbe}">${p.flaechen.map((d) => `<path d="${d}"/>`).join('')}</g><g fill="none" stroke="${farbe}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${p.linien.map(({ d, x, y, s }) => `<path transform="translate(${x} ${y}) scale(${s})" d="${d}"/>`).join('')}</g></svg>`
}
