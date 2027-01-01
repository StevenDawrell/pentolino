import {
  addIngredient, changeIngredient, changeStep, changeStepType, checkEdit, fieldRange, insertStep, isMissing, isUnit, keepSizes, LIMITS, maxTime, moveStep, newStep,
  removeIngredient, removeStep, rescale, sizesOf, STEP_TYPES, stepFields, UNITS, WHERE,
  type EditRecipe, type EditStep, type Issue, type Recipe, type StepField, type StepType, type Unit,
} from '@pentolino/recipe';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isDirty, type Draft } from '../draft';
import { store, useStore } from '../store';
import { NumField, TimeField } from '../ui/NumField';
import { Seg } from '../ui/Seg';

const input = (e: Event) => (e.target as HTMLInputElement).value;
const atMost = (s: number) => (s % 60 ? `${s} s` : `${s / 60} min`);

/** Rezept als Formular: links Zutaten und Notizen, rechts die Schritte. Gespeichert wird nur, was die Prüfung besteht. */
export function Editor({ onClose }: { onClose: () => void }) {
  const s = useStore();
  if (s.draftNext) return <Waiting now={s.draft!} next={s.draftNext} />;
  return s.draft && <Form d={s.draft} onClose={onClose} />;
}

/** Im Editor liegt noch etwas Ungespeichertes. Erst fragen, dann das Nächste öffnen. */
function Waiting({ now, next }: { now: Draft; next: Draft }) {
  const t = store.t;
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => stay.current?.focus(), []);
  const name = (d: Draft) => d.recipe.title.trim() || t('ed.titleNew');
  return (
    <section class="card single">
      <h2>{t('ed.unsaved', { name: name(now) })}</h2>
      <p class="sub">{t('ed.unsavedAsk', { name: name(next) })}</p>
      <div class="row">
        <button ref={stay} type="button" class="go small" onClick={() => store.set({ draftNext: null })}>{t('ed.resume')}</button>
        <button type="button" class="ghost" onClick={() => store.setDraft(next)}>{t('ed.discardOpen')}</button>
      </div>
    </section>
  );
}

