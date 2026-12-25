import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import device from '../assets/compact.webp?inline';

/** Rückt das Gerät am Handy neben die letzte Zeile des Namens, wenn sie kurz genug ist. Sonst steht es darunter. */
function useNestle(title: string) {
  const name = useRef<HTMLParagraphElement>(null);
  const img = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      if (!name.current || !img.current) return;
      const text = document.createRange();
      text.selectNodeContents(name.current);
      const last = [...text.getClientRects()].at(-1);
      const free = last && last.right + 10 < img.current.getBoundingClientRect().left;
      img.current.style.setProperty('--lift', free ? `${Math.round(last.height)}px` : '0px');
    };
    const watch = new ResizeObserver(fit);
    watch.observe(name.current!);
    void document.fonts?.ready.then(fit);
    return () => watch.disconnect();
  }, [title]);
  return { name, img };
}

/** Das längste Stück ohne Trennstelle bestimmt, wie groß der Name höchstens sein darf. */
const longest = (title: string) => Math.max(...title.split(/[\s-]+/).map((x) => x.length + 1));

/** Farbfläche oben auf der Startseite: ein Gericht, das Gerät, darunter die Knöpfe (`children`). */
export function Hero({ label, title, meta, children }: { label: string; title: string; meta: string[]; children: ComponentChildren }) {
  const { name, img } = useNestle(title);
  return (
    <section class="hero">
      <span class="for">{label}</span>
      <p ref={name} class={`what${title.length > 44 ? ' xl' : title.length > 24 ? ' lg' : ''}`} style={{ '--n': longest(title) }}>{title}</p>
      <ul class="meta">{meta.map((x) => <li>{x}</li>)}</ul>
      <img ref={img} src={device} alt="" width="720" height="790" />
      {children}
    </section>
  );
}
