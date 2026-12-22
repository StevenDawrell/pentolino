<!-- Reading the source? Then here is a secret: a little pot is waiting at the very bottom. Click it. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Your Monsieur Cuisine compact finally has a screen.

Guided cooking with a scale and spoken steps. Direct Bluetooth connection, no account and no cloud.

[![Release](https://img.shields.io/badge/Release-download-2F9E5B)](https://github.com/StevenDawrell/pentolino/releases/latest)
[![CI](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml/badge.svg)](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/badge/Licence-MIT-FF8A3D)](LICENSE)
![Bluetooth](https://img.shields.io/badge/Bluetooth-Chrome%20%C2%B7%20Edge-2F6FB5)
![Languages](https://img.shields.io/badge/Languages-DE%20%C2%B7%20FR%20%C2%B7%20IT%20%C2%B7%20ES%20%C2%B7%20EN-6CB6FF)

[Deutsch](README.md) · **English**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.png">
  <img src="docs/media/desktop-apri.png" width="820" alt="Guided cooking on a laptop: the ring shows 350 of 500 g of pumpkin, the next steps are on the right">
</picture>

</div>

> [!NOTE]
> **Test version.** Connecting, weighing, heating, turbo, pause, stop and a complete recipe have been checked on a real machine. Stay with the machine while cooking.

## Get started

1. **[Download pentolino.html](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.html)** and open it in Chrome or Edge. One file, no installation.<br>Android phone, tablet or Google TV: install **[pentolino.apk](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.apk)** (Android 8 or later, all processors).
2. Switch the compact on and hold the button with the three lines for about 3 seconds until the chef's hat flashes blue.
3. Search for the device in Pentolino and pick “MCCompact…”.

You start every machine step with the flashing Start button on the machine. Without a machine, use the demo under *Settings → Device*.

<p align="center">
  <img src="docs/media/phone-connect.png" width="30%" alt="Connection guide showing which buttons to press">
  <img src="docs/media/phone-weigh.png" width="30%" alt="Weighing on a phone: 350 of 500 g">
  <img src="docs/media/phone-manual.png" width="30%" alt="Manual control on a phone: 64 °C, target 90 °C, 3:25 left, speed 2">
</p>

| Device | Recipes and demo | Bluetooth to the compact |
|---|---|---|
| Windows | ✅ | ✅ checked with Chrome, Edge should work |
| macOS, Linux | should work | Chrome or Edge, not checked yet |
| Android phone | ✅ app checked | ✅ checked with the app |
| Google TV | app checked in the emulator | with the app, not checked yet |
| iPhone, iPad | should work | ❌ browsers there have no Bluetooth |

## What it does

- **Hands-free flow:** Pentolino says what goes in next. Once the scale settles, it moves on by itself. If there is too much, it warns you and waits.
- **Your pace:** switch off “Auto-continue” while cooking, and go “Back” to the previous step.
- **Shopping list:** adds up the ingredients of several recipes.
- **Back up and transfer:** everything in one file that works on phone, tablet and PC.
- **Rescaling:** amounts, step texts and target weights follow the number of servings, and the rest adapts if you add too much of the main ingredient.
- **Reduce to a target weight:** consistency comes from the scale, not the clock.
- **Season by percent:** salt matches what is actually in the bowl.
- **Recipes from the web:** paste German recipe text or a saved page and get guided steps.
- **Any AI, no API key:** share a brief with ChatGPT, Claude or Gemini and paste the answer back. Every recipe is checked against the machine's limits first.
- **Manual control:** temperature, time, speed, reverse and tare, with the machine's limits built in and error codes explained.
- **4 themes, 5 languages**, and layouts for phone, tablet and desktop.

<p align="center">
  <img src="docs/media/desktop-dark.png" width="48%" alt="Dark theme">
  <img src="docs/media/desktop-salbei.png" width="48%" alt="Eggshell and sage theme">
</p>

<sub>The images show the real app with simulated device values.</sub>

## Current status

| Area | Status |
|---|---|
| Recipes, validation, import, AI brief | ✅ done |
| Bluetooth: status, scale, pause, stop, end of programme | ✅ checked on a real machine |
| Start | ✅ settings from the app, confirmed on the machine |
| Turbo | ✅ hold the button on the machine, the app notices |
| Heating and a complete recipe on the machine | ✅ checked on a real machine |
| Changing settings while running | ⬜ only possible on the machine, checked on a real machine |
| Changing and removing the machine's Wi-Fi over Bluetooth | ✅ checked on a real machine |
| FR, IT, ES and EN translations | 🟡 machine-translated |

All changes are listed in the [changelog](CHANGELOG.md) (German).

## Build from source

You need [Node.js](https://nodejs.org) 20 or later.

```bash
npm install
npm run dev     # start the app, add ?demo to the address for the demo
npm run check   # type check and all tests
npm run build   # PWA and pentolino.html in apps/app/dist
```

## Legal

Pentolino is an independent free project, not affiliated with Lidl or the machine's manufacturer. *Monsieur Cuisine* is a trademark of its owner. Pentolino uses neither the Lidl cloud nor a Lidl account and only talks to your own machine. MIT licence.

<div align="center">

<details>
<summary><sub>🍲</sub></summary>
<br>

***Pentolino*** **is Italian for “little pot”.**

In the Grimm fairy tale *Sweet Porridge*, a girl is given a magic pot.<br>
“Little pot, cook!” and it cooks. “Little pot, stop!” and it stops.<br>
One day her mother forgot the words, and the porridge filled the whole town.

Yours stops by itself when it’s done.

<sub>Psst: in the app, tap “Pentolino” three times quickly.</sub>

</details>

</div>
