# Rezept-Import

Unter *Rezepte → Einspielen* gibt es ein Feld für alles. `importRecipes(text)` in
[`packages/recipe/src/import.ts`](../packages/recipe/src/import.ts) erkennt das Format selbst:

1. **Webseite (HTML):** eingebettete schema.org-Daten, sonst der Text der Seite.
2. **JSON:** Pentolino-Rezept, auch mitten in einer KI-Antwort; schema.org-`Recipe`; JSON aus dem früheren
   Handy-Mockup. Mehrere als Liste oder `{"recipes": […]}`.
3. **Rezepttext** auf Deutsch, Englisch, Französisch, Italienisch oder Spanisch: mehrere Rezepte durch eine Zeile `---` getrennt.

Jedes Ergebnis läuft durch `validateRecipe`. Was die Umwandlung annehmen musste, steht als Hinweis dabei
(`IMPORT_NOTE_CODES`, übersetzt in `@pentolino/i18n`). Nichts ist auf einzelne Rezepte zugeschnitten.

Ist ein kochbares Rezept dabei, klappt das Textfeld weg, und die Ansicht zeigt alle Schritte mit ihren Werten. „Als JSON bearbeiten“ öffnet es wieder.

## Von einer Rezeptseite übernehmen

Viele Rezeptseiten laden ihren Inhalt erst per Script, und Browser verbieten der App den direkten Abruf fremder Seiten.
Deshalb gibt es zwei Wege:

- **Lesezeichen** (*Rezepte → Einspielen → Rezeptseite kopieren* in die Lesezeichenleiste ziehen): auf der Rezeptseite anklicken,
  dann in Pentolino „Aus Zwischenablage“. Es öffnet die Ansicht „Schritte“ und kopiert den Text, dazu die Seitendaten (siehe unten).
  Das Lesezeichen ändert sich nicht von selbst: Nach einem Update der App einmal neu in die Leiste ziehen.
- **Android-App:** Seite im Browser teilen, Pentolino wählen, „Rezept übernehmen“ antippen. Mit ↻ in der Bibliothek lädt man sie neu.
- **Datei teilen** (Android-App, Web-App auf Android): JSON, Text, Markdown oder HTML an Pentolino teilen. Eine Sicherung öffnet sich zum Laden.
- **Von Hand:** alles markieren, kopieren, einfügen, **Prüfen**. Auf monsieur-cuisine.com dabei in der voreingestellten Ansicht „Text“ bleiben:
  In „Schritte“ lassen sich Zeit, Temperatur, Stufe und Gewicht nicht markieren. Fehlen sie, sperrt Pentolino das Rezept (`values.missing`)
  und sagt, wie es geht. Lesezeichen und Android-App lesen „Schritte“ vollständig und sind am genauesten.

### Seitendaten

Auf monsieur-cuisine.com zeigt eine Seite immer nur eine Portionsgröße. Alle Größen mit Gewicht, Zeit, Temperatur und Stufe hat sie schon geladen.
Lesezeichen und Android-App hängen diese Daten als eine Zeile an den Text an. Sie lesen nur, was die geöffnete Seite ohnehin
im Speicher hat, rufen nichts ab und brauchen kein Konto. Mitgenommen werden nur die Felder aus `PAGE_FIELDS`.

