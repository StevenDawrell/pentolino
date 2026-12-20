import { SimLink } from '@pentolino/device';
import { startServer } from './server';

/**
 * Startbarer lokaler Server. Heute treibt er den Simulator, damit die ganze
 * App-Strecke ohne echtes Gerät läuft. Umschalten auf das echte Gerät: hier
 * den SimLink durch den künftigen Geräte-Adapter ersetzen.
 */
const port = Number(process.env.PENTOLINO_PORT ?? 8787);
const link = new SimLink({ timeScale: 1 });
void link.connect();

startServer(link, port).then((h) => {
  console.log(`Pentolino-Server läuft auf ws://localhost:${h.port} (Simulator)`);
  const stop = () => void h.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
});
