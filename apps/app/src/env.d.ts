/** Aus package.json, gesetzt in vite.config.ts. */
declare const __APP_VERSION__: string;

/** Bild als data:-Adresse, damit es auch in der einzelnen HTML-Datei steckt. */
declare module '*.webp?inline' {
  const src: string;
  export default src;
}
