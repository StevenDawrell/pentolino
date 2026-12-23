# KI-Rezepte ohne Konto

Pentolino hat **keinen eigenen KI-Zugang** und braucht keinen API-Schlüssel. Stattdessen nutzt es die KI-App, die du ohnehin auf dem Handy hast.

```
 Pentolino                         deine KI-App
 ──────                         ────────────
 Wunsch, Vorrat, Stil   ──►  pentolino-auftrag.txt (Teilen)
                                   │
                                   ▼
                          Rezept als JSON
 Prüfung  ◄──  Teilen an Pentolino oder Einfügen
   │
   ├─ ok      → in die Bibliothek, kochen
   └─ Fehler  → pentolino-fix.md  ──►  dieselbe KI korrigiert
```

## Der Auftrag

`buildAiBrief()` in [`packages/recipe/src/ai.ts`](../packages/recipe/src/ai.ts) baut eine Markdown-Datei mit:

1. einer Kopfzeile in deiner Sprache: was die Datei ist und was du tun sollst,
2. den Regeln auf Englisch (versteht jede KI am zuverlässigsten): Gerätegrenzen, Füllmenge, Spritzschutz, Schritt-Typen,
3. einem JSON-Gerüst zum Ausfüllen,
4. deinem Wunsch, dem Vorrat, dem Stil und deinem Geschmacksprofil,
5. der Zielsprache mit Sonderregeln (z. B. Schweiz: „ss“ statt „ß“, „Rahm“ statt „Sahne“).

## Die Antwort

`extractRecipeJson()` findet das JSON in der Antwort, auch mit Text drumherum oder in einem Code-Block, und repariert typische Kopierfehler: typografische Anführungszeichen, Kommentare und Kommas am Ende. Danach läuft die normale Prüfung.

## Teilen auf den Plattformen

| Plattform | Auftrag senden | Antwort zurück |
|---|---|---|
| Android (App oder Web-App) | System-Teilen mit Datei | Teilen an Pentolino (`share_target`) oder Einfügen |
| iOS / iPadOS | System-Teilen | Einfügen |
| Desktop | Kopieren oder als Datei speichern | Einfügen oder Datei wählen |

Ob eine KI-App Dateien annimmt, hängt von der App ab. Klappt es nicht, kopiert Pentolino den Auftrag als Text.
