import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addIngredient, blankRecipe, changeIngredient, changeStep, changeStepType, checkEdit, fieldRange, finishRecipe, importRecipes, insertStep, isMissing,
  maxTime, moveStep, newStep, readNumber, removeIngredient, removeStep, rescale, STEP_TYPES, stepFields, stepsWith, toEditable, validateRecipe, withoutGuesses,
  type EditRecipe,
} from '../src/index';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const soup = () => toEditable(read('../../../examples/kuerbis-ingwer-suppe.json'))!;
const bad = () => toEditable(read('../../../examples/fehlerhaft.json'))!;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('Öffnen und Speichern', () => {
  const dir = new URL('../../../examples/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json') && !x.startsWith('fehlerhaft'))) {
    it(`${f} kommt unverändert zurück`, () => {
      const raw = read(`../../../examples/${f}`);
      expect(finishRecipe(toEditable(copy(raw))!)).toEqual(raw);
    });
  }

  it('behält Felder, die das Formular nicht kennt', () => {
    const raw = { ...copy(soup()), source: 'https://example.org/suppe', later: { a: 1 } };
    raw.ingredients[0]!.extra = 'x';
    const edited = changeIngredient(toEditable(raw)!, 0, { amount: 120 });
    expect(edited).toMatchObject({ source: 'https://example.org/suppe', later: { a: 1 }, lang: 'de', ingredients: [{ extra: 'x', amount: 120 }, {}, {}, {}, {}, {}, {}] });
  });

  it('macht aus einem Rezept mit Fehlern einen Entwurf, die Fehler bleiben sichtbar', () => {
    const before = validateRecipe(read('../../../examples/fehlerhaft.json'));
    const after = checkEdit(bad());
    expect(before.ok).toBe(false);
    expect(after.recipe).toBeNull();
    expect(after.errors).toBeGreaterThan(0);
  });

  it('repariert nur, wofür es kein Feld gibt', () => {
    const r = toEditable({
      title: 5, servings: '3', lang: 'deutsch', source: 7, notes: null,
      ingredients: [{ id: 'a', name: 'Mehl', amount: '1.5', unit: 'kg' }, { id: 'a', name: 'Salz', amount: 'viel', unit: 'g' }, 'Zucker', null, { name: 'Ei', amount: 1, unit: 'pc' }],
      steps: ['Alles bereitstellen', { type: 'weigh', ingredient: 'a', amount: null }, { type: 'cook', time_s: '600', temp_c: 'heiß', speed: 1 }, { type: 'braten' }],
    })!;
    expect(r).toMatchObject({ schema: 'mc-compact-recipe/1', title: '5', servings: 3 });
    expect(r).not.toHaveProperty('lang');
    expect(r).not.toHaveProperty('source');
    expect(r.ingredients.map((g) => g.name)).toEqual(['Mehl', 'Salz', 'Zucker', 'Ei']);
    expect(new Set(r.ingredients.map((g) => g.id)).size).toBe(4);
    expect(r.ingredients[0]!.amount).toBe(1.5);
    expect(r.steps).toEqual([{ type: 'manual', text: 'Alles bereitstellen' }, { type: 'weigh', ingredient: 'a' }, { type: 'cook', time_s: 600, temp_c: 'heiß', speed: 1 }, { type: 'braten' }]);
    const { at } = checkEdit(r);
    for (const p of ['ingredients[0].unit', 'ingredients[1].amount', 'steps[2].temp_c', 'steps[3].type']) expect(at.has(p), p).toBe(true);
  });

  it('lehnt ab, was kein Rezept ist', () => {
    for (const x of [null, 'Text', 5, [], {}, { a: 1 }]) expect(toEditable(x)).toBeNull();
  });

  it('nimmt angenommene Werte heraus, damit niemand mit geratenen kocht', () => {
    const r = withoutGuesses(soup());
    const { recipe, at } = checkEdit(r);
    expect(recipe).toBeNull();
    for (const [i, s] of soup().steps.entries()) expect(at.has(`steps[${i}].time_s`), `${i}`).toBe('time_s' in s);
  });

  it('kürzt Leerzeichen erst am Ende und lässt leere Felder weg', () => {
    const r: EditRecipe = { ...soup(), title: ' Suppe ', notes: '  ' };
    r.steps = r.steps.map((s, i) => (i === 0 ? { ...s, text: ' ' } : s));
    expect(finishRecipe(r).title).toBe('Suppe');
    expect(finishRecipe(r)).not.toHaveProperty('notes');
    expect(finishRecipe(r).steps[0]).not.toHaveProperty('text');
  });
});

