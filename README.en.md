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

## What it does

The Monsieur Cuisine compact is a capable 1100 W kitchen machine with a scale, heating up to 130 °C and turbo, but it has no display. Pentolino turns your phone, tablet or laptop into that display.

- **Hands-free flow:** Pentolino tells you what goes in next. The scale counts, and the app advances by itself.
- **Reduce to a target weight:** consistency comes from the scale, not the clock.
- **Season by percent:** salt always matches what is actually in the bowl.
- **Live rescaling:** put in too much of the main ingredient and everything else adapts.
- **Learns your taste:** one tap for "too thin" or "too salty" after dinner, and the recipe improves.
- **Paste recipes from the web:** copy German recipe text or open a saved web page, and Pentolino turns it into guided steps with weights, times, temperatures and speeds.
- **Any AI, no API key:** share a brief with ChatGPT, Claude, Gemini or Le Chat and share the JSON answer back. Every recipe is validated against the machine limits, and errors become a one-tap correction brief.
- **Full manual control:** temperature, time, speed 1–10, turbo, reverse and tare, with the safety rules built in.
- **4 themes, 5 languages** (DE/AT/CH, FR/CH/BE, IT/CH, ES, EN), and layouts for portrait, landscape and desktop.

## Try it

```bash
npm install
npm run dev     # app with the built-in physics simulator
npm run check   # typecheck + 120 tests
```

No device is needed yet. The simulator models heating, evaporation, scale noise and the lid switch.

## Roadmap

Phase 0 (foundation) is done. Next come capturing the device traffic, decoding the protocol, a Bluetooth bridge with an Android app, and an optional local Wi-Fi stand-in server. Pentolino never uses the Lidl cloud or a Lidl account.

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
