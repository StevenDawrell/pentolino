<!-- Reading the source? Then here is a secret: a little pot is waiting at the very bottom. Click it. -->
<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" title="Pentolino, cuoci!" />

# Pentolino

### Your Monsieur Cuisine compact finally has a screen.

**Weigh, stir, cook, season, spoken instead of read.**<br>
Offline. No account. No cloud. Recipes from your own AI.

[Deutsche Version](README.md)

<img src="docs/media/desktop-dark.png" width="820" alt="Pentolino on a laptop: home screen in the dark theme" />

</div>

## Try it now

**[Download pentolino.html](https://github.com/StevenDawrell/pentolino/releases/latest/download/pentolino.html)** and open it. A single file, no installation, works offline in any current browser on Windows, macOS, Linux and Android.

> **Status:** Pentolino connects directly to the compact over **Bluetooth** (Chrome or Edge on Windows, macOS, Linux, Android). This is a **test version**: the commands were measured on a real device, a complete recipe has not been cooked yet. Without a machine, use the demo mode under *Settings → Device*. See [Current status](#current-status).

**Connect:** Pentolino asks for the machine at startup and shows the steps: switch the compact on, hold the button with the three lines for about 3 seconds until the chef's hat pulses blue, then search for the device. Each step is confirmed with the flashing Start button on the machine.

## What it does

The Monsieur Cuisine compact is a capable 1100 W kitchen machine with a scale, heating up to 130 °C and turbo, but it has no display. Pentolino turns your phone, tablet or laptop into that display.

- **Hands-free flow:** Pentolino tells you what goes in next. Once the scale settles, the app advances by itself. If there is too much, it warns you and waits. Tolerance and auto-advance are adjustable.
- **Reduce to a target weight:** consistency comes from the scale, not the clock.
- **Season by percent:** salt always matches what is actually in the bowl.
- **Live rescaling:** put in too much of the main ingredient and everything else adapts.
- **Learns your taste:** one tap for "too thin" or "too salty" after dinner, and the recipe improves.
- **Paste recipes from the web:** copy German recipe text or open a saved web page, and Pentolino turns it into guided steps with weights, times, temperatures and speeds.
- **Any AI, no API key:** share a brief with ChatGPT, Claude, Gemini or Le Chat and share the JSON answer back. Every recipe is validated against the machine limits, and errors become a one-tap correction brief.
- **Full manual control:** temperature, time, speed 1–10, turbo, reverse and tare, with the safety rules built in.
- **4 themes, 5 languages** (DE/AT/CH, FR/CH/BE, IT/CH, ES, EN), and layouts for portrait, landscape and desktop.

## Build from source

```bash
npm install
npm run dev     # opens the app, add ?demo to the address for demo mode
npm run check   # typecheck and all tests
```

The simulator models heating, evaporation, scale noise and the lid switch.

## Current status

| Area | Status |
|---|---|
| Recipe format, validation, import, AI brief | ✅ done |
| Guided cooking, manual control, scale with tolerance | ✅ done |
| 5 languages, 4 themes, PWA, single file | ✅ done. FR, IT, ES and EN are machine-translated |
| App ↔ local server connection | ✅ done, the server drives the simulator |
| Bluetooth: status, scale, pause, stop, sending settings | ✅ measured on a real device |
| Start | ✅ settings come from the app, the button on the machine starts it |
| Turbo and changes while running | on the machine only |
| Changing the device's Wi-Fi over Bluetooth | 🟡 preview of the flow in the app |
| A complete recipe on the real device | 🟡 built in, not yet verified on the machine |

Pentolino never uses the Lidl cloud or a Lidl account. All changes are listed in the [changelog](CHANGELOG.md) (German).

## Legal

Pentolino is an independent free project, not affiliated with Lidl or the device's manufacturer. *Monsieur Cuisine* is a trademark of its owner. MIT licence.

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
