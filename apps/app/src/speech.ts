/** Sprachansagen offline über die Stimmen des Geräts. */
export function speak(text: string, lang: string): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voice = synth.getVoices().find((v) => v.lang === lang) ?? synth.getVoices().find((v) => v.lang.startsWith(lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = 1.02;
    synth.speak(u);
  } catch {
    /* Ansagen sind nett, aber nie wichtig genug für einen Absturz. */
  }
}
