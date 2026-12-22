<!-- Psst, du liest den Quelltext? Dann verrate ich es dir: Ganz unten wartet ein Töpfchen. Klick drauf. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Dein Monsieur Cuisine compact hat jetzt einen Bildschirm.

Geführt kochen mit Waage und Sprachansagen. Per Bluetooth direkt zum Gerät, ohne Konto und ohne Cloud.

[![Release](https://img.shields.io/badge/Release-herunterladen-2F9E5B)](https://github.com/StevenDawrell/pentolino/releases/latest)
[![CI](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml/badge.svg)](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml)
[![Lizenz](https://img.shields.io/badge/Lizenz-MIT-FF8A3D)](LICENSE)
![Bluetooth](https://img.shields.io/badge/Bluetooth-Chrome%20%C2%B7%20Edge-2F6FB5)
![Sprachen](https://img.shields.io/badge/Sprachen-DE%20%C2%B7%20FR%20%C2%B7%20IT%20%C2%B7%20ES%20%C2%B7%20EN-6CB6FF)

**Deutsch** · [English](README.en.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.png">
  <img src="docs/media/desktop-apri.png" width="820" alt="Geführtes Kochen am Laptop: Der Ring zeigt 350 von 500 g Hokkaido, rechts stehen die nächsten Schritte">
</picture>

</div>

> [!NOTE]
> **Testversion.** Verbinden, Wiegen, Heizen, Turbo, Pause, Stopp und ein ganzes Rezept sind am echten Gerät geprüft. Bleib beim Kochen beim Gerät.

## Loslegen

1. **[pentolino.html herunterladen](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.html)** und in Chrome oder Edge öffnen. Eine Datei, keine Installation.<br>Android-Handy, Tablet oder Google TV: **[pentolino.apk](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.apk)** installieren (ab Android 8, für alle Prozessoren).
2. Den Compact einschalten und die Taste mit den drei Linien etwa 3 Sekunden halten, bis die Kochmütze blau blinkt.
3. In Pentolino auf **„Gerät suchen“** tippen und „MCCompact…“ auswählen.

Jeden Maschinenschritt startest du mit der blinkenden Start-Taste am Gerät. Ohne Gerät hilft die Demo unter *Einstellungen → Gerät*.

<p align="center">
  <img src="docs/media/phone-connect.png" width="30%" alt="Verbindungshilfe: vier Schritte mit den Tasten, die am Gerät zu drücken sind">
  <img src="docs/media/phone-weigh.png" width="30%" alt="Abwiegen am Handy: 350 von 500 g Hokkaido">
  <img src="docs/media/phone-manual.png" width="30%" alt="Manuelle Steuerung am Handy: 64 °C, Ziel 90 °C, Restzeit 3:25, Stufe 2">
</p>

| Gerät | Rezepte und Demo | Bluetooth zum Compact |
|---|---|---|
| Windows | ✅ | ✅ Chrome geprüft, Edge sollte gehen |
| macOS, Linux | sollte gehen | Chrome oder Edge, noch nicht geprüft |
| Android-Handy | ✅ App geprüft | ✅ mit der App geprüft |
| Google TV | App im Emulator geprüft | mit der App, noch nicht geprüft |
| iPhone, iPad | sollte gehen | ❌ Browser dort können kein Bluetooth |

## Was es kann

### 🍲 Kochen, ohne zu tippen
Die App sagt, was als Nächstes in den Topf kommt. Du füllst ein, die Waage zählt mit, und sobald sie ruhig steht, geht es von selbst weiter. Ist zu viel drin, warnt die App und wartet.

- **Dein Tempo:** „Automatisch weiter“ lässt sich beim Kochen ausschalten, und „Zurück“ führt zum vorigen Schritt.
- **Einkaufsliste:** zählt die Zutaten mehrerer Rezepte zusammen.
- **Sichern und übertragen:** alles in einer Datei, die auf Handy, Tablet und PC passt.
- **Portionen umrechnen:** Mengen, Texte und Zielgewichte wandern mit.
- **Zu viel erwischt?** Weicht die Hauptzutat ab, passt Pentolino die übrigen Zutaten an.
- **Einkochen nach Gewicht:** Schluss ist, wenn genug verdampft ist, nicht wenn die Uhr abläuft.
- **Würzen in Prozent:** Salz passt zur Menge, die wirklich im Topf ist.
- **Lernt mit:** Ein Tipp auf „zu dünn“ oder „zu salzig“, und das nächste Mal wird besser.

### 📋 Rezepte aus dem Netz
Rezepttext kopieren, einfügen, fertig. Pentolino erkennt Zutaten, Mengen, Zeiten, Temperaturen und Stufen und macht daraus geführte Schritte. In der Android-App teilst du die Seite einfach an Pentolino, am PC kopiert ein Lesezeichen sie mit einem Klick. [So funktioniert der Import](docs/REZEPT-IMPORT.md)

### ✨ Rezepte von deiner eigenen KI
Sag, worauf du Lust hast und was im Haus ist. Pentolino schreibt daraus einen Auftrag für ChatGPT, Claude, Gemini oder eine andere KI. Die Antwort fügst du wieder ein, ganz ohne API-Schlüssel.

Jedes Rezept wird vor dem Kochen geprüft: Gerätegrenzen, Füllmenge, Spritzschutz. Bei Fehlern baut Pentolino einen Korrektur-Auftrag für die KI.

<p align="center">
  <img src="docs/media/phone-ai.png" width="30%" alt="KI-Koch: Wunsch, Vorrat und Stil wählen, dann Auftrag teilen">
  <img src="docs/media/phone-import-errors.png" width="30%" alt="Prüfung eines fehlerhaften Rezepts mit verständlichen Meldungen">
</p>

### 🎛️ Selbst steuern
Temperatur, Zeit, Stufe, Linkslauf und Waage mit Tara. Die Grenzen des Geräts sind eingebaut: mit Temperatur oder Linkslauf höchstens Stufe 3, ab Stufe 7 höchstens 10 Minuten. Störungen wie E03 erklärt die App im Klartext.

### 🎨 Vier Designs, fünf Sprachen
Deutsch, Französisch, Italienisch, Spanisch und Englisch, mit regionalen Varianten wie „ss“ statt „ß“ in der Schweiz. Das Layout passt sich an Handy, Tablet und Desktop an.

<p align="center">
  <img src="docs/media/desktop-dark.png" width="48%" alt="Design Dunkel">
  <img src="docs/media/desktop-salbei.png" width="48%" alt="Design Eierschale und Salbei">
</p>
<p align="center">
  <img src="docs/media/desktop-markt.png" width="48%" alt="Design Marktblau">
  <img src="docs/media/desktop-apri.png" width="48%" alt="Design Aprikose">
</p>

<sub>Die Bilder zeigen die echte App mit nachgebildeten Gerätewerten.</sub>

## Aktueller Stand

| Bereich | Stand |
|---|---|
| Rezepte, Prüfung, Import, KI-Auftrag | ✅ fertig |
| Bluetooth: Status, Waage, Pause, Stopp, Programmende | ✅ am echten Gerät geprüft |
| Start | ✅ Werte aus der App, Bestätigung am Gerät |
| Turbo | ✅ Taste am Gerät halten, die App erkennt es |
| Heizen und ganzes Rezept am Gerät | ✅ am echten Gerät geprüft |
| Werte im laufenden Betrieb ändern | ⬜ nur am Gerät möglich, am echten Gerät geprüft |
| WLAN des Geräts per Bluetooth ändern und entfernen | ✅ am echten Gerät geprüft |
| Übersetzungen FR, IT, ES, EN | 🟡 maschinell übersetzt |

Alle Änderungen stehen im [Changelog](CHANGELOG.md).

## Aus dem Quellcode bauen

Du brauchst [Node.js](https://nodejs.org) ab Version 20.

```bash
npm install
npm run dev      # App starten, mit ?demo in der Adresse als Demo
npm run check    # Typprüfung und alle Tests
npm run build    # PWA und pentolino.html in apps/app/dist

# APK, braucht Java 21 und das Android-SDK
npm run build:android -w @pentolino/app && cd apps/app/android && ./gradlew assembleRelease
```

| Ordner | Inhalt |
|---|---|
| [`apps/app`](apps/app) | Die App (Preact, Vite) |
| [`packages/cook`](packages/cook) | Koch-Engine: wiegen, warten, einkochen, würzen |
| [`packages/device`](packages/device) | Bluetooth-Protokoll, Verbindungen, Simulator |
| [`packages/recipe`](packages/recipe) | [Rezeptformat](docs/REZEPT-FORMAT.md), Prüfung, [Import](docs/REZEPT-IMPORT.md), [KI-Auftrag](docs/KI-REZEPTE.md) |
| [`packages/i18n`](packages/i18n) | Texte, Zahlen und Einheiten, siehe [Sprachen](docs/SPRACHEN.md) |
| [`packages/server`](packages/server) | Lokaler Server im Heimnetz, bisher mit dem Simulator |

Wie alles zusammenspielt, steht in [ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Rechtliches

Pentolino ist ein freies, unabhängiges Projekt und nicht mit Lidl oder dem Hersteller des Geräts verbunden. *Monsieur Cuisine* ist eine Marke ihres Inhabers. Pentolino nutzt weder die Lidl-Cloud noch ein Lidl-Konto und spricht nur mit deinem eigenen Gerät. Details stehen in [RECHTLICHES.md](docs/RECHTLICHES.md), [DATENSCHUTZ.md](docs/DATENSCHUTZ.md) und bei den [Lizenzen fremder Bausteine](THIRD-PARTY-LICENSES.txt).

<div align="center">

Gemacht für alle, die lieber kochen als lesen. MIT-Lizenz.

<details>
<summary><sub>🍲</sub></summary>
<br>

***Pentolino*** **ist Italienisch und heißt „Töpfchen“.**

Im Grimm-Märchen *Der süße Brei* bekommt ein Mädchen ein Zaubertöpfchen.<br>
„Töpfchen, koche!“, und es kocht. „Töpfchen, steh!“, und es hört auf.<br>
Einmal vergaß die Mutter die Worte, und der Brei füllte die ganze Stadt.

Deins hört von selbst auf, wenn es fertig ist.

<sub>Psst: In der App dreimal schnell auf „Pentolino“ tippen.</sub>

</details>

</div>
