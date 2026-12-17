<div align="center">

<img src="apps/app/public/icon.svg" width="96" alt="" />

# Mijote

### Your Monsieur Cuisine compact finally has a screen.

**Weigh, stir, cook, season, spoken instead of read.**<br>
Offline. No account. No cloud. Recipes from your own AI.

[Deutsche Version](README.md)

<img src="docs/media/desktop-dark.png" width="820" alt="Mijote on a laptop: home screen in the dark theme" />

</div>

## What it does

The Monsieur Cuisine compact is a capable 1100 W kitchen machine with a scale, heating up to 130 °C and turbo, but it has no display. Mijote turns your phone, tablet or laptop into that display.

- **Hands-free flow:** Mijote tells you what goes in next. The scale counts, and the app advances by itself.
- **Reduce to a target weight:** consistency comes from the scale, not the clock.
- **Season by percent:** salt always matches what is actually in the bowl.
- **Live rescaling:** put in too much of the main ingredient and everything else adapts.
- **Learns your taste:** one tap for "too thin" or "too salty" after dinner, and the recipe improves.
- **Any AI, no API key:** share a brief with ChatGPT, Claude, Gemini or Le Chat and share the JSON answer back. Every recipe is validated against the machine limits, and errors become a one-tap correction brief.
- **Full manual control:** temperature, time, speed 1–10, turbo, reverse and tare, with the safety rules built in.
- **4 themes, 5 languages** (DE/AT/CH, FR/CH/BE, IT/CH, ES, EN), and layouts for portrait, landscape and desktop.

## Try it

```bash
npm install
npm run dev     # app with the built-in physics simulator
npm run check   # typecheck + 58 tests
```

No device is needed yet. The simulator models heating, evaporation, scale noise and the lid switch.

## Roadmap

Phase 0 (foundation) is done. Next come capturing the device traffic, decoding the protocol, a Bluetooth bridge with an Android app, and an optional local Wi-Fi stand-in server. Mijote never uses the Lidl cloud or a Lidl account.

## Legal

Mijote is an independent free project, not affiliated with Lidl or the device's manufacturer. *Monsieur Cuisine* is a trademark of its owner. MIT licence.
