/** Was von außen hereinkommt. Im Browser nur Text; die Android-App (native/incoming.ts) kann mehr. */
export function onShared(_: (text: string) => void): void {}

/** Holt zu einem Link den Text der Seite. Im Browser nicht erlaubt, dort bleibt der Text, wie er ist. */
export async function resolveText(text: string): Promise<string | null> {
  return text;
}
