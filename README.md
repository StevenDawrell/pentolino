<!-- Psst, du liest den Quelltext? Dann verrate ich es dir: Ganz unten wartet ein Töpfchen. Klick drauf. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Dein Monsieur Cuisine compact hat jetzt einen Bildschirm.

Geführt kochen mit Waage und Sprachansagen. Per Bluetooth direkt zum Gerät, ohne Konto und ohne Cloud.

[![Web-App](https://img.shields.io/badge/Web--App-%C3%B6ffnen-FF8A3D)](https://pentolino.pages.dev/)
[![Release](https://img.shields.io/badge/Release-herunterladen-2F9E5B)](https://github.com/StevenDawrell/pentolino/releases/latest)
[![CI](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml/badge.svg)](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml)
[![Lizenz](https://img.shields.io/badge/Lizenz-MIT-FF8A3D)](LICENSE)
![Bluetooth](https://img.shields.io/badge/Bluetooth-Chrome%20%C2%B7%20Edge-2F6FB5)
![Sprachen](https://img.shields.io/badge/Sprachen-DE%20%C2%B7%20FR%20%C2%B7%20IT%20%C2%B7%20ES%20%C2%B7%20EN-6CB6FF)

**Deutsch** · [English](README.en.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.png">
  <img src="docs/media/desktop-apri.png" width="820" alt="Geführtes Kochen am Laptop: Der Compact in 3D füllt sich, noch 150 von 500 g Hokkaido, rechts stehen die nächsten Schritte">
</picture>

</div>

> [!NOTE]
> **Testversion.** Verbinden, Wiegen, Heizen, Turbo, Pause, Stopp und ein ganzes Rezept sind am echten Gerät geprüft. Bleib beim Kochen beim Gerät.

## Loslegen

1. **[pentolino.pages.dev](https://pentolino.pages.dev/)** in Chrome oder Edge öffnen. Danach läuft es auch ohne Internet.<br>Android-Handy, Tablet oder Google TV: am besten die App **[pentolino.apk](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.apk)** installieren (ab Android 8, für alle Prozessoren).<br>Lieber eine Datei? **[pentolino.html](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.html)** herunterladen und in Chrome oder Edge öffnen.
2. Den Compact einschalten und die Taste mit den drei Linien etwa 3 Sekunden halten, bis die Kochmütze blau blinkt.
3. In Pentolino auf **„Gerät suchen“** tippen und „MCCompact…“ auswählen.

Ist der Deckel zu, schickt Pentolino die Werte ans Gerät. Los geht es erst, wenn du dort die blinkende Start-Taste drückst. Ohne Gerät hilft die Demo unter *Einstellungen → Gerät*.

<table>
  <tr>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-connect.png" width="100%" alt="Verbindungshilfe: vier Schritte mit den Tasten am Gerät"><br><sub><b>Verbinden</b><br>Die App zeigt, welche Taste dran ist</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-home.png" width="100%" alt="Startseite: der Compact groß in 3D, daneben der Vorschlag für heute"><br><sub><b>Aussuchen</b><br>Rezept wählen und loskochen</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-weigh.png" width="100%" alt="Abwiegen am Handy: Der Topf füllt sich, noch 150 von 500 g Hokkaido"><br><sub><b>Einfüllen</b><br>Der Topf füllt sich mit der Waage</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-grip.png" width="100%" alt="Vor dem Zerkleinern zeigt das 3D-Gerät das Messer im Topf"><br><sub><b>Starten</b><br>Dein Compact zeigt, was gleich passiert</sub></td>
  </tr>
</table>

| Gerät | Rezepte und Demo | Bluetooth zum Compact |
|---|---|---|
| Windows | ✅ | ✅ Chrome geprüft, Edge sollte gehen |
| macOS, Linux | sollte gehen | Chrome oder Edge, noch nicht geprüft |
| Android-Handy | ✅ App geprüft | ✅ mit der App geprüft |
| Google TV | App im Emulator geprüft | mit der App, noch nicht geprüft |
| iPhone, iPad | sollte gehen, noch nicht geprüft | ❌ Safari und Chrome dort können kein Bluetooth. Der Browser Bluefy kann es, mit Pentolino nicht geprüft |

### 📲 Als App installieren

[pentolino.pages.dev](https://pentolino.pages.dev/) lässt sich wie eine App installieren: eigenes Symbol, ganzer Bildschirm, läuft ohne Internet und aktualisiert sich selbst.

- **Android und PC:** in Pentolino auf *Als App installieren* tippen. Ein langer Druck auf das Symbol führt direkt zu Einkaufsliste, Handsteuerung, Import und KI-Koch. Auf Android taucht Pentolino außerdem im Teilen-Menü auf und nimmt Rezepte und Sicherungen an.
- **iPhone und iPad:** im Browser *Teilen → Zum Home-Bildschirm*. Rezepte, Einkauf und KI-Koch gehen dort, die Verbindung zum Gerät nicht.

Für das Kochen mit gesperrtem Handy brauchst du die Android-App (APK). Eine Web-App hält das System dabei an. Schnellzugriffe und Teilen kann die Android-App genauso.

## 🎨 Vier Designs, hell und dunkel

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/desktop-dark.png" width="100%" alt="Design Dunkel: Abwiegen am PC"><br>🌙 <b>Dunkel</b></td>
    <td width="50%" align="center"><img src="docs/media/desktop-apri.png" width="100%" alt="Design Kürbis: Abwiegen am PC"><br>☀️ <b>Kürbis</b> · hell</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/desktop-salbei.png" width="100%" alt="Design Eierschale &amp; Salbei: Abwiegen am PC"><br>☀️ <b>Eierschale &amp; Salbei</b> · hell</td>
    <td width="50%" align="center"><img src="docs/media/desktop-markt.png" width="100%" alt="Design Marktblau: Abwiegen am PC"><br>☀️ <b>Marktblau</b> · hell</td>
  </tr>
</table>

Beim ersten Start richtet sich Pentolino nach deinem System: Dunkel oder Kürbis. Wechseln kannst du jederzeit unter *Einstellungen → Darstellung*. Das Layout passt sich an Handy, Tablet und PC an, hochkant und quer.

<p align="center">
  <img src="docs/media/phone-themes.png" width="25%" alt="Designauswahl am Handy mit Vorschau aller vier Designs">
  <img src="docs/media/landscape-weigh.png" width="70%" alt="Abwiegen am Handy im Querformat, Design Eierschale und Salbei">
</p>

## Was es kann

<table>
  <tr>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-shop.png" width="100%" alt="Einkaufsliste mit abgehakten Zutaten"><br><sub><b>Einkauf</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-ai.png" width="100%" alt="KI-Koch: Wunsch, Vorrat und Stil wählen"><br><sub><b>KI-Koch</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-import-errors.png" width="100%" alt="Fehlerhaftes Rezept mit verständlichen Meldungen"><br><sub><b>Prüfung</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-manual.png" width="100%" alt="Selbst steuern: Zum Vorspülen fehlen laut Waage noch 500 ml Wasser"><br><sub><b>Manuell</b></sub></td>
  </tr>
</table>

<sub>Die Bilder zeigen die echte App mit nachgebildeten Gerätewerten.</sub>

### 🍲 Kochen, ohne zu tippen
Die App sagt, was als Nächstes in den Topf kommt. Du füllst ein, die Waage zählt mit, und sobald sie ruhig steht, geht es von selbst weiter. Ist zu viel drin, warnt die App und wartet.

- **Dein Compact in 3D:** Beim Wiegen siehst du, wie sich der Topf füllt, vor jedem Programm den nächsten Handgriff und die Taste, die du am Gerät drückst. Der Deckel zählt auf der Waage nicht mit.
- **Alles im Blick:** alle Schritte als Leiste, dazu „fertig gegen 16:46“.
- **Unterbrochen?** Pentolino merkt sich Schritt und Mengen und macht dort weiter. Von selbst startet nichts.
- **Küchentimer und Töne:** bis zu sechs Timer nebenher, Signale für „passt“, „zu viel“ und „fertig“.
- **Dein Tempo:** „Automatisch weiter“ lässt sich beim Kochen ausschalten, und „Zurück“ führt zum vorigen Schritt.
- **Finden und ändern:** Suche auch mit Tippfehlern, Sterne, Filter nach Dauer. Rezepte bearbeitest du oder legst eigene an, ganz ohne Code.
- **Einkaufsliste:** zählt die Zutaten mehrerer Rezepte zusammen.
- **Sichern und übertragen:** alles in einer Datei, die auf Handy, Tablet und PC passt.
- **Portionen umrechnen:** Mengen, Texte und Zielgewichte wandern mit, das Wasser zum Dampfgaren und unter dem Kocheinsatz bleibt gleich. Rezepte für den Compact von monsieur-cuisine.com behalten jede Portionsgröße mit eigenen Mengen und Zeiten. Ist ein Rezept für ein größeres Gerät zu viel für den Topf, rechnet Pentolino es herunter.
- **Zu viel erwischt?** Weicht die Hauptzutat ab, passt Pentolino die übrigen Zutaten an.
- **Einkochen nach Gewicht:** Schluss ist, wenn genug verdampft ist, nicht wenn die Uhr abläuft.
- **Würzen in Prozent:** Salz passt zur Menge, die wirklich im Topf ist.
- **Lernt mit:** Ein Tipp auf „zu dünn“ oder „zu salzig“, und das nächste Mal wird besser.

### 🔔 Handy weglegen
Pentolino behält das Gerät im Blick, auch wenn du etwas anderes machst.

| | Restzeit | Meldung und Ansage |
|---|---|---|
| Android-App | in der Statusleiste und auf dem Sperrbildschirm | ✅ auch bei gesperrtem Handy |
| Chrome oder Edge am PC | im Titel des Tabs | ✅ solange Pentolino offen ist |
| Browser am Handy | im Titel des Tabs | nur solange der Browser weiterläuft |

Gemeldet wird, was dich braucht: der nächste Schritt, das Ende der Zeit, eine Störung oder eine verlorene Verbindung. Abschalten lässt es sich unter *Einstellungen → Allgemein*.

### 📋 Rezepte aus dem Netz
Rezepttext kopieren, einfügen, fertig, auf Deutsch, Englisch, Französisch, Italienisch oder Spanisch. Pentolino erkennt Zutaten, Mengen, Zeiten, Temperaturen und Stufen und macht daraus geführte Schritte. Was sich nicht übernehmen ließ, sagt es dir. In der Android-App (APK) teilst du die Seite einfach an Pentolino, am PC kopiert ein Lesezeichen sie mit einem Klick. [So funktioniert der Import](docs/REZEPT-IMPORT.md)

### ✨ Rezepte von deiner eigenen KI
Sag, worauf du Lust hast und was im Haus ist. Pentolino schreibt daraus einen Auftrag für ChatGPT, Claude, Gemini oder eine andere KI. Die Antwort fügst du wieder ein, ganz ohne API-Schlüssel. Die KI kann auch ein vorhandenes Rezept umschreiben oder eins vom Foto ablesen. Allergien, Ernährung und der Dampfgaraufsatz stehen mit im Auftrag, wenn du sie angibst.

Jedes Rezept wird vor dem Kochen geprüft: Gerätegrenzen, Füllmenge, Spritzschutz. Bei Fehlern baut Pentolino einen Korrektur-Auftrag für die KI.

### 🎛️ Selbst steuern
Temperatur, Zeit, Stufe, Linkslauf und Waage mit Tara, dazu Schnellprogramme vom Zwiebelhacken bis zum Vorspülen. Fehlt noch Wasser oder eine Zutat, sagt Pentolino das vor dem Start. Die Grenzen des Geräts sind eingebaut: mit Temperatur oder Linkslauf höchstens Stufe 3, ab Stufe 7 höchstens 10 Minuten. Störungen wie E03 erklärt die App im Klartext.

### 🌍 Fünf Sprachen
Deutsch, Französisch, Italienisch, Spanisch und Englisch, mit regionalen Varianten wie „ss“ statt „ß“ in der Schweiz. Das gilt auch für die Ansagen.

## Aktueller Stand

| Bereich | Stand |
|---|---|
| Rezepte, Prüfung, Import, KI-Auftrag | ✅ fertig |
| Bluetooth: Status, Waage, Pause, Stopp, Programmende | ✅ am echten Gerät geprüft |
| Start | ✅ Werte aus der App, Bestätigung am Gerät |
| Turbo | ✅ Taste am Gerät halten, die App erkennt es |
| Heizen und ganzes Rezept am Gerät | ✅ am echten Gerät geprüft |
| Waage ohne Deckel und Messbecher | ✅ am echten Gerät geprüft |
| Restzeit, Meldungen und Ansagen bei gesperrtem Handy | 🟡 im Emulator bei ausgeschaltetem Bildschirm geprüft, mit echtem Gerät noch nicht |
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
npm run build    # Web-App und pentolino.html in apps/app/dist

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
