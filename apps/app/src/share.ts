/**
 * Teilen an KI-Apps. Android und iOS zeigen das System-Teilen-Menü; dort tauchen
 * ChatGPT, Claude, Gemini & Co. auf. Ohne Teilen-Funktion (Desktop) wird kopiert.
 */
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareBrief(text: string, fileName: string, intro: string): Promise<ShareOutcome> {
  const file = new File([text], fileName, { type: 'text/markdown' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: intro, title: fileName });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ text, title: fileName });
      return 'shared';
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
  }
  return (await copy(text)) ? 'copied' : 'failed';
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function paste(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
