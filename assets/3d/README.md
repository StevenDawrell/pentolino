# 3D-Modell der Küchenmaschine „compact“ (SMCC 1100 A1)

Selbst konstruiertes, animierbares Modell samt Zubehör als Bedienhilfe. Die App zeigt daraus vorab gerenderte Bilder (`src/app-bilder.mjs`), kein WebGL.

| Datei | Größe | Inhalt |
|---|---|---|
| `models/compact.glb` | 1339 KB (gzip 858) | 139.700 Dreiecke, 29 Clips |
| `models/compact-lite.glb` | 426 KB (gzip 228) | 35.100 Dreiecke, dieselben Knoten, Materialnamen und 29 Clips |
| `textures/` | rund 100 KB | Tastensymbole (SVG, Atlas), Beispielanzeigen, Edelstahl, Kunststoff, Dampf |
| `preview/` | | Vorschauseite, Laufzeithilfe `compact.mjs`, Kochschritte `schritte.mjs` |
| `renders/` | 174 KB | sechs Kontrollbilder |
| `src/` | | Bau-, Prüf- und Exportskripte |

Vorschau: `python3 -m http.server -d assets/3d` und `http://localhost:8000/preview/` öffnen.

## Kochschritte

`preview/schritte.mjs` legt je Schritt Clip, Standbildzeit, Kamera, Anzeige und Hervorhebung fest. Kamera in Metern, senkrechter Bildwinkel 26°, ausgelegt für 4:3. Beide Fassungen enthalten alles dafür.

| Schritt | Clip | Standbild | Kamera → Blickziel |
|---|---|---|---|
| `einwiegen` | `gemuese_einfuellen` | 1,75 s | .22, .86, .86 → 0, .165, .03 |
| `deckel_auf` | `deckel_abnehmen` | 2,0 s | .42, .72, 1.12 → 0, .185, 0 |
| `deckel_zu` | `deckel_aufsetzen` | 2,7 s | .3, .8, .98 → 0, .17, 0 |
| `ruehraufsatz` | `ruehraufsatz_aufstecken` | 1,35 s | .24, .84, .9 → 0, .19, 0 |
| `anbraten` | `anbraten` | 0,5 s | .07, 1.13, .4 → 0, .15, .035 |
| `ruehren` | `ruehren` | 0,5 s | .14, .92, .62 → 0, .15, .03 |
| `ruehren_mit_aufsatz` | `messer_rechtslauf` + Knoten `ruehraufsatz` | 0,12 s | .1, 1.03, .52 → 0, .15, .035 |
| `dampfgaren` (Kocheinsatz) | `kocheinsatz_einsetzen` | 2,15 s | .24, .82, .92 → 0, .19, 0 |
| `dampfgaren_aufsatz` | `dampfgaren` | 1,5 s | .5, .62, 1.62 → 0, .235, 0 |
| `turbo` | `messer_rechtslauf`, Tempo 8 | 0,1 s | .07, 1.13, .4 → 0, .15, .035 |
| `umfuellen` | `umfuellen` | 4,2 s | .3, .66, 1.72 → .08, .19, .02 |
| `einschalten` | `geraet_einschalten` | 0,4 s | .98, .4, .42 → .03, .12, -.02 |

Bei Anbraten, Rühren und Turbo ist der Deckel wie am echten Gerät zu; `durchsicht()` macht ihn durchscheinend.

## Einbau (Preact, three.js 0.188)

```js
import { WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, HemisphereLight, Timer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { useEffect, useRef } from 'preact/hooks'
import { starteCompact } from './compact.mjs'
import { zeigeSchritt } from './schritte.mjs'

export function Geraet({ url, schritt }) {
  const ref = useRef(null)
  useEffect(() => {
    let weg = false
    const r = new WebGLRenderer({ canvas: ref.current, antialias: true, alpha: true })
    r.setSize(ref.current.clientWidth, ref.current.clientHeight, false)
    const szene = new Scene(), kamera = new PerspectiveCamera(26, ref.current.clientWidth / ref.current.clientHeight, 0.05, 20), uhr = new Timer()
    szene.add(new HemisphereLight(0xffffff, 0x777777, 3), new DirectionalLight(0xffffff, 3))
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then((g) => {
      if (weg) return
      szene.add(g.scene)
      const geraet = starteCompact(g, { dampf: 0x8e979f })
      zeigeSchritt(geraet, schritt, { kamera, laufen: !matchMedia('(prefers-reduced-motion: reduce)').matches })
      r.setAnimationLoop(() => { uhr.update(); geraet.update(uhr.getDelta()); r.render(szene, kamera) })
    })
    return () => { weg = true; r.setAnimationLoop(null); r.dispose() }
  }, [url, schritt])
  return <canvas ref={ref} style={{ width: '100%', aspectRatio: '4 / 3' }} />
}
```