describe('Zahlen eingeben', () => {
  it('liest Komma, Punkt und Tausender', () => {
    const de = [['1,5', 1.5], ['1.5', 1.5], ['0.125', 0.125], ['1.000', 1000], ['1.250,5', 1250.5], ['1,', 1], [' 20 ', 20], ['', undefined], ['1\'200', 1200]] as const;
    for (const [s, n] of de) expect(readNumber(s), s).toBe(n);
    for (const [s, n] of [['1.5', 1.5], ['1,000', 1000], ['1,5', 1.5]] as const) expect(readNumber(s, false), s).toBe(n);
  });
  it('macht aus Unlesbarem keine Zahl', () => {
    for (const s of ['abc', '-5', '1-2', '1e3', '5 g']) expect(typeof readNumber(s), s).toBe('string');
  });
});

describe('Zutaten', () => {
  it('Umbenennen lässt die Schritte an der Zutat', () => {
    const r = changeIngredient(soup(), 0, { name: 'Rote Zwiebel', id: 'anders' });
    expect(r.ingredients[0]).toMatchObject({ id: 'zwiebel', name: 'Rote Zwiebel' });
    expect(checkEdit(r)).toMatchObject({ errors: 0, warnings: 0 });
  });

  it('Löschen nimmt die Schritte mit, nichts zeigt ins Leere', () => {
    const r = soup();
    expect(stepsWith(r, 'salz')).toEqual([11]);
    for (const i of r.ingredients.keys()) {
      const { recipe, steps } = removeIngredient(r, i);
      expect(steps).toBe(1);
      expect([...checkEdit(recipe).at.values()].flat().map((x) => x.code)).not.toContain('step.ingredient.unknown');
    }
    expect(r).toEqual(soup()); // das Original bleibt
  });

  it('neue Zutaten bekommen eine freie Kennung', () => {
    let r = blankRecipe('de');
    for (let i = 0; i < 3; i++) r = addIngredient(r);
    r = addIngredient(removeIngredient(r, 0).recipe);
    expect(new Set(r.ingredients.map((g) => g.id)).size).toBe(3);
  });

  it('„nach Geschmack“ hat keine Menge, danach fehlt sie wieder', () => {
    const taste = changeIngredient(soup(), 6, { unit: 'taste' });
    expect(taste.ingredients[6]).toMatchObject({ unit: 'taste', amount: 1 });
    expect(changeIngredient(taste, 6, { unit: 'g' }).ingredients[6]).not.toHaveProperty('amount');
    expect(changeIngredient(soup(), 4, { unit: 'g' }).ingredients[4]).toMatchObject({ unit: 'g', amount: 500 });
  });

  it('es gibt höchstens eine Hauptzutat', () => {
    const r = changeIngredient(soup(), 0, { base: true });
    expect(r.ingredients.filter((g) => g.base).map((g) => g.id)).toEqual(['zwiebel']);
    expect(changeIngredient(r, 0, { base: undefined }).ingredients.some((g) => 'base' in g)).toBe(false);
  });

  it('rechnet auf andere Portionen um, auch Teilmengen, Texte und Zielgewicht', () => {
    const r = { ...soup(), servings: 2 };
    r.steps = r.steps.map((s, i) => (i === 0 ? { ...s, amount: 50, text: '50 g davon' } : s));
    const half = rescale(r, 4);
    expect(half.ingredients[3]!.amount).toBe(250);
    expect(half.steps[0]).toMatchObject({ amount: 25, text: '25 g davon' });
    expect(half.steps[8]).toMatchObject({ target_g: 525 });
    expect(rescale(soup(), 4)).toEqual(soup());
  });
});