function Form({ d, onClose }: { d: Draft; onClose: () => void }) {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const r = d.recipe;
  const check = checkEdit(r);
  const [page, setPage] = useState<'parts' | 'steps'>('parts');
  const [more, setMore] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  /** Stelle, an der gerade ein Schritt eingefügt wird. */
  const [adding, setAdding] = useState<number | null>(null);
  /** Beim eigenen neuen Rezept wird aus „fehlt noch“ erst nach dem ersten Speichern ein roter Fehler, beim Import sofort. */
  const [tried, setTried] = useState(!d.from);
  const [undo, setUndo] = useState<{ text: string; draft: Draft } | null>(null);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState('');
  const root = useRef<HTMLDivElement>(null);
  /** Dorthin springt der Fokus nach dem nächsten Zeichnen. */
  const want = useRef<string | null>(null);
  const [, redraw] = useState(0);
  const focus = (path: string, attr = 'data-path') => { want.current = `[${attr}="${path}"]`; redraw((n) => n + 1); };
  // Nicht useEffect: Der liefe bei schnellem Tippen erst nach dem nächsten Zeichnen und suchte ein Feld, das es noch nicht gibt.
  useLayoutEffect(() => {
    if (!want.current) return;
    const el = root.current?.querySelector<HTMLElement>(want.current);
    want.current = null;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
  });
  useEffect(() => {
    root.current?.closest('.main')?.scrollTo(0, 0);
    root.current?.querySelector('h2')?.focus({ preventScroll: true });
  }, []);

  const change = (recipe: EditRecipe) => { setUndo(null); store.setDraft({ ...d, recipe: keepSizes(r, recipe) }); };
  /** Löschen und Umrechnen gehen sofort, dafür gibt es den Weg zurück. */
  const withUndo = (next: Draft, text: string) => { store.setDraft({ ...next, recipe: keepSizes(r, next.recipe) }); setUndo({ text, draft: d }); };

  // ---------- Funde am Feld ----------
  const issues = (path: string): Issue[] => check.at.get(path) ?? [];
  const soft = (x: Issue) => !tried && isMissing(r, x);
  const real = (path: string) => [...check.at].filter(([p]) => p.startsWith(path)).flatMap(([, list]) => list).filter((x) => x.level === 'error' && !soft(x)).length;
  /** Diese beiden nennen den falschen Wert. Fehlt er, liest sich das nicht. */
  const say = (x: Issue) => (!isMissing(r, x) ? i.issue(x)
    : x.code === 'step.ingredient.unknown' ? t('ed.pick')
    : x.code === 'step.speed.range' ? t('ed.pickSpeed', { min: x.params.min!, max: x.params.max! }) : i.issue(x));
  const attrs = (path: string) => ({
    'data-path': path,
    'aria-invalid': issues(path).some((x) => x.level === 'error' && !soft(x)) || undefined,
    'aria-describedby': issues(path).length ? `ed-is-${path}` : undefined,
  });
  const tips = d.notes?.filter((x) => x.code !== 'sizes'); // dafür steht oben ed.sizes, solange es noch stimmt
  const notes = (path: string, list = issues(path)) => list.length > 0 && (
    <div id={`ed-is-${path}`} class="ed-notes">
      {list.map((x) => <div class={x.level === 'warning' ? 'warn' : soft(x) ? 'sub' : 'err'}>{x.level === 'warning' ? '! ' : soft(x) ? '' : '✕ '}{say(x)}</div>)}
    </div>
  );
  /** Was keinem sichtbaren Feld gehört, steht am Schritt selbst. Verschwiegen wird nichts. */
  const stray = (n: number, shown: readonly string[]) =>
    [...check.at].filter(([p]) => p === `steps[${n}]` || (p.startsWith(`steps[${n}].`) && !shown.includes(p.slice(`steps[${n}].`.length)))).flatMap(([, list]) => list);

  const firstError = () => {
    const hit = [...check.at].find(([, list]) => list.some((x) => x.level === 'error'));
    if (!hit) return;
    const [path] = hit;
    const n = /^steps\[(\d+)\]/.exec(path);
    setPage(path.startsWith('steps') ? 'steps' : 'parts');
    if (!n) return focus(path);
    const at = Number(n[1]);
    setOpen(at);
    // Ohne eigenes Feld führt der Weg zum Schritt.
    focus(['type', ...stepFields(r.steps[at]!)].some((f) => path === `${n[0]}.${f}`) ? path : n[0]);
  };
  const save = () => {
    if (check.recipe) {
      store.saveDraft(check.recipe);
      return onClose();
    }
    setTried(true);
    firstError();
  };
  const leave = () => {
    if (!isDirty(d)) store.setDraft(null);
    onClose();
  };

  // ---------- Zutaten ----------
  const ingredient = (n: number, patch: Record<string, unknown>) => change(changeIngredient(r, n, patch));
  const nameOf = (id: unknown) => r.ingredients.find((g) => g.id === id)?.name.trim() || '';
  const dropIngredient = (n: number) => {
    const name = r.ingredients[n]!.name.trim() || t('ed.ingredient');
    const { recipe, steps } = removeIngredient(r, n);
    withUndo({ ...d, recipe }, steps ? t('ed.goneWith', { name, n: steps }) : t('ed.gone', { name }));
    setMore(null);
    if (steps) setOpen(null);
    focus('undo');
  };
  const weigh = (id: string) => {
    change(insertStep(r, r.steps.length, { type: 'weigh', ingredient: id }));
    setPage('steps');
    setOpen(r.steps.length);
    focus(`steps[${r.steps.length}]`);
  };

  // ---------- Schritte ----------
  const step = (n: number, patch: Record<string, unknown>) => change(changeStep(r, n, patch));
  const add = (at: number, type: StepType) => {
    change(insertStep(r, at, newStep(type, r)));
    setAdding(null);
    setOpen(at);
    focus(`steps[${at}]`);
  };
  const move = (n: number, to: number) => {
    change(moveStep(r, n, to));
    if (open === n) setOpen(to);
    else if (open === to) setOpen(n);
    setAdding(null);
    setSaid(t('ed.moved', { from: n + 1, to: to + 1 }));
    // Am Rand ist der gedrückte Knopf aus, dann übernimmt der andere.
    const up = to < n;
    focus(`${to}-${up ? (to === 0 ? 'down' : 'up') : to === r.steps.length - 1 ? 'up' : 'down'}`, 'data-move');
  };
  const dropStep = (n: number) => {
    withUndo({ ...d, recipe: removeStep(r, n) }, t('ed.gone', { name: `${n + 1}. ${i.stepName(r.steps[n]!.type)}` }));
    setOpen(null);
    setAdding(null);
    focus('undo');
  };
  const picker = (at: number) => (
    <div class="presets ed-pick" role="group" aria-label={t('ed.whichStep')}>
      <span class="fl">{t('ed.whichStep')}</span>
      {STEP_TYPES.map((type, k) => <button type="button" class="chip" data-path={k ? undefined : 'pick'} onClick={() => add(at, type)}>{i.stepName(type)}</button>)}
    </div>
  );

  const servings = typeof r.servings === 'number' ? r.servings : 4;
  const portions = (n: number) => change({ ...r, servings: Math.max(LIMITS.servingsMin, Math.min(LIMITS.servingsMax, n)) });
  const errors = check.errors;
  const onlyMissing = !real('');
  const label = (key: 'ed.parts' | 'ed.steps', n: number) => (n ? `${t(key)} (${t('ed.errors', { n })})` : t(key));

  return (
    <div ref={root} class="grid2 paged ed">
      <div class="ed-top">
        <button type="button" class="ghost small" onClick={leave}>‹ {t('nav.recipes')}</button>
        <h2 tabIndex={-1}>{t(d.id ? 'ed.title' : d.kind === 'copy' ? 'ed.titleCopy' : 'ed.titleNew')}</h2>
        {asking ? (
          <>
            <span class="ed-ask">{t('ed.discardAsk')}</span>
            <button type="button" class="ghost small" data-path="discard" onClick={() => { store.setDraft(null); onClose(); }}>{t('ed.discard')}</button>
            <button type="button" class="ghost small" onClick={() => setAsking(false)}>{t('ed.keep')}</button>
          </>
        ) : isDirty(d) && <button type="button" class="ghost small" onClick={() => { setAsking(true); focus('discard'); }}>{t('ed.discard')}</button>}
      </div>
      {d.kind === 'copy' && <div class="hint blue wide-card">{t('ed.copyHint')}</div>}
      {d.kind === 'noValues' && <div class="hint wide-card">{t('ed.noValues')}</div>}
      {!!r.sizes && <div class="hint blue wide-card">{t('ed.sizes', { list: sizesOf(r as unknown as Recipe).join(', ') })}</div>}
      {store.session && s.currentId === d.id && <div class="hint blue wide-card">{t('ed.cooking')}</div>}
      {!!tips?.length && <div class="hint wide-card">{tips.map((x) => <div>{i.importNote(x)}</div>)}</div>}
      <span class="sr" role="status">{said}</span>
      <Seg narrow label={t('ed.title')} value={page} onChange={setPage} options={[
        { id: 'parts', label: label('ed.parts', real('') - real('steps')) },
        { id: 'steps', label: label('ed.steps', real('steps')) },
      ]} />

      <section class={`card pg${page === 'parts' ? ' sel' : ''}`}>
        <label class="fl" for="ed-title">{t('ed.name')}</label>
        <input id="ed-title" class="field" maxLength={120} value={r.title} {...attrs('title')} onInput={(e) => change({ ...r, title: input(e) })} />
        {notes('title')}
        <div class="row ed-gap">
          <span class="fl">{t('over.servings')}</span>
          <span class="stepper" role="group" aria-label={t('over.servings')}>
            <button type="button" class="sq" aria-label="−" disabled={servings <= LIMITS.servingsMin} data-path="servings" onClick={() => portions(servings - 1)}>−</button>
            <b aria-live="polite">{typeof r.servings === 'number' ? i.num(r.servings, 1) : '–'}</b>
            <button type="button" class="sq" aria-label="+" disabled={servings >= LIMITS.servingsMax} onClick={() => portions(servings + 1)}>+</button>
          </span>
        </div>
        {notes('servings')}
        {servings !== d.servings && r.ingredients.length > 0 && rescale(r, d.servings) !== r && (
          <div class="hint blue row ed-gap">
            <span class="grow">{t('ed.amountsFor', { n: d.servings })}</span>
            <button type="button" class="ghost small" onClick={() => { withUndo({ ...d, recipe: rescale(r, d.servings), servings }, t('ed.rescaled', { n: servings })); focus('undo'); }}>{t('ed.rescale', { n: servings })}</button>
          </div>
        )}

        <h3>{t('ed.parts')}</h3>
        {notes('ingredients')}
        <div class="ed-list">
          {r.ingredients.map((g, n) => {
            const p = `ingredients[${n}]`;
            const own = issues(p);
            const name = g.name.trim() || t('ed.ingredient');
            return (
              <div key={n} class="ed-ing">
                <input class="field ed-name" value={g.name} placeholder={t('ed.ingredient')} aria-label={t('ed.ingredient')} {...attrs(`${p}.name`)} onInput={(e) => ingredient(n, { name: input(e) })} />
                {g.unit === 'taste' && !issues(`${p}.amount`).length
                  ? <span class="ed-amount" />
                  : <NumField class="ed-amount" value={g.amount} placeholder={t('ed.amount')} aria-label={`${t('ed.amount')}: ${name}`} {...attrs(`${p}.amount`)} onChange={(amount) => ingredient(n, { amount })} />}
                <select class="field ed-unit" value={g.unit} aria-label={`${t('ed.unit')}: ${name}`} {...attrs(`${p}.unit`)} onChange={(e) => ingredient(n, { unit: input(e) })}>
                  {!isUnit(g.unit) && <option value={g.unit}>{g.unit || '–'}</option>}
                  {UNITS.map((u) => <option value={u}>{i.unit(u)}</option>)}
                </select>
                <button type="button" class="ghost ed-more" aria-expanded={more === n} aria-label={`${t('ed.more')}: ${name}`} title={t('ed.more')} onClick={() => setMore(more === n ? null : n)}>⋯</button>
                {(g.note || g.base) && more !== n && <span class="sub ed-full">{[g.base && t('ed.base'), g.note].filter(Boolean).join(' · ')}</span>}
                {['name', 'amount', 'unit'].map((f) => <div class="ed-full">{notes(`${p}.${f}`)}</div>)}
                {own.length > 0 && (
                  <div class="ed-full row">
                    <div class="grow">{notes(p)}</div>
                    {own.some((x) => x.code === 'ingredient.unused') && <button type="button" class="ghost small" onClick={() => weigh(g.id)}>＋ {i.stepName('weigh')}</button>}
                  </div>
                )}
                {more === n && (
                  <div class="ed-full ed-extra">
                    <label class="fl" for={`ed-note-${n}`}>{t('ed.note')}</label>
                    <input id={`ed-note-${n}`} class="field" value={g.note ?? ''} placeholder={t('ed.notePh')} onInput={(e) => ingredient(n, { note: input(e) || undefined })} />
                    <label class="ed-switch"><span><b>{t('ed.base')}</b><span class="sub">{t('ed.baseSub')}</span></span>
                      <input type="checkbox" class="switch" checked={!!g.base} onChange={(e) => ingredient(n, { base: (e.target as HTMLInputElement).checked || undefined })} /></label>
                    <div class="row"><button type="button" class="ghost small" onClick={() => dropIngredient(n)}>{t('ed.dropIngredient')}</button></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" class="ghost small ed-gap" data-path="ingredients" onClick={() => { change(addIngredient(r)); setMore(null); focus(`ingredients[${r.ingredients.length}].name`); }}>＋ {t('ed.addIngredient')}</button>

        <label class="fl ed-gap" for="ed-notes">{t('ed.notes')}</label>
        <textarea id="ed-notes" class="field" rows={3} value={r.notes ?? ''} placeholder={t('ed.notesPh')} onInput={(e) => change({ ...r, notes: input(e) })} />
      </section>

      <section class={`card pg${page === 'steps' ? ' sel' : ''}`}>
        <h3 class="wide-only">{t('ed.steps')}</h3>
        {notes('steps')}
        <ol class="list ed-steps">
          {r.steps.map((st, n) => {
            const shown = open === n;
            const fields = stepFields(st);
            const own = stray(n, shown ? [...fields, 'type'] : []);
            const which = `${n + 1}. ${i.stepName(st.type)}`;
            return (
              <li key={n} class={`ed-step${shown ? ' on' : ''}`}>
                <div class="ed-head">
                  <button type="button" class="ed-toggle" aria-expanded={shown} data-path={`steps[${n}]`} aria-describedby={own.length ? `ed-own-${n}` : undefined} onClick={() => { setOpen(shown ? null : n); setAdding(null); }}>
                    <span class="n">{n + 1}</span>
                    <span class="t"><b>{i.stepName(st.type) || t('ed.stepType')}</b>{!shown && <span class="sub">{line(st)}</span>}</span>
                  </button>
                  <button type="button" class="ghost ed-mv" data-move={`${n}-up`} aria-label={`${t('ed.up')}: ${which}`} title={t('ed.up')} disabled={n === 0} onClick={() => move(n, n - 1)}>↑</button>
                  <button type="button" class="ghost ed-mv" data-move={`${n}-down`} aria-label={`${t('ed.down')}: ${which}`} title={t('ed.down')} disabled={n === r.steps.length - 1} onClick={() => move(n, n + 1)}>↓</button>
                </div>
                {own.length > 0 && <div id={`ed-own-${n}`}>{notes(`own-${n}`, own)}</div>}
                {shown && (
                  <div class="ed-form">
                    <div class="ed-f">
                      <label class="fl" for="ed-type">{t('ed.stepType')}</label>
                      <select id="ed-type" class="field" value={st.type} {...attrs(`steps[${n}].type`)} onChange={(e) => change(changeStepType(r, n, input(e) as StepType))}>
                        {!(STEP_TYPES as readonly string[]).includes(st.type) && <option value={st.type}>{st.type || '–'}</option>}
                        {STEP_TYPES.map((type) => <option value={type}>{i.stepName(type)}</option>)}
                      </select>
                      {notes(`steps[${n}].type`)}
                    </div>
                    {fields.map((f) => field(st, n, f))}
                    <div class="row ed-full">
                      <button type="button" class="ghost small" aria-expanded={adding === n + 1} onClick={() => { setAdding(adding === n + 1 ? null : n + 1); focus('pick'); }}>＋ {t('ed.stepAfter')}</button>
                      <button type="button" class="ghost small" onClick={() => dropStep(n)}>{t('ed.dropStep')}</button>
                    </div>
                  </div>
                )}
                {adding === n + 1 && adding < r.steps.length && picker(n + 1)}
              </li>
            );
          })}
        </ol>
        {adding === r.steps.length ? picker(r.steps.length)
          : <button type="button" class="ghost small ed-gap" data-path="steps" onClick={() => { setAdding(r.steps.length); focus('pick'); }}>＋ {t('ed.addStep')}</button>}
      </section>

      <div class="dock ed-dock">
        {undo && <div class="hint blue ed-state row" role="status"><span class="grow">{undo.text}</span><button type="button" class="ghost small" data-path="undo" onClick={() => { store.setDraft(undo.draft); setUndo(null); }}>{t('ed.undo')}</button></div>}
        {errors > 0 && (
          <div class={`ed-state row ${onlyMissing ? 'sub' : 'err'}`}>
            <span class="grow" role="status">{t(onlyMissing ? 'ed.missing' : 'ed.bad', { n: errors })}</span>
            <button type="button" class="ghost small" onClick={() => { setTried(true); firstError(); }}>{t('ed.show')}</button>
          </div>
        )}
        <button type="button" class="go" onClick={save}>{t('ed.save')}</button>
      </div>
    </div>
  );

  /** Ein Schritt in einer Zeile. Werte können noch fehlen oder unlesbar sein. */
  function line(st: EditStep): string {
    const num = (v: unknown, unit = '') => (typeof v === 'number' ? `${i.num(v, 1)}${unit}` : '');
    if (st.type === 'weigh' || st.type === 'season') {
      const g = r.ingredients.find((x) => x.id === st.ingredient);
      const amount = st.type === 'season' ? num(st.percent, ' %')
        : g && isUnit(g.unit) && typeof (st.amount ?? g.amount) === 'number' ? i.amount((st.amount ?? g.amount) as number, g.unit as Unit) : '';
      const where = (WHERE as readonly unknown[]).includes(st.where) ? t(`cook.where.${st.where as (typeof WHERE)[number]}`) : '';
      return [nameOf(st.ingredient) || '–', amount, where].filter(Boolean).join(' · ');
    }
    if (st.type === 'manual') return String(st.text ?? '');
    return [
      typeof st.target_g === 'number' && t('cook.reduceTo', { target: i.num(st.target_g) }), typeof st.time_s === 'number' && i.time(st.time_s), num(st.temp_c, ' °C'),
      typeof st.speed === 'number' && `${t('man.speedShort')} ${st.speed}${typeof st.ramp_to === 'number' ? `→${st.ramp_to}` : ''}`, st.reverse === true && t('man.reverse'), st.text,
    ].filter(Boolean).join(' · ');
  }

  function field(st: EditStep, n: number, f: StepField) {
    const p = `steps[${n}].${f}`;
    const id = `ed-f-${f}`;
    const set = (v: unknown) => step(n, { [f]: v === '' ? undefined : v });
    const range = fieldRange(st, f);
    const limits = range ? ` (${i.num(range.min, 1)}–${i.num(range.max, 1)})` : '';
    const box = (text: string, body: ComponentChildren, wide = false) => (
      <div class={`ed-f${wide ? ' ed-full' : ''}`}><label class="fl" for={id}>{text}</label>{body}{notes(p)}</div>
    );
    const g = r.ingredients.find((x) => x.id === st.ingredient);
    switch (f) {
      case 'ingredient':
        return box(t('ed.ingredient'), (
          <select id={id} class="field" value={String(st.ingredient ?? '')} {...attrs(p)} onChange={(e) => step(n, { ingredient: input(e) })}>
            {!g && <option value={String(st.ingredient ?? '')}>{st.ingredient ? `✕ ${String(st.ingredient)}` : t('ed.pick')}</option>}
            {r.ingredients.map((x) => <option value={x.id}>{x.name.trim() || t('ed.ingredient')}</option>)}
          </select>
        ));
      case 'amount':
        return box(g && isUnit(g.unit) ? `${t('ed.part')} (${i.unit(g.unit as Unit)})` : t('ed.part'), <NumField id={id} value={st.amount} placeholder={t('ed.all')} {...attrs(p)} onChange={set} />);
      case 'where':
        return box(t('ed.where'), (
          <select id={id} class="field" value={String(st.where ?? '')} {...attrs(p)} onChange={(e) => set(input(e))}>
            <option value="">{t('ed.whereBowl')}</option>
            {WHERE.map((w) => <option value={w}>{t(`cook.where.${w}`)}</option>)}
          </select>
        ));
      case 'percent': return box(`${t('ed.percent')}${limits}`, <NumField id={id} value={st.percent} {...attrs(p)} onChange={set} />);
      case 'target_g': return box(`${t('ed.target')}${limits}`, <NumField id={id} value={st.target_g} {...attrs(p)} onChange={set} />);
      case 'temp_c': return box(`${t('ed.temp')}${limits}`, <NumField id={id} value={st.temp_c} placeholder={t('man.off')} {...attrs(p)} onChange={set} />);
      case 'speed': return box(`${t('man.speedShort')}${limits}`, <NumField id={id} value={st.speed} {...attrs(p)} onChange={set} />);
      case 'ramp_to': return box(`${t('ed.ramp')}${limits}`, <NumField id={id} value={st.ramp_to} placeholder={t('ed.no')} {...attrs(p)} onChange={set} />);
      case 'time_s': {
        const text = `${t('man.time')} (${t('ed.atMost', { time: atMost(maxTime(st)) })})`;
        return <div class="ed-f" role="group" aria-label={text}><span class="fl">{text}</span><TimeField label={t('man.time')} value={st.time_s} {...attrs(p)} onChange={set} />{notes(p)}</div>;
      }
      case 'cup':
        return box(t('ed.cup'), (
          <select id={id} class="field" value={String(st.cup ?? '')} {...attrs(p)} onChange={(e) => set(input(e))}>
            <option value="">{t('ed.cupAny')}</option><option value="on">{t('ed.cupOn')}</option><option value="off">{t('ed.cupOff')}</option>
          </select>
        ));
      case 'reverse':
      case 'empties':
        return (
          <div class="ed-f ed-full">
            <label class="ed-switch"><span><b>{t(f === 'reverse' ? 'man.reverse' : 'ed.empties')}</b><span class="sub">{t(f === 'reverse' ? 'ed.reverseSub' : 'ed.emptiesSub')}</span></span>
              <input type="checkbox" class="switch" checked={st[f] === true} {...attrs(p)} onChange={(e) => set((e.target as HTMLInputElement).checked || undefined)} /></label>
            {notes(p)}
          </div>
        );
      case 'text':
        return box(t(st.type === 'manual' ? 'ed.what' : 'ed.tip'), <textarea id={id} class="field" rows={2} value={String(st.text ?? '')} {...attrs(p)} onInput={(e) => (st.type === 'manual' ? step(n, { text: input(e) }) : set(input(e)))} />, true);
    }
  }
}
