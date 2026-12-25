import { registerPlugin } from '@capacitor/core';

// Android-WebViews haben keine eigene Sprachausgabe, deshalb die Stimme des Systems. Gegenstück: SpeechPlugin.java.
const plugin = registerPlugin<{ speak(o: { text: string; lang: string; rate: number }): Promise<void> }>('Speech');

/** Eine leere Ansage löst die laufende ab. */
export function hush(): void {
  void plugin.speak({ text: '', lang: '', rate: 1 }).catch(() => {});
}

export function speak(text: string, lang: string, rate = 1): void {
  void plugin.speak({ text, lang, rate }).catch(() => {});
}
