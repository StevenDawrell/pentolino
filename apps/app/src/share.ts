/**
 * Teilen an KI-Apps. Android und iOS zeigen das System-Teilen-Menü; dort tauchen
 * ChatGPT, Claude, Gemini & Co. auf. Ohne Teilen-Funktion (Desktop) wird kopiert.
 */
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareBrief(text: string, fileName: string, intro: string): Promise<ShareOutcome> {
  // Chrome teilt nur bestimmte Dateitypen, .txt gehört dazu, .md nicht.
  const file = new File([text], fileName, { type: 'text/plain' });
  const ways: ShareData[] = [];
  if (navigator.canShare?.({ files: [file] })) ways.push({ files: [file], text: intro, title: fileName });
  if ('share' in navigator) ways.push({ text, title: fileName });
  for (const data of ways) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copy(text)) ? 'copied' : 'failed';
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyOldWay(text);
  }
}

/** Direkt vom Handy geöffnete Dateien gelten in Chrome als unsicher: kein Teilen, keine Zwischenablage. Das hier geht trotzdem. */
function copyOldWay(text: string): boolean {
  const a = document.createElement('textarea');
  a.value = text;
  a.readOnly = true; // sonst springt am Handy die Tastatur auf
  a.style.cssText = 'position:fixed;top:0;opacity:0';
  const focused = document.activeElement;
  document.body.append(a);
  a.select();
  a.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch { /* dann meldet es der Aufrufer */ }
  a.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return ok;
}

export async function paste(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
