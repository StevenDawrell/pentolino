# @pentolino/server – lokaler Server

Ein kleiner Server im eigenen Heimnetz, bisher mit dem Simulator.
Die App verbindet sich per `WlanLink` dorthin und spricht nur die App-eigenen
`Command`/`DeviceStatus`-Objekte (Draht-Vertrag: `packages/device/src/wire.ts`).

## Starten

```bash
npm run start -w @pentolino/server
```

Der Server zeigt die vollständige Adresse samt Schlüssel an, z. B. `ws://127.0.0.1:8787/?key=…`. Diese in der App unter
*Einstellungen → Gerät* eintragen.

| Variable | Standard | Bedeutung |
|---|---|---|
| `PENTOLINO_PORT` | `8787` | Port |
| `PENTOLINO_HOST` | `127.0.0.1` | `0.0.0.0` macht den Server im Heimnetz erreichbar, z. B. fürs Handy |
| `PENTOLINO_KEY` | zufällig bei jedem Start | Fester Schlüssel, damit die Adresse gleich bleibt |

## Sicherheit

- **Schlüssel ist Pflicht.** Browser wenden die Same-Origin-Regel nicht auf WebSockets an. Ohne Schlüssel könnte jede
  geöffnete Webseite den Server ansprechen und ein Gerät mit 1100 W starten.
- Jeder Befehl wird geprüft, bevor er das Gerät erreicht. Nachrichten über 4 KB und tote Verbindungen werden getrennt.
- `ws://` ist unverschlüsselt. Das ist nur im eigenen Heimnetz in Ordnung, nicht über das Internet.
- Ist die App über `https://` geöffnet, blockieren Browser `ws://` zu anderen Rechnern. `pentolino.html` als Datei ist davon nicht betroffen.

## Womit er arbeitet

Der Server treibt den **Simulator** (`SimLink`). Zum echten Gerät geht Pentolino direkt per Bluetooth, ohne Server.
Jede andere Verbindung mit `info`, `status`, `send` und `subscribe` (`ServableLink`) lässt sich in `src/main.ts` einsetzen.
