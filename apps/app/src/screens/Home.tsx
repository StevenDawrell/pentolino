import { useLayoutEffect, useRef } from 'preact/hooks';
import device from '../assets/compact.webp?inline';
import { store, useStore } from '../store';
import { estimateMinutes } from '../recipeInfo';
import { IconAdd, IconAi, IconManual } from '../ui/icons';
import { InstallItem } from '../ui/Install';
import { showPage } from './Recipes';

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

export function Home() {
  const s = useStore();
  const t = store.t;
  const cur = store.current;
  const title = cur?.recipe.title ?? '';
  const { name, img } = useNestle(title);
  return (
    <div class="home">
      {cur && (
        <section class="hero">
          <span class="for">{t('home.suggestion')}</span>
          <p ref={name} class={`what${title.length > 44 ? ' xl' : title.length > 24 ? ' lg' : ''}`} style={{ '--n': longest(title) }}>{title}</p>
          <ul class="meta">
            <li>{estimateMinutes(cur.recipe)} min</li>
            <li>{t('home.servings', { n: cur.recipe.servings })}</li>
            <li>{t('home.steps', { n: cur.recipe.steps.length })}</li>
          </ul>
          <img ref={img} src={device} alt="" width="720" height="790" />
          <button type="button" class="go" onClick={() => store.openRecipe(cur.id)}>{t('home.cook')}</button>
        </section>
      )}
      <section class="fast">
        <h2>{t('home.quick')}</h2>
        <div class="list">
          <button type="button" class="item" onClick={() => store.set({ tab: 'ai' })}>
            <span class="n"><IconAi /></span>
            <span class="t"><b>{t('home.quick.ai')}</b><br /><span class="sub">{t('home.quick.aiSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => store.set({ tab: 'manual' })}>
            <span class="n"><IconManual /></span>
            <span class="t"><b>{t('home.quick.manual')}</b><br /><span class="sub">{t('home.quick.manualSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => { showPage('import'); store.set({ tab: 'recipes' }); }}>
            <span class="n"><IconAdd /></span>
            <span class="t"><b>{t('home.quick.import')}</b><br /><span class="sub">{t('home.quick.importSub')}</span></span>
          </button>
          <InstallItem />
        </div>
      </section>
      <section class="mine">
        <h2>{t('rec.library')}</h2>
        <div class="tiles">
          {s.library.slice(0, 6).map((e) => (
            <button type="button" class="tile" onClick={() => store.openRecipe(e.id)}>
              <b>{e.recipe.title}</b>
              <span class="sub">{estimateMinutes(e.recipe)} min</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