[`import-page.ts`](../packages/recipe/src/import-page.ts) macht daraus je Größe einen Rezepttext, den der Textleser wie jeden anderen liest. So entstehen die
Werte aus der Ansicht „Schritte“ für jede Größe, ohne dass die App Mengen schätzt. Das Ergebnis steht in `sizes` ([Rezeptformat](REZEPT-FORMAT.md#portionen)).

- Ist das Rezept für den Compact („MC compact“ auf der Seite), gilt jede Größe so, wie sie dort steht.
- Bei Rezepten für größere Geräte fallen Größen weg, die nicht in den Topf passen, und ein Hinweis nennt sie (`sizes_left`). Passt keine, rechnet der Import auf so viele Portionen herunter, wie hineingehen (`fill_reduced`).
- `fromPage` am Ergebnis sagt, dass die Werte aus diesen Daten stammen. Die Ansicht zeigt es an und bietet dafür keine Korrektur durch die KI an.
- Gehören die Daten zu einer anderen Seite, sind sie unlesbar oder ohne Programme, zählt nur der Text.
- Baut der Anbieter seine Seite um, findet das Skript nichts mehr. Dann bleibt es beim Text der Ansicht „Schritte“, und es gibt nur die angezeigte Größe.

## Was der Textleser versteht ([`import-text.ts`](../packages/recipe/src/import-text.ts))

- **Zutaten:** „60 g Zwiebeln“, „Zwiebeln 60 g“ oder Name und Menge in zwei Zeilen, Brüche (`1/2`, `1 1/2`, `½`), Gruppen in
  GROSSBUCHSTABEN, Gruppe ZUBEHÖR. Ohne Menge gilt `taste` (nach Geschmack), eine Messerspitze als `pinch`.
- **Einstellungen im Fließtext:** `5 Sekunden/Stufe 5`, `Linkslauf/90 °C/10 Minuten/Stufe 1`, `Stufe 4-8`,
  `Anbrat-Taste/120 °C/4 Minuten`, `Turbo-Taste/2 Sekunden`, `Dampfgar-Taste`. „3 Stunden marinieren“ ist kein Maschinenschritt.
- **Thermomix-Schreibweise:** `20 Min./Varoma/Stufe 1`, `3 Min./Teigstufe`, `15 Min./100 Grad/Sanftrührstufe`, `Stufe 3,5`, `2 Sek./Turbo`,
  auch mit Komma oder „bei“ und „auf“ statt Schrägstrich. Mixtopf, Gareinsatz, Garkörbchen und Varoma-Behälter kennt er als Orte.
- **Nummerierte Ansicht:** je Schritt Nummer, Kurztitel, Text, dann Programm und Werte in eigenen Zeilen, z. B.
  `Waage` + `250g` oder `Manuelles Kochen` + `0℃` + `15Sek.` + `4` + `Rechts`. `0℃` heißt ohne Heizen.
- **Orte:** Topf, Kocheinsatz, Dampfgaraufsatz, Schüssel daneben. Ohne Angabe gilt der letzte Ort.
- **Zuordnung:** „Brühe“ trifft „Gemüsebrühe“, „Hähnchen“ trifft „Hähnchenbrust“; „Alles“ und „die Gewürze“ nehmen, was übrig ist.
- **Teilmengen** („1/2 TL Salz“) und Mengen, die nur in den Schritten stehen („1000 g Wasser“).

## Andere Sprachen

`detectLang` erkennt die Sprache einmal je Rezept an häufigen Wörtern. Deutsch gilt, solange keine andere deutlich vorne liegt.
Danach zählt nur die Wörtertabelle dieser Sprache ([`import-words.ts`](../packages/recipe/src/import-words.ts)), gelesen von
[`import-steps.ts`](../packages/recipe/src/import-steps.ts). Schritttexte bleiben, wie sie sind; `lang` im Rezept nennt die Sprache (bei Deutsch fehlt es wie bisher).

| | Einstellungen | Linkslauf | Kneten, sanft rühren | Mengen |
|---|---|---|---|---|
| Englisch | `10 min/100°C/speed 1`, `on speed 5 for 10 seconds` | `reverse`, `anti-clockwise` | `dough mode`, `spoon` | `tbsp`, `tsp`, `oz`, `lb`, `1,500 g` |
| Französisch | `10 min/100°C/vitesse 1`, `1h10` | `sens inverse`, `marche à gauche` | `pétrin`, `mijotage` | `c. à s.`, `càc`, `cs`, `1 500 g` |
| Italienisch | `10 min./100°C/vel. 1`, `10 min 100° vel 1` | `antiorario` | `spiga`, `soft` | `cucchiai`, `q.b.`, `etto` |
| Spanisch | `10 min/100°C/vel 1`, `10’, 100º` | `giro a la izquierda`, `giro inverso` | `espiga`, `cuchara` | `cucharadas`, `cdta.`, `al gusto` |

- **Umgerechnet** wird nur Eindeutiges: oz, lb und °F. Das Original steht bei der Zutat, °F als Hinweis (`fahrenheit`).
- **Tassen, Gläser, fl oz** haben kein festes Gewicht. Sie bleiben Stück mit dem Maß am Namen, dazu kommt der Hinweis `volume`.
  Steht das Gewicht dabei („1 cup (120 g)“), gilt das.
- **Kochen ohne Temperatur** („cook 10 min/speed 1“) bliebe kalt. Es wird ein Handgriff mit Hinweis `unread`.
- **Werte in eigenen Zeilen:** Programmnamen stammen aus den Anleitungen der Schwestergeräte (Englisch, Französisch, Spanisch) und den
  Bezeichnungen der App. Für Italienisch gibt es keinen Beleg, dort gelten nur die Wörter der App. Unbekannte Programme mit vollständigen
  Werten werden übernommen und gemeldet (`program`), sonst bleiben sie als Text stehen (`unread`).
- Portugiesisch und Niederländisch erkennt der Leser, um sie nicht falsch zu verstehen, liest sie aber nicht.

## Annahmen und Grenzen

- Fehlt eine Zeit, nimmt der Leser 1 min an, beim Dampfgaren 20 min, und sagt das.
- „Die Stufe schrittweise auf Stufe 7 erhöhen“ wird zur Endstufe (`ramp_to`) des Programms daneben. Das Programm „Rampe“ nennt nur
  Intervalle: je Intervall 10 s und eine Stufe höher, 4 Intervalle sind Stufe 4–7, 6 sind Stufe 3–8.
- „Varoma“ wird zu Dampfgaren, beim Einkochen, Dünsten und Anbraten zu 120 °C. Das steht als Hinweis dabei.
- Bei Mengenspannen („80–100 g“) zählt der kleinere Wert, die Spanne steht bei der Zutat.
- Ist die Seite für ein anderes Gerät (smart, connect, trend, plus), steht das als Hinweis dabei.
- Kneten kürzt der Leser auf 90 s, so lange läuft das Programm am Compact. Beim Kochen gilt dieselbe Grenze auch für ältere Rezepte.
- Halbe Stufen rundet er auf, mit Hitze oder im Linkslauf ab, mindestens auf Stufe 1.
- Schritte mit Backofen, Pfanne, Herd, Grill oder Mikrowelle bleiben Handgriffe, außer im Satz steht eine Einstellung fürs Gerät.
- Bleiben Zeit, Temperatur oder Stufe nur als Text stehen, meldet er das (`unread`), auch in anderen Sprachen.
- Die Anbrat-Taste nennt keine Stufe. Daraus wird Stufe 1 im Linkslauf.
- Wird nur ein Teil entnommen („die Hälfte umfüllen“), gilt der Topf vorsichtshalber weiter als voll.
- Andere Sprachen als die fünf der App versteht der Textleser nicht. Dafür hilft der Weg über die KI.
- Zutaten in gemischten Sätzen werden nicht immer zugeordnet. Dann erscheint die Warnung, dass eine Zutat in keinem Schritt
  vorkommt; nachbessern lässt sich das mit **Als JSON bearbeiten**.

## Testdaten

`packages/recipe/test/fixtures/` und `examples/kartoffel-lauch-suppe.txt` enthalten nur selbst erfundene Rezepte.
**Keine fremden Rezepttexte einchecken**, auch nicht als Testdaten.