Für schöne Spiegelungen eine Umgebung aus Leuchtflächen ergänzen, siehe `preview/vorschau.mjs`. `compact.mjs` bietet: `spiele`, `zeige`, `ruhelage`, `leuchte(taste oder 'schalter')`, `anzeige`, `fuellstand(liter)`, `sichtbar`, `durchsicht`, `ein`, `update`.

Zu beachten:

- **Vor jedem Clip alle anderen stoppen** (`mixer.stopAllAction()`, macht `spiele` selbst). Clips enthalten nur Spuren, die von der Ruhelage abweichen.
- Zubehör, Zutaten, Schüssel und Dampf sind anfangs auf Größe 0,0001 (`userData.startSichtbar === false`). Sichtbar = Skalierung 1.
- Füllstand: Morph-Ziel 0 des Knotens `fluessigkeit`; `userData.literZuGewicht` nennt die Gewichte für 0 bis 1,5 l in Schritten von 0,1 l.
- Der Dampf ist weiß. Auf hellem Grund `dampf: 0x8e979f` setzen.
- **Größe:** three.js mit Lader und Decoder kommt mit rund 680 KB (gzip 172) dazu. In einer einzelnen HTML-Datei sind es mit Lite als Base64 (581 KB) etwa 1,25 MB mehr. Dort sind vorab gerenderte Bilder je Schritt die sparsame Wahl.

## Aufbau

Einheit Meter, Y oben, Vorderseite +Z, Ursprung mittig auf der Standfläche. Einbaulage = Ruhelage.

**Knoten:** `compact` →
`grundgeraet` (`bedienfeld`, `display`, `taste_*`, `messeraufnahme`, `silikonabdeckung`, `ueberlauf`, `aufnahme_details`, `schalter` → `schalter_licht`, `schalter_ring`, `kappe_pfeil`, `kabelaufwicklung`, `netzkabel`, `netzstecker`, `saugfuss_1` bis `_4`),
`mixbehaelter` (`entriegelungshebel`, `messereinsatz` → `messerdichtung`, `fluessigkeit`),
`deckel` (`deckeldichtung`, `messbecher`), `kocheinsatz` (`kocheinsatz_buegel`), `ruehraufsatz`, `spatel`, `handyhalter`, `dampfgarer_tief`, `_flach`, `_deckel`, `schuessel`, `schuessel_inhalt`, `kuerbis_1` bis `_6`, `kartoffel_1` bis `_4`, `zwiebel`, `wasserstrahl`, `mehl`, `dampf_1` bis `_3`.

**Tasten** (je eigenes Material `taste_…`): `menue`, `turbo`, `waage`, `linkslauf`, `temperatur`, `zeit`, `geschwindigkeit`, `auf`, `ab`, `start_stop`, `kochmuetze` (App-Verbindung).

**Materialien:** `gehaeuse_glanz`, `gehaeuse_matt`, `kunststoff_matt`, `kunststoff_teil`, `griff`, `deckel`, `hebel`, `schalter`, `schalter_licht`, `schwarz`, `gummi`, `silikon_dunkel`, `silikon_hell`, `edelstahl`, `klinge`, `stahl_hell`, `glas`, `display`, `klarkunststoff`, `keramik`, `wasser`, `fluessigkeit`, `beschriftung*`, `taste_*`, Zutaten, `dampf`.

**Display:** eigenes Netz, UV 0 bis 1, Seitenverhältnis 4:1. `src/anzeige.mjs` zeichnet Werte und Symbole auf ein Canvas.

