# Sprachen

Pentolino richtet sich nach den Ländern, in denen es den Monsieur Cuisine gibt.

## Welle 1 (eingebaut)

| Region | Text | Besonderheit |
|---|---|---|
| de-DE, de-AT | Deutsch | Zahlen `1.234,5` |
| de-CH | Deutsch | „ss“ statt „ß“, Zahlen `1'234.5` |
| fr-FR, fr-CH, fr-BE | Français | Zahlenformat je Region |
| it-IT, it-CH | Italiano | |
| es-ES | Español | |
| en-GB | English | Rückfall für alle anderen |

Regionen teilen sich einen Text. Zahlen, Zeiten und die Sprache der Ansagen kommen über `Intl` und `speechSynthesis` aus dem Regionscode.

> **Bitte prüfen:** FR, IT, ES und EN wurden zunächst maschinell erstellt. Muttersprachler gesucht, siehe [CONTRIBUTING.md](../CONTRIBUTING.md).

## Welle 2 (geplant)

Polski, Čeština, Slovenčina, Magyar, Română, Hrvatski, Slovenščina, Български. Ob und wo das Gerät dort verkauft wird, prüfen wir vor dem Start.

## Neue Sprache anlegen

1. `packages/i18n/src/messages/de.ts` nach `xx.ts` kopieren und als `Messages` typisieren. Fehlende Schlüssel meldet TypeScript.
2. In `packages/i18n/src/index.ts` zu `CATALOGS` und `LOCALES` hinzufügen. `aiName` ist der Sprachname, den eine KI eindeutig versteht, und `aiRules` sind optionale Schreibregeln.
3. `npm test` prüft Schlüssel, Platzhalter und die Übersetzung aller Fehlercodes.
