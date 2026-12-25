// iPhones sprechen von selbst erst, wenn einmal nach einem Tipp gesprochen wurde. Ein stummer Satz genügt.
if ('speechSynthesis' in window) window.addEventListener('click', () => {
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  window.speechSynthesis.speak(u);
}, { once: true, capture: true });

/** Bricht die laufende Ansage ab, damit ein Ton nicht hineinklingt. */
export function hush(): void {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* dann spricht sie eben zu Ende */
  }
}

/** Sprachansagen offline über die Stimmen des Geräts. */
export function speak(text: string, lang: string, rate = 1): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voice = synth.getVoices().find((v) => v.lang === lang) ?? synth.getVoices().find((v) => v.lang.startsWith(lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = rate;
    synth.speak(u);
  } catch {
    /* Ansagen sind nett, aber nie wichtig genug für einen Absturz. */
  }
}
