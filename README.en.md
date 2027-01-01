<!-- Reading the source? Then here is a secret: a little pot is waiting at the very bottom. Click it. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Your Monsieur Cuisine compact finally has a screen.

Guided cooking with a scale and spoken steps. Direct Bluetooth connection, no account and no cloud.

[![Web app](https://img.shields.io/badge/Web%20app-open-FF8A3D)](https://pentolino.pages.dev/)
[![Release](https://img.shields.io/badge/Release-download-2F9E5B)](https://github.com/StevenDawrell/pentolino/releases/latest)
[![CI](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml/badge.svg)](https://github.com/StevenDawrell/pentolino/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/badge/Licence-MIT-FF8A3D)](LICENSE)
![Bluetooth](https://img.shields.io/badge/Bluetooth-Chrome%20%C2%B7%20Edge-2F6FB5)
![Languages](https://img.shields.io/badge/Languages-DE%20%C2%B7%20FR%20%C2%B7%20IT%20%C2%B7%20ES%20%C2%B7%20EN-6CB6FF)

[Deutsch](README.md) · **English**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.png">
  <img src="docs/media/desktop-apri.png" width="820" alt="Guided cooking on a laptop: the compact fills up in 3D, 150 of 500 g of pumpkin to go, the next steps are on the right">
</picture>

</div>

> [!NOTE]
> **Test version.** Connecting, weighing, heating, turbo, pause, stop and a complete recipe have been checked on a real machine. Stay with the machine while cooking.

## Get started

1. Open **[pentolino.pages.dev](https://pentolino.pages.dev/)** in Chrome or Edge. After that it also works without internet.<br>Android phone, tablet or Google TV: best install the app **[pentolino.apk](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.apk)** (Android 8 or later, all processors).<br>Prefer a single file? Download **[pentolino.html](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.html)** and open it in Chrome or Edge.
2. Switch the compact on and hold the button with the three lines for about 3 seconds until the chef's hat flashes blue.
3. Search for the device in Pentolino and pick “MCCompact…”.

Once the lid is closed, Pentolino sends the settings to the machine. Nothing runs until you press the flashing Start button there. Without a machine, use the demo under *Settings → Device*.

<table>
  <tr>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-connect.png" width="100%" alt="Connection help: four steps with the buttons on the machine"><br><sub><b>Connect</b><br>The app shows which button to press</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-home.png" width="100%" alt="Home screen: the compact large in 3D next to today’s pick"><br><sub><b>Choose</b><br>Pick a recipe and start cooking</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-weigh.png" width="100%" alt="Weighing on a phone: the bowl fills up, 150 of 500 g pumpkin to go"><br><sub><b>Fill</b><br>The bowl fills up with the scale</sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-grip.png" width="100%" alt="Before chopping, the 3D machine shows the blade in the bowl"><br><sub><b>Start</b><br>Your compact shows what comes next</sub></td>
  </tr>
</table>

| Device | Recipes and demo | Bluetooth to the compact |
|---|---|---|
| Windows | ✅ | ✅ checked with Chrome, Edge should work |
| macOS, Linux | should work | Chrome or Edge, not checked yet |
| Android phone | ✅ app checked | ✅ checked with the app |
| Google TV | app checked in the emulator | with the app, not checked yet |
| iPhone, iPad | should work, not checked yet | ❌ Safari and Chrome there have no Bluetooth. The browser Bluefy does, not checked with Pentolino |

### 📲 Install it as an app

[pentolino.pages.dev](https://pentolino.pages.dev/) can be installed like an app: its own icon, full screen, works without internet and keeps itself up to date.

- **Android and PC:** tap *Install as an app* in Pentolino. A long press on the icon leads straight to the shopping list, manual control, import and AI chef. On Android, Pentolino also appears in the share menu and accepts recipes and backups.
- **iPhone and iPad:** *Share → Add to Home Screen* in the browser. Recipes, shopping and AI chef work there, the connection to the machine does not.

Cooking with the phone locked needs the Android app (APK). The system pauses a web app in that case. The Android app has the same shortcuts and share menu entry.

## 🎨 Four themes, light and dark

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/desktop-dark.png" width="100%" alt="Theme Dark: weighing on a PC"><br>🌙 <b>Dark</b></td>
    <td width="50%" align="center"><img src="docs/media/desktop-apri.png" width="100%" alt="Theme Pumpkin: weighing on a PC"><br>☀️ <b>Pumpkin</b> · light</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/desktop-salbei.png" width="100%" alt="Theme Eggshell &amp; sage: weighing on a PC"><br>☀️ <b>Eggshell &amp; sage</b> · light</td>
    <td width="50%" align="center"><img src="docs/media/desktop-markt.png" width="100%" alt="Theme Market blue: weighing on a PC"><br>☀️ <b>Market blue</b> · light</td>
  </tr>
</table>

On first start Pentolino follows your system: Dark or Pumpkin. Switch any time under *Settings → Appearance*. The layout adapts to phone, tablet and PC, upright and sideways.

<p align="center">
  <img src="docs/media/phone-themes.png" width="25%" alt="Theme picker on a phone with previews of all four themes">
  <img src="docs/media/landscape-weigh.png" width="70%" alt="Weighing on a phone held sideways, eggshell and sage theme">
</p>

## What it does

<table>
  <tr>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-shop.png" width="100%" alt="Shopping list with ticked ingredients"><br><sub><b>Shopping</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-ai.png" width="100%" alt="AI chef: pick a wish, what is at home and a style"><br><sub><b>AI chef</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-import-errors.png" width="100%" alt="Faulty recipe with clear messages"><br><sub><b>Check</b></sub></td>
    <td width="25%" align="center" valign="top"><img src="docs/media/phone-manual.png" width="100%" alt="Manual control: the scale says 500 ml of water are still missing for the pre-rinse"><br><sub><b>Manual</b></sub></td>
  </tr>
</table>

<sub>The images show the real app in German with simulated device values.</sub>

- **Hands-free flow:** Pentolino says what goes in next. Once the scale settles, it moves on by itself. If there is too much, it warns you and waits.
- **Your compact in 3D:** while weighing you see the bowl fill up, and before every programme the next thing to do on the machine and the button to press. The lid does not count on the scale.
- **Everything in view:** all steps as a bar, plus “done around 16:46”.
- **Interrupted?** Pentolino remembers the step and the amounts and carries on there. Nothing starts by itself.
- **Kitchen timers and sounds:** up to six timers on the side, signals for “just right”, “too much” and “done”.
- **Your pace:** switch off “Auto-continue” while cooking, and go “Back” to the previous step.
- **Put the phone away:** the Android app shows the time left in the status bar and on the lock screen, and it notifies and speaks even when the phone is locked. In Chrome or Edge on a PC, the tab title shows the time left and system notifications appear as long as Pentolino stays open. In a phone browser this only works while the browser keeps running.
- **Find and edit:** search that forgives typos, stars, filter by time. Edit recipes or write your own, no code needed.
- **Shopping list:** adds up the ingredients of several recipes.
- **Back up and transfer:** everything in one file that works on phone, tablet and PC.
- **Rescaling:** amounts, step texts and target weights follow the number of servings, water for steaming and under the cooking basket stays the same, and the rest adapts if you add too much of the main ingredient. Recipes for the compact from monsieur-cuisine.com keep every serving size with its own amounts and times. If a recipe for a larger machine is too much for the bowl, Pentolino scales it down.
- **Reduce to a target weight:** consistency comes from the scale, not the clock.
- **Season by percent:** salt matches what is actually in the bowl.
- **Recipes from the web:** paste recipe text or a saved page in German, English, French, Italian or Spanish and get guided steps. Pentolino tells you what it could not take over.
- **Any AI, no API key:** share a brief with ChatGPT, Claude or Gemini and paste the answer back. The AI can also rewrite a recipe or read one from a photo, and the brief includes allergies, diet and the steamer attachment if you set them. Every recipe is checked against the machine's limits first.
- **Manual control:** temperature, time, speed, reverse and tare, plus quick programmes from chopping onions to the pre-rinse. If water or food is missing, Pentolino says so before the start. The machine's limits are built in, and error codes are explained in plain words.
- **5 languages:** German, French, Italian, Spanish and English, including the spoken steps.

## Current status

| Area | Status |
|---|---|
| Recipes, validation, import, AI brief | ✅ done |
| Bluetooth: status, scale, pause, stop, end of programme | ✅ checked on a real machine |
| Start | ✅ settings from the app, confirmed on the machine |
| Turbo | ✅ hold the button on the machine, the app notices |
| Heating and a complete recipe on the machine | ✅ checked on a real machine |
| Scale without lid and measuring cup | ✅ checked on a real machine |
| Time left, notifications and announcements with the phone locked | 🟡 checked in the emulator with the screen off, not yet with a real machine |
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
npm run build   # web app and pentolino.html in apps/app/dist

# APK, needs Java 21 and the Android SDK
npm run build:android -w @pentolino/app && cd apps/app/android && ./gradlew assembleRelease
```

## Legal

Pentolino is an independent free project, not affiliated with Lidl or the machine's manufacturer. *Monsieur Cuisine* is a trademark of its owner. Pentolino uses neither the Lidl cloud nor a Lidl account and only talks to your own machine. MIT licence. How your data is handled is explained in the [privacy notice](docs/PRIVACY.en.md).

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
