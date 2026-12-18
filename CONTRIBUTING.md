# Mitmachen bei Pentolino

Schön, dass du da bist! Jeder Beitrag hilft, ob Tippfehler oder neues Feature.

## Wobei wir gerade Hilfe brauchen

### 🌍 Übersetzungen prüfen
Die Texte auf Französisch, Italienisch, Spanisch und Englisch hat zunächst eine KI erstellt. **Sie müssen von Muttersprachlern gelesen werden.** Die Texte stehen in `packages/i18n/src/messages/`. Jede Datei ist eine flache Liste mit `'schlüssel': 'Text'`.

- Platzhalter wie `{g}` oder `{n}` bitte nicht übersetzen.
- Kurze, freundliche Sätze. Die App wird mit nassen Händen benutzt.
- `npm test` prüft, ob alle Schlüssel und Platzhalter vorhanden sind.

Eine neue Sprache anlegen: siehe [docs/SPRACHEN.md](docs/SPRACHEN.md).

### 📡 Gerät mitschneiden (Phase 1)
Du hast einen Monsieur Cuisine compact (SMCC 1100 A1)? Wir suchen Leute, die mit nRF Connect oder Wireshark mitschneiden, wie die offizielle App mit dem Gerät spricht. **Bitte nur am eigenen Gerät, und keine Zugangsdaten oder Konto-Tokens in Issues posten.**

### 🍲 Rezepte
Rezepte im [Pentolino-Format](docs/REZEPT-FORMAT.md) unter `examples/`. Sie müssen die Prüfung bestehen (`npm test` lädt alle Beispiele).

## Entwickeln

```bash
npm install
npm run dev      # App mit Simulator
npm run check    # Typen + Tests, bitte vor jedem Pull Request
```

- TypeScript strikt, keine neuen Laufzeit-Abhängigkeiten ohne guten Grund (die App soll klein und offline bleiben).
- Neue Logik bekommt einen Test, am besten gegen den Simulator.
- Kommentare und Doku auf Deutsch oder Englisch, beides ist okay.

## Verhalten

Sei freundlich. Kochen verbindet.
