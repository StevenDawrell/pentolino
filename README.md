<!-- Psst, du liest den Quelltext? Dann verrate ich es dir: Ganz unten wartet ein Töpfchen. Klick drauf. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Dein Monsieur Cuisine compact hat jetzt einen Bildschirm.

**Wiegen, rühren, kochen, abschmecken, gesagt statt gelesen.**<br>
Offline. Ohne Konto. Ohne Cloud. Mit Rezepten von deiner eigenen KI.

[![CI](https://img.shields.io/badge/tests-120%20gr%C3%BCn-2F9E5B)](#selbst-ausprobieren)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-FF8A3D)](LICENSE)
![Offline](https://img.shields.io/badge/offline-100%25-121417)
![Sprachen](https://img.shields.io/badge/Sprachen-DE%20%C2%B7%20FR%20%C2%B7%20IT%20%C2%B7%20ES%20%C2%B7%20EN-6CB6FF)
![PWA](https://img.shields.io/badge/Android%20%C2%B7%20iOS%20%C2%B7%20Desktop-PWA-1F3A2C)

[English version](README.en.md)

<img src="docs/media/desktop-dark.png" width="820" alt="Pentolino am Laptop: Startseite im dunklen Design mit Rezeptvorschlag und Schnellzugriffen" />

</div>

---

## Warum Pentolino?

Der Monsieur Cuisine compact ist eine richtig gute Küchenmaschine mit **1100 W, Waage, Heizung bis 130 °C und Turbo**, nur ohne Bildschirm. Wer ihn per App steuern will, landet bisher bei Konto und Cloud.

**Pentolino macht dein Handy, Tablet oder deinen Laptop zum Bildschirm, und zwar so, wie wir ihn uns immer gewünscht haben:**

<table>
<tr>
<td width="50%" valign="top">

### 🪄 Kochen wie mit einer Zaubermaschine
Die App sagt dir, **was jetzt rein soll**. Du kippst, die Waage zählt mit, und **die App schaltet von selbst weiter**. Du musst nichts lesen, nichts tippen und nicht scrollen.

### 🎯 Nie zu flüssig, nie zu fade
- **Einkochen nach Gewicht:** Pentolino stoppt, sobald genug verdampft ist, statt einfach nach Zeit.
- **Würzen in Prozent vom Inhalt:** Salz passt immer, egal wie viel im Topf ist.
- **Zu viel Kürbis erwischt?** Alle anderen Zutaten werden live umgerechnet.

### 🧠 Lernt deinen Geschmack
Nach dem Essen tippst du einmal auf „zu dünn“ oder „zu salzig“. Beim nächsten Mal passt es.

</td>
<td width="50%" valign="top">

<img src="docs/media/phone-weigh.png" width="300" alt="Geführtes Kochen am Handy: großer Ring zeigt 80 von 80 g Zwiebel" />

</td>
</tr>
</table>

### ✨ KI-Rezepte ohne Konto und ohne API-Schlüssel

<table>
<tr>
<td width="34%"><img src="docs/media/phone-ai.png" alt="KI-Koch: Wunsch, Vorrat und Stil wählen, Auftrag teilen" /></td>
<td width="66%" valign="top">

1. Sag Pentolino, worauf du Lust hast und was im Kühlschrank ist.
2. Tippe auf **„Auftrag teilen“**. Pentolino erzeugt eine kleine Datei mit Anleitung und JSON-Gerüst.
3. Teile sie mit **deiner** KI-App: ChatGPT, Claude, Gemini, Le Chat …
4. Teile die Antwort zurück an Pentolino oder füge sie ein. **Fertig.**

Jedes Rezept läuft durch eine strenge Prüfung: Gerätegrenzen, Füllmenge und Spritzschutz. Stimmt etwas nicht, baut Pentolino mit einem Tipp **einen Korrektur-Auftrag**, den du einfach zurück an die KI schickst.

<img src="docs/media/phone-import-errors.png" width="260" alt="Prüfung eines fehlerhaften Rezepts mit 16 verständlichen Fehlermeldungen" />

</td>
</tr>
</table>

### 📋 Rezepte aus dem Netz einfach einfügen
Rezepttext kopieren, einfügen, fertig: Pentolino erkennt Zutaten, Mengen, Zeiten, Temperaturen und Stufen und macht daraus geführte Schritte. Das geht auch mit gespeicherten Webseiten und mit mehreren Rezepten auf einmal. Was die App annehmen musste, sagt sie dazu. [So funktioniert der Import](docs/REZEPT-IMPORT.md)

### 🎛️ Volle Kontrolle, ohne zu scrollen
Temperatur, Zeit, Stufe 1–10, Turbo, Linkslauf und Waage mit Tara. **Am Handy sind die Anzeigen zugleich die Wahltasten:** Tippst du auf „Temperatur“, steht darunter nur, was du dafür brauchst. Start liegt immer unter dem Daumen. Die Sicherheitsregeln des Geräts sind eingebaut: über 60 °C höchstens Stufe 6 und kein Turbo.

<table>
<tr>
<td width="30%"><img src="docs/media/phone-manual.png" alt="Manuelle Steuerung am Handy: vier Anzeigen, darunter nur die Temperatur-Einstellung und der Start-Knopf" /></td>
<td width="70%" valign="top">

**Gemacht für Teigfinger:**

- Jeder Bildschirm passt aufs Handy, ohne zu scrollen. Wo es länger wird, bleibt der Hauptknopf unten stehen.
- Große Tasten ab 44 px, Schnellwahl statt Tippen
- Der Bildschirm bleibt beim Kochen an, kein Entsperren mit Mehl an den Händen.
- Jeder Schritt wird angesagt und kurz vibriert.

<img src="docs/media/landscape-manual.png" alt="Manuelle Steuerung im Querformat, Design Eierschale und Salbei" />

</td>
</tr>
</table>

### 🎨 Vier Designs, fünf Sprachen, jedes Gerät

Wählbar unter *Einstellungen → Darstellung*.

| Dunkel | Eierschale & Salbei | Marktblau | Aprikose |
|---|---|---|---|
| <img src="docs/media/desktop-dark.png" alt="Design Dunkel" /> | <img src="docs/media/desktop-salbei.png" alt="Design Eierschale und Salbei" /> | <img src="docs/media/desktop-markt.png" alt="Design Marktblau" /> | <img src="docs/media/desktop-apri.png" alt="Design Aprikose" /> |

Pentolino spricht **Deutsch** (auch 🇦🇹 und 🇨🇭 mit „ss“ statt „ß“), **Français** (🇫🇷 🇨🇭 🇧🇪), **Italiano** (🇮🇹 🇨🇭), **Español** und **English**. Osteuropa folgt als Nächstes, siehe [Sprachen](docs/SPRACHEN.md). Hochkant, quer oder am Desktop: das Layout stellt sich selbst ein.

---

## Auf einen Blick

| | |
|---|---|
| 🔒 **Ohne Konto, ohne Cloud** | Rezepte und Einstellungen bleiben auf deinem Gerät |
| 📴 **Offline** | Einmal geöffnet, läuft Pentolino auch ohne Internet |
| ⚖️ **Waage als Weiter-Taste** | Abwiegen schaltet von selbst zum nächsten Schritt |
| 💧 **Einkochen bis Zielgewicht** | Die Konsistenz kommt aus der Waage statt aus der Uhr |
| 🧂 **Würzen nach Prozent** | Salz passt zur tatsächlichen Menge im Topf |
| 🔁 **Live-Umrechnung** | Zu viel Hauptzutat drin? Der Rest wird angepasst |
| 🤖 **Jede KI** | ChatGPT, Claude, Gemini, Le Chat …, per Teilen statt per Schlüssel |
| 🗣️ **Sprachansagen** | Hände voll Teig? Pentolino sagt dir, was kommt |
| 📱 **Ohne Scrollen** | Wichtiges passt auf einen Bildschirm, der Hauptknopf bleibt unter dem Daumen |
| 🔆 **Bildschirm bleibt an** | Beim Kochen sperrt das Handy nicht, Schritte werden angesagt und vibriert |
| ℹ️ **Gerätedaten** | Modell, Firmware und Hardware auf einen Blick, eigener Gerätename |
| 🛑 **Sicherheit eingebaut** | Deckelschalter, Spritzschutz-Grenzen, großer STOPP-Knopf |
| 💚 **Quelloffen** | MIT-Lizenz, Beiträge willkommen |

---

## Selbst ausprobieren

Du brauchst [Node.js](https://nodejs.org) ab Version 20.

```bash
npm install
npm run dev      # öffnet die App mit dem eingebauten Simulator
npm run check    # Typprüfung und 120 Tests
npm run build    # fertige PWA in apps/app/dist
```

**Kein Gerät nötig:** Bis die Bluetooth-Brücke steht, kocht Pentolino mit einem **virtuellen Compact**, physikalisch simuliert mit Heizleistung, Verdampfung, Waagenrauschen und Deckelschalter. Im Zeitraffer bis ×60 ist die Kürbissuppe in einer Minute fertig.

---

## Wie es gebaut ist

```
packages/recipe   Rezeptformat, Prüfung, Umrechnung, KI-Auftrag     → docs/REZEPT-FORMAT.md
                  Import aus Text, Webseite, schema.org             → docs/REZEPT-IMPORT.md
packages/i18n     Texte, Zahlen, Einheiten in 10 Regionen           → docs/SPRACHEN.md
packages/device   Geräte-Schnittstelle und physikalischer Simulator
packages/cook     Die Koch-Engine: wiegen, warten, einkochen, würzen
apps/app          Die App (Preact + Vite, als PWA installierbar)
```

Die Koch-Engine kennt nur die Schnittstelle `DeviceLink`. Ob dahinter der Simulator, Bluetooth oder ein WLAN-Ersatzserver steckt, merkt sie nicht. Mehr dazu in [ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Fahrplan

- [x] **Phase 0: Fundament.** Rezeptformat, Prüfung, Koch-Engine, Simulator, 5 Sprachen, 4 Designs, KI-Teilen, PWA
- [ ] **Phase 1: Mitschnitt.** Bluetooth- und WLAN-Verkehr des eigenen Geräts mitschneiden (Laptop, Wireshark, nRF Connect)
- [ ] **Phase 2: Protokoll verstehen.** Befehle und Statusmeldungen entschlüsseln und als Test-Fixtures festhalten
- [ ] **Phase 3: Bluetooth-Brücke.** `BleLink` und Android-App über Capacitor. Der große Hinweis bei fehlender Bluetooth-Freigabe ist schon eingebaut
- [ ] **Phase 4: WLAN ohne Cloud.** Ein kleiner Ersatzserver im Heimnetz, falls das Gerät Rezepte nur per WLAN annimmt
- [ ] **Phase 5: Feinschliff.** Sprachsteuerung, Osteuropa-Sprachen, Rezeptsammlung der Community. Der Simulator verschwindet aus der App und bleibt nur für Tests ([Checkliste](docs/ARCHITEKTUR.md#simulator-in-der-finalen-version-entfernen))

## Mitmachen

Am meisten helfen uns gerade:

- 🌍 **Muttersprachler**, die Texte prüfen (FR, IT, ES, und bald PL, CS, HU, RO …)
- 📡 **Besitzer eines Compact**, die beim Mitschneiden helfen
- 🍲 **Rezepte** im [Pentolino-Format](docs/REZEPT-FORMAT.md)

Alles Weitere steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Rechtliches

Pentolino ist ein **freies, unabhängiges Projekt**. Es ist nicht mit Lidl oder dem Hersteller des Geräts verbunden. *Monsieur Cuisine* ist eine Marke ihres Inhabers. Pentolino nutzt **weder die Lidl-Cloud noch ein Lidl-Konto** und spricht nur mit deinem eigenen Gerät. Details stehen in [RECHTLICHES.md](docs/RECHTLICHES.md).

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
