/**
 * Bedienung mit Fernbedienung oder Pfeiltasten: Der Fokus springt zum nächsten Bedienelement in der
 * gedrückten Richtung. OK drückt es, auch bei Schaltern, die sonst nur auf die Leertaste hören.
 */
type Dir = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';
const TARGETS = 'button:not(:disabled),a[href],input:not(:disabled),select,textarea,summary';
const isText = (e: Element | null): e is HTMLInputElement | HTMLTextAreaElement =>
  e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && /^(text|password|search|url|number)$/.test(e.type));

export function nextTarget(from: DOMRect, dir: Dir, rects: readonly DOMRect[]): number {
  const horizontal = dir === 'ArrowLeft' || dir === 'ArrowRight';
  const sign = dir === 'ArrowRight' || dir === 'ArrowDown' ? 1 : -1;
  const cx = (r: DOMRect) => r.x + r.width / 2;
  const cy = (r: DOMRect) => r.y + r.height / 2;
  /** Abstand quer zur Richtung, 0 wenn sich die Kanten überlappen. */
  const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);
  let best = -1;
  let score = Infinity;
  rects.forEach((r, i) => {
    const ahead = sign * (horizontal ? cx(r) - cx(from) : cy(r) - cy(from));
    if (ahead <= 4) return;
    const side = horizontal ? gap(from.top, from.bottom, r.top, r.bottom) : gap(from.left, from.right, r.left, r.right);
    const off = Math.abs(horizontal ? cy(r) - cy(from) : cx(r) - cx(from));
    const s = ahead + side * 3 + off * 0.2;
    if (s < score) { score = s; best = i; }
  });
  return best;
}

export function enableDpad(): void {
  document.addEventListener('keydown', (e) => {
    const cur = document.activeElement as HTMLElement | null;
    if (e.key === 'Enter' && cur instanceof HTMLInputElement && cur.type === 'checkbox') {
      e.preventDefault();
      cur.click();
      return;
    }
    if (!/^Arrow/.test(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (isText(cur) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    const gates = document.querySelectorAll('.gate,.egg');
    const root = gates[gates.length - 1] ?? document;
    const all = [...root.querySelectorAll<HTMLElement>(TARGETS)].filter((x) => x !== cur && x.offsetParent !== null);
    const inside = cur && cur !== document.body && root.contains(cur);
    const i = inside ? nextTarget(cur.getBoundingClientRect(), e.key as Dir, all.map((x) => x.getBoundingClientRect()))
      : Math.max(0, all.findIndex((x) => x.classList.contains('go'))); // ohne Fokus zuerst der Hauptknopf
    e.preventDefault();
    all[i]?.focus();
    all[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}