describe('Schritte', () => {
  it('verschieben, einfügen, löschen', () => {
    const r = soup();
    const types = (x: EditRecipe) => x.steps.map((s) => s.type);
    const moved = moveStep(r, 2, 0);
    expect(types(moved).slice(0, 3)).toEqual(['chop', 'weigh', 'weigh']);
    expect(moveStep(moved, 0, 2)).toEqual(r);
    expect(moveStep(r, 0, -1)).toBe(r);
    expect(moveStep(r, r.steps.length - 1, r.steps.length)).toBe(r);
    const more = insertStep(r, 3, newStep('manual', r));
    expect(more.steps[3]).toEqual({ type: 'manual', text: '' });
    expect(removeStep(more, 3)).toEqual(r);
  });

  it('jeder neue Schritt liegt in den Grenzen, nur das Zielgewicht muss man eintragen', () => {
    const base = { ...soup(), steps: [{ type: 'weigh', ingredient: 'bruehe' }] };
    for (const type of STEP_TYPES) {
      const r = insertStep(base, 1, newStep(type, base));
      const own = [...checkEdit(type === 'manual' ? changeStep(r, 1, { text: 'x' }) : r).at].filter(([p]) => p.startsWith('steps[1]')).flatMap(([, x]) => x.filter((i) => i.level === 'error').map((i) => i.path));
      expect(own, type).toEqual(type === 'reduce' ? ['steps[1].target_g'] : []);
    }
  });

  it('„Einwiegen“ schlägt die nächste Zutat vor, die noch fehlt', () => {
    let r = { ...soup(), steps: [] as EditRecipe['steps'] };
    for (const g of r.ingredients) {
      const s = newStep('weigh', r);
      expect(s.ingredient).toBe(g.id);
      r = insertStep(r, r.steps.length, s);
    }
    expect(newStep('weigh', r).ingredient).toBe('');
  });

  it('andere Art behält, was auch dort passt', () => {
    const r = soup(); // Schritt 8: Garen
    expect(changeStepType(r, 7, 'steam').steps[7]).toEqual({ type: 'steam', time_s: 1200, cup: 'on', text: r.steps[7]!.text });
    expect(changeStepType(r, 7, 'reduce').steps[7]).toMatchObject({ type: 'reduce', time_s: 1200, temp_c: 100 });
    expect(changeStepType(r, 0, 'season').steps[0]).toEqual({ type: 'season', ingredient: 'zwiebel', percent: 0.8 });
  });

  it('zeigt je Art nur passende Felder, dazu verirrte, damit kein Fehler unsichtbar bleibt', () => {
    expect(stepFields({ type: 'steam', time_s: 60 })).toEqual(['time_s', 'cup', 'text']);
    expect(stepFields({ type: 'steam', time_s: 60, temp_c: 100 })).toEqual(['time_s', 'cup', 'text', 'temp_c']);
    expect(stepFields({ type: 'weigh', ingredient: 'a' })).toEqual(['ingredient', 'amount', 'where', 'text']);
    expect(stepFields({ type: 'unbekannt' })).toEqual(['text']);
  });

  it('nennt die Grenzen, die gerade gelten', () => {
    expect(fieldRange({ type: 'cook', temp_c: 100 }, 'speed')).toEqual({ min: 1, max: 3 });
    expect(fieldRange({ type: 'chop' }, 'speed')).toEqual({ min: 1, max: 10 });
    expect(fieldRange({ type: 'reduce' }, 'temp_c')).toEqual({ min: 90, max: 130 });
    expect(maxTime({ type: 'chop', speed: 8 })).toBe(600);
    expect(maxTime({ type: 'turbo' })).toBe(10);
    expect(maxTime({ type: 'cook', speed: 1 })).toBe(5400);
  });
});

describe('Prüfung am Feld', () => {
  it('Unbenutztes steht bei der Zutat statt über der ganzen Liste', () => {
    const r = removeStep(soup(), 11);
    expect(checkEdit(r).at.get('ingredients[6]')).toMatchObject([{ code: 'ingredient.unused' }]);
    const part = changeStep(soup(), 5, { amount: 200 });
    expect(checkEdit(part).at.get('ingredients[3]')).toMatchObject([{ code: 'ingredient.partial' }]);
  });

  it('unterscheidet „fehlt noch“ von „falsch“', () => {
    const r = addIngredient(blankRecipe('de'));
    const all = [...checkEdit(r).at.values()].flat();
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((i) => i.level === 'error').every((i) => isMissing(r, i))).toBe(true);
    const wrong = changeIngredient(r, 0, { amount: 'abc' });
    expect(checkEdit(wrong).at.get('ingredients[0].amount')!.some((i) => isMissing(wrong, i))).toBe(false);
  });

  it('ist genau dann in Ordnung, wenn die normale Prüfung es ist', () => {
    const items = [...importRecipes(readFileSync(new URL('../../../examples/kartoffel-lauch-suppe.txt', import.meta.url), 'utf8')).map((x) => JSON.parse(x.json) as unknown), read('./fixtures/suppe.json'), read('../../../examples/fehlerhaft.json')];
    for (const raw of items) expect(checkEdit(toEditable(raw)!).recipe !== null).toBe(validateRecipe(raw).ok);
  });
});
