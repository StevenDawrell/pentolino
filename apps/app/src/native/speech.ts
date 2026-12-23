import { registerPlugin } from '@capacitor/core';

// Android-WebViews haben keine eigene Sprachausgabe, deshalb die Stimme des Systems. Gegenstück: SpeechPlugin.java.
const plugin = registerPlugin<{ speak(o: { text: string; lang: string; rate: number }): Promise<void> }>('Speech');

export function speak(text: string, lang: string, rate = 1): void {
  void plugin.speak({ text, lang, rate }).catch(() => {});
}
