import { Clipboard } from '@capacitor/clipboard';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { ShareOutcome } from '../share';

async function shareFile(text: string, fileName: string, intro?: string): Promise<ShareOutcome> {
  try {
    const { uri } = await Filesystem.writeFile({ path: fileName, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: fileName, files: [uri], ...(intro ? { text: intro } : {}) });
    return 'shared';
  } catch (e) {
    return /cancel/i.test(String((e as Error | null)?.message)) ? 'cancelled' : 'failed';
  }
}

/** Aufträge und Fotos liegen zum Teilen kurz als Datei im Zwischenspeicher. Hat die andere App sie gelesen, sollen sie dort nicht liegen bleiben. */
const tidy = (path: string) => setTimeout(() => void Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => {}), 10 * 60_000);

export async function shareBrief(text: string, fileName: string, intro: string): Promise<ShareOutcome> {
  const o = await shareFile(text, fileName, intro);
  tidy(fileName);
  return o !== 'failed' ? o : (await copy(text)) ? 'copied' : 'failed'; // Fernseher haben oft nichts zum Teilen
}

export const canSharePhoto = (): boolean => true;

const base64 = (file: Blob): Promise<string> => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result).split(',')[1] ?? '');
  r.onerror = () => fail(r.error);
  r.readAsDataURL(file);
});

/** Foto mit Auftrag. Manche Apps nehmen neben einem Bild keinen Text an, darum liegt er auch in der Zwischenablage. */
export async function sharePhoto(text: string, photo: File): Promise<ShareOutcome> {
  const copied = await copy(text);
  try {
    const { uri } = await Filesystem.writeFile({ path: photo.name, data: await base64(photo), directory: Directory.Cache });
    tidy(photo.name);
    await Share.share({ files: [uri], text });
    return 'shared';
  } catch (e) {
    if (/cancel/i.test(String((e as Error | null)?.message))) return 'cancelled';
    return copied ? 'copied' : 'failed';
  }
}

export async function shareText(text: string, title: string): Promise<ShareOutcome> {
  try {
    await Share.share({ text, title });
    return 'shared';
  } catch (e) {
    if (/cancel/i.test(String((e as Error | null)?.message))) return 'cancelled';
    return (await copy(text)) ? 'copied' : 'failed';
  }
}

/** Legt die Datei unter Dokumente/Pentolino ab. Sie bleibt dort, auch wenn man die App löscht. */
export async function save(text: string, fileName: string): Promise<'downloads' | 'documents' | 'shared' | 'failed'> {
  try {
    await Filesystem.writeFile({ path: `Pentolino/${fileName}`, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
    return 'documents';
  } catch {
    return 'failed';
  }
}

export const sendFile = (text: string, fileName: string): Promise<ShareOutcome> => shareFile(text, fileName);

export async function copy(text: string): Promise<boolean> {
  return Clipboard.write({ string: text }).then(() => true, () => false);
}

export async function paste(): Promise<string | null> {
  return Clipboard.read().then((r) => r.value, () => null);
}

/** Speichern heißt unter Android: über „Teilen“ an Dateien, Drive oder eine Nachricht geben. */
export function download(text: string, fileName: string): void {
  void shareFile(text, fileName);
}
