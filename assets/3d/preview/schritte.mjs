// Kochschritte: je Schritt der Clip im Modell, die Stelle fuer ein Standbild (Sekunden), Kamera, Anzeige und Hervorhebung.
// Kamera in Metern (glTF: Y oben, Vorderseite +Z), senkrechter Bildwinkel 26 Grad, ausgelegt fuer 4:3.
export const SCHRITTE = {
  einwiegen: { clip: 'gemuese_einfuellen', bild: 1.75, pos: [.22, .86, .86], ziel: [0, .165, .03], taste: 'waage', anzeige: { gewicht: 250 } },
  deckel_auf: { clip: 'deckel_abnehmen', bild: 2.0, pos: [.42, .72, 1.12], ziel: [0, .185, 0], anzeige: { zeichen: ['deckel'] } },
  deckel_zu: { clip: 'deckel_aufsetzen', bild: 2.7, pos: [.3, .8, .98], ziel: [0, .17, 0], anzeige: { zeichen: ['deckel'] } },
  ruehraufsatz: { clip: 'ruehraufsatz_aufstecken', bild: 1.35, pos: [.24, .84, .9], ziel: [0, .19, 0], anzeige: { zeichen: ['deckel'] } },
  anbraten: { clip: 'anbraten', bild: .5, pos: [.07, 1.13, .4], ziel: [0, .15, .035], durchsicht: true, anzeige: { temperatur: 130, zeit: '07:00', tempo: 1, zeichen: ['temp', 'pfanne'] } },
  ruehren: { clip: 'ruehren', bild: .5, pos: [.14, .92, .62], ziel: [0, .15, .03], durchsicht: true, taste: 'linkslauf', anzeige: { temperatur: 90, zeit: '12:30', tempo: 1, zeichen: ['temp', 'links'] } },
  ruehren_mit_aufsatz: { clip: 'messer_rechtslauf', bild: .12, pos: [.1, 1.03, .52], ziel: [0, .15, .035], durchsicht: true, zusatz: ['ruehraufsatz'], tempo: 3, anzeige: { zeit: '02:30', tempo: 3 } },
  dampfgaren: { clip: 'kocheinsatz_einsetzen', bild: 2.15, pos: [.24, .82, .92], ziel: [0, .19, 0], anzeige: { zeit: '15:00', tempo: '', zeichen: ['dampf'] } },
  dampfgaren_aufsatz: { clip: 'dampfgaren', bild: 1.5, pos: [.5, .62, 1.62], ziel: [0, .235, 0], anzeige: { zeit: '15:00', tempo: '', zeichen: ['dampf'] } },
  turbo: { clip: 'messer_rechtslauf', bild: .1, pos: [.07, 1.13, .4], ziel: [0, .15, .035], durchsicht: true, taste: 'turbo', tempo: 8, anzeige: { zeit: '00:05', tempo: 10, zeichen: ['ruehr'] } },
  umfuellen: { clip: 'umfuellen', bild: 4.2, pos: [.3, .66, 1.72], ziel: [.08, .19, .02], anzeige: { zeichen: ['deckel'] } },
  einschalten: { clip: 'geraet_einschalten', bild: .4, pos: [.98, .4, .42], ziel: [.03, .12, -.02], taste: 'schalter', anzeige: { an: false } }
}

let alt = null
/** Schritt einstellen. laufen=false zeigt das Standbild, laufen=true spielt den Clip. kamera/steuerung (OrbitControls) sind freiwillig. */
export function zeigeSchritt(geraet, name, { kamera, steuerung, laufen = false } = {}) {
  const s = SCHRITTE[name]; if (!s) throw new Error(`Schritt fehlt: ${name}`)
  beendeSchritt(geraet); alt = s
  if (laufen) geraet.spiele(s.clip, { tempo: s.tempo ?? 1 }); else geraet.zeige(s.clip, s.bild)
  geraet.durchsicht(s.durchsicht ? .16 : 1); for (const k of s.zusatz ?? []) geraet.sichtbar(k, true)
  geraet.anzeige({ zeit: '00:00', tempo: 0, ...s.anzeige }); if (s.taste) geraet.leuchte(s.taste, 1)
  if (kamera) { kamera.position.set(...s.pos); kamera.lookAt(...s.ziel) }
  if (steuerung) { steuerung.target.set(...s.ziel); steuerung.update() }
  return s
}
/** Alles zuruecknehmen, was der letzte Schritt gesetzt hat. */
export function beendeSchritt(geraet) { geraet.ruhelage(); if (alt) { if (alt.taste) geraet.leuchte(alt.taste, 0); for (const k of alt.zusatz ?? []) geraet.sichtbar(k, false) } geraet.durchsicht(1); alt = null }
