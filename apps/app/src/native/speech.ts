import { TextToSpeech } from '@capacitor-community/text-to-speech';

/** Android-WebViews haben keine eigene Sprachausgabe, deshalb die Stimme des Systems. */
export function speak(text: string, lang: string, rate = 1): void {
  void TextToSpeech.stop().catch(() => {}).then(() => TextToSpeech.speak({ text, lang, rate })).catch(() => {});
}