**Clips** (30 Bilder/s; S = Schleife):
`geraet_einschalten` 2,4 s · `deckel_abnehmen`, `deckel_aufsetzen` 4,0 · `messbecher_abnehmen`, `messbecher_aufsetzen` 2,6 · `topf_herausnehmen`, `topf_einsetzen` 3,4 · `messer_entnehmen`, `messer_einsetzen` 7,4 · `kocheinsatz_einsetzen` 3,6 · `kocheinsatz_herausheben` 5,6 · `ruehraufsatz_aufstecken`, `ruehraufsatz_abnehmen` 3,2 · `wasser_einfuellen`, `gemuese_einfuellen` 4,0 · `mehl_einfuellen` 3,0 · `zutaten_einfuellen` 8,0 · `umfuellen` 6,4 · `ruehren`, `anbraten` 4,0 S · `messer_rechtslauf`, `messer_linkslauf` 1,0 S · `dampf_aufsteigen`, `dampfgaren` 3,0 S · `explosionsansicht`, `zusammenbau` 4,0 · `dampfgarer_aufsetzen`, `dampfgarer_abnehmen` 4,6 · `zubehoer_ansicht` 1,0 (Standbild)

## Neu bauen

Python 3.13 (`src/requirements.txt`) und Node 22 (`src/package.json`, Versionen festgelegt). Arbeitsordner außerhalb des Repos anlegen:

```sh
export BAU_NODE=/pfad/arbeit BAU_CACHE=/pfad/arbeit/cache   # package.json dorthin kopieren, npm install
S=assets/3d/src
node $S/texturen.mjs                # Symbole und Texturen
python $S/build.py beide            # Geometrie und Clips als Rohfassung
python $S/pruefe_clips.py std       # Durchdringungen (auch: lite)
node $S/optimize.mjs                # Meshopt, glTF-Validator, models/*.glb
node $S/build-preview.mjs [einzeldatei.html]
node $S/bilder.mjs                  # Kontrollbilder, braucht Playwright (Pfad über PLAYWRIGHT)
node $S/app-bilder.mjs [Szene …]    # bewegte Bilder für die App nach apps/app/src/assets/steps
node $S/probe/baue.mjs seite.html   # Probeseite: Topf mit Live-Füllstand in echtem 3D, noch nicht in der App
```

Der Export läuft ohne Blender. Blender öffnet die GLBs nur mit eingebautem Meshopt-Decoder, sonst die Rohfassung aus `BAU_CACHE` nehmen.

## Maße: Quellen und Schätzungen

- **Herstellerangabe:** Hülle 393 × 246,5 × 293 mm ohne Zubehör, Topf höchstens 1,5 l.
- **Aus Produktfotos zurückgerechnet (etwa ±3 mm):** Umriss, Topf, Griff, Deckel, Lage von Tasten, Display und Schalter. Fotos dienten nur zum Messen. Gegenprobe: Das errechnete Topfvolumen von rund 2,5 l passt zur Herstellerangabe.
- **Aus der Anleitung:** Teile, Tastenbelegung, Anzeigefelder, Abläufe.
- **Geschätzt:** Rückseite mit Kabelaufwicklung, Stecker, Tiefe der Topfmulde, Wandstärken, Topfunterseite, Höhenaufteilung des Dampfgaraufsatzes, Handhaltung beim Umfüllen, Displaywerte in den Kochschritten.
- **Vier Klingen:** Der Messereinsatz hat zwei gekreuzte Doppelklingen, so wie auf den Produktfotos.
- **Vereinfacht:** keine Innenteile, Tastensymbole neu gezeichnet, die Stelle des Logos bleibt leer.

## Rechte

Geometrie, Texturen und Symbole sind selbst konstruiert; Fotos, fremde 3D-Modelle und Logos sind nicht enthalten. Die MIT-Lizenz gilt für unsere eigene Konstruktion, räumt aber keine Design- oder Markenrechte Dritter am dargestellten Gerät ein. Zweck ist die Bedienhilfe. Pentolino ist unabhängig von Lidl und HOYER. Neben dem Modell anzeigen: „Gezeigt: Monsieur Cuisine compact, Gestaltung vom Hersteller. Pentolino ist unabhängig.“
