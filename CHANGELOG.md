# Changelog

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

## [0.2.0] - 2026-12-21

Erste veröffentlichte Version. Läuft mit dem eingebauten Simulator; ein echtes Gerät lässt sich noch nicht steuern.

### Neu

- **Waage mit Toleranz:** Steht die Waage ruhig, geht es von selbst weiter. Liegt mehr darauf als erlaubt (Standard 10 %, bei 50 g also bis 55 g), warnt die App und bleibt im Schritt, bis man reduziert oder bestätigt. Toleranz und Automatik sind einstellbar.
- **Rezept-Import** aus kopiertem deutschem Rezepttext, gespeicherten Webseiten, schema.org-Daten und JSON, auch mehrere auf einmal.
- Rezeptformat: Teilmengen, Kocheinsatz, Dampfgaraufsatz, Schüssel daneben, Topf leeren, Verrühren, „nach Geschmack“.
- Encoder für die Befehle des echten Geräts, noch nicht mit der App verbunden.
- `pentolino.html`: die ganze App in einer Datei.

### Geändert

- Die Füllmenge wird Schritt für Schritt gerechnet statt über alle Zutaten.
- Der lokale Server verlangt einen Schlüssel und ist ohne Einstellung nur auf dem eigenen Rechner erreichbar.

### Behoben

- Kommt STOPP oder Pause nicht beim Gerät an, warnt die App, statt „angehalten“ zu zeigen.
- „Manuell“ startet nicht mehr, wenn die Einstellungen nicht angekommen sind. Doppeltippen startet nur einmal.
- Ein teilweise ungültiger Befehl ändert nichts mehr am Gerät.
- Tote WLAN-Verbindungen werden erkannt, verspätete Meldungen alter Verbindungen stören nicht mehr.
- Die App läuft schon nach dem ersten Öffnen offline.
- Beschädigte Bibliothekseinträge oder voller Speicher bringen die App nicht mehr zum Absturz.
- Präparierte oder kaputte Eingaben bremsen den Import nicht mehr aus.

[0.2.0]: https://github.com/StevenDawrell/pentolino/releases/tag/v0.2.0
