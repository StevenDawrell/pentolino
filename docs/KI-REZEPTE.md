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

Vor dem Teilen zeigt „Auftrag ansehen“ den ganzen Text. Es geht nichts mit, was dort nicht steht.

### Umschreiben

Statt eines neuen Gerichts kann der Auftrag ein Rezept aus der Bibliothek ändern lassen („ohne Milch“, „für 6“). Das Rezept steht darin als lesbare Liste mit bekannten Feldern, ohne den Link zur Quelle. Die Antwort kommt als eigenes Rezept dazu, das Original bleibt.

### Vom Foto

Das Foto hängst du in deiner KI-App an. Wo das Gerät Bilder teilen kann, geht es zusammen mit dem Auftrag; der Text liegt zusätzlich in der Zwischenablage, weil manche Apps neben einem Bild keinen annehmen. `photo.ts` zeichnet das Bild vorher neu, dabei fallen Ort, Zeit und Gerät aus den Bilddaten weg.

### Allergien und Ernährung

Allergien stehen als eigener Abschnitt vor allen Wünschen: Nichts davon darf ins Rezept, auch nicht als Teil eines anderen Produkts. **Pentolino prüft die Antwort nicht auf Allergene** und sagt das an der Antwort. Die Angaben liegen getrennt unter `pentolino.diet` nur auf dem Gerät und nicht in der Sicherung.

### Dampfgaraufsatz

Hast du in den Einstellungen angegeben, dass du den Dampfgaraufsatz hast, darf die KI ihn einplanen: 1 l Wasser in den Topf, die Zutaten mit `where: steamer` in den Aufsatz, dann `steam`. Sonst steht im Auftrag, dass es ihn nicht gibt.

## Die Antwort

`extractRecipeJson()` findet das JSON in der Antwort, auch mit Text drumherum oder in einem Code-Block, und repariert typische Kopierfehler: typografische Anführungszeichen, Kommentare und Kommas am Ende. Danach läuft die normale Prüfung.

## Teilen auf den Plattformen

| Plattform | Auftrag senden | Antwort zurück |
|---|---|---|
| Android (App oder Web-App) | System-Teilen mit Datei | Teilen an Pentolino oder Einfügen |
| iOS / iPadOS | System-Teilen | Einfügen |
| Desktop | Kopieren oder als Datei speichern | Einfügen oder Datei wählen |

Ob eine KI-App Dateien annimmt, hängt von der App ab. Klappt es nicht, kopiert Pentolino den Auftrag als Text.
