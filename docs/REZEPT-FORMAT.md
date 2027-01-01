# Rezeptformat `mc-compact-recipe/1`

Ein Pentolino-Rezept ist eine JSON-Datei. Das maschinenlesbare Schema liegt in
[`packages/recipe/schema/mc-compact-recipe-1.schema.json`](../packages/recipe/schema/mc-compact-recipe-1.schema.json).
Die Prüfung in der App (`validateRecipe`) geht weiter als das Schema: Sie kennt die Gerätegrenzen und die Sicherheitsregeln.

## Aufbau

```json
{
  "schema": "mc-compact-recipe/1",
  "lang": "de",
  "title": "Kürbis-Ingwer-Suppe",
  "servings": 4,
  "ingredients": [
    { "id": "kuerbis", "name": "Hokkaido in Stücken", "amount": 500, "unit": "g", "base": true },
    { "id": "salz", "name": "Salz", "amount": 10, "unit": "g" }
  ],
  "steps": [
    { "type": "weigh", "ingredient": "kuerbis" },
    { "type": "cook", "time_s": 1200, "temp_c": 100, "speed": 1, "reverse": true },
    { "type": "reduce", "time_s": 900, "temp_c": 100, "speed": 1, "target_g": 1250, "cup": "off" },
    { "type": "season", "ingredient": "salz", "percent": 0.9 }
  ]
}
```

Ein vollständiges Beispiel: [`examples/kuerbis-ingwer-suppe.json`](../examples/kuerbis-ingwer-suppe.json).

## Zutaten

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ✓ | Kurze, eindeutige Kennung, auf die Schritte verweisen |
| `name` | ✓ | Anzeigename in der Sprache des Rezepts |
| `amount` | ✓ | Menge für `servings` Portionen |
| `unit` | ✓ | `g`, `ml`, `pc` (Stück), `tbsp` (EL), `tsp` (TL), `pinch` (Prise), `taste` (nach Geschmack, `amount` ist dann 1) |
| `base` | | Hauptzutat. Weicht das Abgewogene um mehr als 5 % ab, rechnet die App den Rest um. Höchstens eine. |
| `note` | | Hinweis, z. B. „geschält“ |

Einheiten sind sprachneutral. Die App zeigt sie übersetzt an („EL“, „c. à s.“, „cucchiaio“ …).

## Portionen

`servings` nennt, für wie viele Portionen Zutaten und Schritte gelten. Nennt die Quelle mehrere Größen, steht jede weitere in `sizes`, mit eigenen Mengen, Zeiten und Gefäßen:

```json
"sizes": [
  { "servings": 2, "ingredients": [ … ], "steps": [ … ] }
]
```

- **Umrechnen:** Für jede andere Zahl nimmt die App die nächstliegende Größe und rechnet deren Mengen um, bei Gleichstand die größere. Garzeiten bleiben dabei gleich, das steht als Hinweis da.
- **Dampfwasser** und das Wasser unter dem Kocheinsatz wachsen nicht mit: Wie viel es braucht, hängt an der Garzeit, nicht an den Portionen. Kocht das Wasser danach im Essen mit, rechnet die App es mit um, aber nie unter 500 g.
- **Meiste Portionen:** so viele, wie in den Topf passen. Beim Dampfgaren und im Kocheinsatz ist außerdem bei der größten Größe des Rezepts Schluss, weil mehr nicht sicher gar würde.
- **Original für den Compact:** Steht `"device": "compact"` im Rezept, gelten seine Mengen unverändert bis 1800 g statt bis 1500 g, denn manche Herstellerrezepte machen den Topf etwas voller als die Anleitung. Darüber kommt nur ein Hinweis (`fill.full`). Was die App selbst umrechnet, bleibt immer bei höchstens 1500 g.
- **Prüfung:** Jede Größe muss für sich stimmen, sonst kommt der Fehler `sizes.invalid`.
- **Bearbeiten:** Ändert man Zutaten, Schritte oder Portionen von Hand, fallen die anderen Größen weg.

## Schritte

| `type` | Was passiert |
|---|---|
| `weigh` | Zutat auf die Waage. Die App schaltet weiter, sobald das Gewicht stimmt. Optional `amount` (Teilmenge) und `where`: `basket` (Kocheinsatz), `steamer` (Dampfgaraufsatz), `aside` (Schüssel daneben). Aufsatz und Schüssel wiegt die App nicht, dort bestätigt man von Hand. |
| `season` | Würzen mit `percent` vom aktuellen Inhalt (0,1–3 %). Die Salz-Vorliebe des Nutzers wird eingerechnet. |
| `manual` | Handgriff ohne Maschine, `text` ist Pflicht. `empties: true`, wenn der Topf danach leer ist |
| `chop`, `mix`, `blend`, `cook`, `saute`, `steam`, `knead`, `turbo` | Maschinenschritt |
| `reduce` | Einkochen, bis die Waage `target_g` zeigt. `time_s` ist die Obergrenze. |

Felder der Maschinenschritte:

| Feld | Grenzen |
|---|---|
| `time_s` | 1–5400 s (90 min), **ab Stufe 7 höchstens 600 s** |
| `temp_c` | 37–130 °C, weglassen = ohne Hitze. Bei `steam` verboten (das Gerät regelt selbst) |
| `speed` | 1–10. **Mit `temp_c` oder `reverse` höchstens 3**: Darüber begrenzt das Gerät, die Prüfung warnt. Über 60 °C ist mehr als 6 ein Fehler |
| `ramp_to` | Langsam bis zu dieser Stufe hochfahren, größer als `speed` |
| `reverse` | Linkslauf: rührt, ohne zu schneiden |
| `cup` | `on` = Messbecher drauf, `off` = weg, damit Dampf entweicht |
| `target_g` | Nur bei `reduce`: 100–1500 g, Temperatur mindestens 90 °C |
| `text` | Kurzer Tipp, wird angezeigt und angesagt |

`turbo` ist nur bis 10 s und nur bei kaltem Inhalt erlaubt.

## Füllmenge

Gezählt wird, was in `g` und `ml` gleichzeitig im Topf liegt (1 ml ≈ 1 g), Schritt für Schritt. Kocheinsatz zählt mit, Dampfgaraufsatz und Schüssel daneben nicht. Nach `empties` beginnt es wieder bei null. Zutaten ohne `weigh`-Schritt zählen vorsichtshalber von Anfang an. Der 2-l-Topf fasst **höchstens 1500 g**. Ab 1400 g warnt die Prüfung. Für Originale des Compact gilt die Grenze unter [Portionen](#portionen).

## Andere Quellen

Rezepttext, Webseiten und schema.org-Daten wandelt der [Rezept-Import](REZEPT-IMPORT.md) in dieses Format um.

## Fehlercodes

Jede Meldung hat einen Code, einen Pfad (z. B. `steps[3].speed`) und Parameter. Die App übersetzt sie in die Sprache des Nutzers. Die vollständige Liste steht in `ISSUE_CODES` in [`validate.ts`](../packages/recipe/src/validate.ts).
