/** Längste Seite. Schrift aus einem Kochbuch bleibt damit gut lesbar. */
const MAX_PX = 2000;

/**
 * Zeichnet das Foto neu, bevor es geteilt wird. Dabei fallen die versteckten Angaben weg, die Kameras
 * hineinschreiben, etwa Ort, Zeit und Handy. `null`, wenn der Browser das Bild nicht lesen kann.
 */
export async function cleanPhoto(file: Blob): Promise<{ file: File; preview: string } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const draw = (max: number) => {
      const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bitmap.width * k));
      c.height = Math.max(1, Math.round(bitmap.height * k));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; // JPEG kennt kein Durchsichtig
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bitmap, 0, 0, c.width, c.height);
      return c;
    };
    const big = draw(MAX_PX);
    const preview = draw(240).toDataURL('image/jpeg', 0.8);
    const blob = await new Promise<Blob | null>((done) => big.toBlob(done, 'image/jpeg', 0.88));
    bitmap.close();
    return blob && { file: new File([blob], 'rezeptfoto.jpg', { type: 'image/jpeg' }), preview };
  } catch {
    return null;
  }
}
