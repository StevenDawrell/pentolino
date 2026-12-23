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

export async function shareBrief(text: string, fileName: string, intro: string): Promise<ShareOutcome> {
  const o = await shareFile(text, fileName, intro);
  return o !== 'failed' ? o : (await copy(text)) ? 'copied' : 'failed'; // Fernseher haben oft nichts zum Teilen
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
