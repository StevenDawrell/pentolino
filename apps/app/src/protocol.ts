/**
 * Mitschnitt des Bluetooth-Verkehrs, nur im Arbeitsspeicher und nur auf Wunsch als Datei.
 * Enthält Uhrzeit und Rahmen, aber weder Gerätename noch Adresse oder Rezepttext.
 */
const MAX = 20_000;
const lines: string[] = [];
let lastAnswer = new Map<number, string>();

export function record(dir: '>' | '<' | '#', text: string): void {
  if (dir === '#') lastAnswer = new Map();
  const opcode = text.slice(6, 8);
  // Die Waage wird ständig abgefragt. Festhalten, was sich ändert, nicht jede Frage.
  if (dir === '>' && opcode === '20') return;
  if (dir === '<' && opcode === '60' && text.startsWith('5AA5')) {
    const body = text.slice(10); // ohne Prüfsumme und laufende Nummer
    if (lastAnswer.get(text.length) === body) return;
    lastAnswer.set(text.length, body);
  }
  lines.push(`${new Date().toISOString().slice(11, 23)} ${dir} ${text}`);
  if (lines.length > MAX) lines.splice(0, MAX / 10);
}

export const hasProtocol = (): boolean => lines.length > 0;

export function saveProtocol(): void {
  const head = `Pentolino ${__APP_VERSION__}, Zeiten in UTC, > zum Gerät, < vom Gerät, # Verbindung`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([[head, ...lines, ''].join('\n')], { type: 'text/plain' }));
  a.download = 'pentolino-protokoll.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
