import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { SimLink } from '@pentolino/device';
import { startServer } from './server';

/**
 * Startbarer lokaler Server. Heute treibt er den Simulator, damit die ganze
 * App-Strecke ohne echtes Gerät läuft. Umschalten auf das echte Gerät: hier
 * den SimLink durch den künftigen Geräte-Adapter ersetzen.
 */
const { PENTOLINO_PORT = '8787', PENTOLINO_HOST: host = '127.0.0.1', PENTOLINO_KEY } = process.env;
const key = PENTOLINO_KEY || randomBytes(16).toString('hex');
const link = new SimLink({ timeScale: 1 });
await link.connect();

try {
  const server = await startServer(link, { port: Number(PENTOLINO_PORT), host, key });
  const hosts = host === '0.0.0.0'
    ? Object.values(networkInterfaces()).flatMap((n) => n ?? []).filter((n) => n.family === 'IPv4' && !n.internal).map((n) => n.address)
    : [host];
  console.log('Pentolino-Server läuft (Simulator). Diese Adresse in der App unter Einstellungen → Gerät eintragen:');
  for (const h of hosts) console.log(`  ws://${h}:${server.port}/?key=${encodeURIComponent(key)}`);
  if (!PENTOLINO_KEY) console.log('Der Schlüssel gilt bis zum Neustart. Fest vergeben: PENTOLINO_KEY setzen.');
  const stop = () => void server.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} catch (e) {
  console.error('Server startet nicht:', e instanceof Error ? e.message : e);
  process.exit(1);
}
