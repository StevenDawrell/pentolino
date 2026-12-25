import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateRecipe, type IssueCode } from '../src/index';
import schema from '../schema/mc-compact-recipe-1.schema.json';

const read = (f: string) => readFileSync(new URL(`../../../examples/${f}`, import.meta.url), 'utf8');
const suppe = () => readFileSync(new URL('./fixtures/suppe.json', import.meta.url), 'utf8');
const good = () => JSON.parse(suppe());
const codes = (r: ReturnType<typeof validateRecipe>) => r.errors.map((e) => e.code);

describe('validateRecipe', () => {
  it('nimmt das Beispielrezept ohne Fehler und ohne Warnung an', () => {
    const r = validateRecipe(suppe());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.recipe?.title).toBe('Kürbis-Ingwer-Suppe');
  });

  it('findet jeden Fehler im fehlerhaften Beispiel', () => {
    const r = validateRecipe(read('fehlerhaft.json'));
    expect(r.ok).toBe(false);
    expect(r.recipe).toBeNull();
    const expected: IssueCode[] = [
      'title.missing', 'ingredient.id.duplicate', 'ingredient.unit.unknown', 'step.ingredient.unknown',
      'step.time.range', 'step.temp.range', 'step.speed.range', 'step.speed.hot', 'step.turbo.hot',
      'step.turbo.time', 'step.temp.forbidden', 'step.target.range', 'step.reduce.temp', 'step.type.unknown',
    ];
    for (const c of expected) expect(codes(r)).toContain(c);
  });

  it('meldet kaputtes JSON verständlich statt abzustürzen', () => {
    const r = validateRecipe('{"schema": "mc-compact-recipe/1",');
    expect(codes(r)).toEqual(['json.syntax']);
  });

  it('erkennt eine zu volle Schüssel', () => {
    const g = good();
    g.ingredients[4].amount = 1200;
    expect(codes(validateRecipe(g))).toContain('fill.exceeded');
  });

  it('warnt, wenn es knapp wird', () => {
    const g = good();
    g.ingredients[4].amount = 650;
    expect(validateRecipe(g).warnings.map((w) => w.code)).toContain('fill.high');
  });

  it('sperrt hohe Stufen bei heißem Inhalt, auch über ramp_to', () => {
    const g = good();
    g.steps.push({ type: 'blend', time_s: 30, temp_c: 90, speed: 4, ramp_to: 8 });
    expect(codes(validateRecipe(g))).toContain('step.speed.hot');
  });

  it('warnt, wenn das Gerät eine Einstellung begrenzt', () => {
    const g = good();
    g.steps.push({ type: 'cook', time_s: 30, temp_c: 90, speed: 4 }, { type: 'mix', time_s: 601, speed: 7 });
    const found = validateRecipe(g).warnings.map((w) => w.code);
    expect(found).toContain('step.speed.capped');
    expect(found).toContain('step.time.fast');
  });

  it('warnt bei schnellem Pürieren nach einem heißen Schritt', () => {
    const g = good();
    g.steps[9].ramp_to = 9;
    expect(validateRecipe(g).warnings.map((w) => w.code)).toContain('step.speed.afterhot');
  });

  it('sperrt Turbo, sobald der Inhalt einmal heiß war', () => {
    const g = good();
    g.steps.splice(9, 0, { type: 'turbo', time_s: 3 });
    expect(codes(validateRecipe(g))).toContain('step.turbo.hot');
  });

  it('warnt vor Zutaten, die nie in den Topf kommen', () => {
    const g = good();
    g.ingredients.push({ id: 'chili', name: 'Chili', amount: 1, unit: 'pc' });
    expect(validateRecipe(g).warnings).toContainEqual(expect.objectContaining({ code: 'ingredient.unused', params: { id: 'chili', name: 'Chili' } }));
  });

  it('erlaubt nur eine Hauptzutat', () => {
    const g = good();
    g.ingredients[0].base = true;
    expect(codes(validateRecipe(g))).toContain('ingredient.base.multiple');
  });

  it('liefert Pfade, die auf die Stelle im JSON zeigen', () => {
    const g = good();
    g.steps[4].temp_c = 150;
    expect(validateRecipe(g).errors[0]).toMatchObject({ code: 'step.temp.range', path: 'steps[4].temp_c' });
  });
});

describe('JSON-Schema und Prüfung sind sich einig', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const check = ajv.compile(schema);
  it('Schema nimmt das Beispiel an', () => {
    expect(check(good()), JSON.stringify(check.errors)).toBe(true);
  });
  it('Schema lehnt das fehlerhafte Beispiel ab', () => {
    expect(check(JSON.parse(read('fehlerhaft.json')))).toBe(false);
  });
});

describe('Grenzen aus der Anleitung', () => {
  const recipe = (ings: [string, number][], steps: object[]) => ({
    schema: 'mc-compact-recipe/1', title: 'Test', servings: 2,
    ingredients: ings.map(([name, amount], i) => ({ id: `z${i}`, name, amount, unit: 'g' })),
    steps: [...ings.map((_, i) => ({ type: 'weigh', ingredient: `z${i}` })), ...steps],
  });
  const warned = (ings: [string, number][], ...steps: object[]) => {
    const r = validateRecipe(recipe(ings, steps));
    expect(r.errors).toEqual([]); // nur Warnungen: Eine Sicherung verwirft Rezepte mit Fehlern
    return r.warnings.map((w) => w.code);
  };
  const knead = (time_s = 90) => ({ type: 'knead', time_s });

  it('Kneten: Zeit, Pause und Mehlmenge', () => {
    expect(warned([['Mehl', 300], ['Wasser', 180]], knead())).toEqual([]);
    expect(warned([['Mehl', 300]], knead(1200))).toEqual(['step.knead.time']);
    expect(warned([['Mehl', 300]], knead(), knead())).toEqual(['step.knead.pause']);
    expect(warned([['Mehl', 300]], knead(), { type: 'mix', time_s: 1800, speed: 1 }, knead())).toEqual([]);
    expect(warned([['Weizenmehl Type 405', 250], ['Dinkelmehl', 200]], knead())).toEqual(['step.knead.flour']);
    expect(warned([['mehligkochende Kartoffeln', 600], ['Paniermehl', 100]], knead())).toEqual([]);
  });

  it('Stufe 10 und Turbo: höchstens 1 Liter, nach dem Umfüllen wieder frei', () => {
    const fast = { type: 'mix', time_s: 20, speed: 10 };
    expect(warned([['Wasser', 1000]], fast)).toEqual([]);
    expect(warned([['Wasser', 1300]], fast)).toEqual(['step.speed.full']);
    expect(warned([['Wasser', 1300]], { type: 'turbo', time_s: 2 })).toEqual(['step.speed.full']);
    expect(warned([['Wasser', 1300]], { ...fast, speed: 5, ramp_to: 9 })).toEqual([]);
    expect(warned([['Wasser', 1300]], { type: 'manual', text: 'Umfüllen.', empties: true }, fast)).toEqual([]);
  });

  it('Anbraten und Dampfgaren', () => {
    const saute = { type: 'saute', time_s: 420, temp_c: 130, speed: 1 };
    expect(warned([['Zwiebeln', 500], ['Öl', 20]], saute)).toEqual([]);
    expect(warned([['Fleisch', 900]], saute)).toEqual(['step.saute.limit']);
    expect(warned([['Zwiebeln', 200]], { ...saute, time_s: 1200 })).toEqual(['step.saute.limit']);
    expect(warned([['Wasser', 500]], { type: 'steam', time_s: 900 })).toEqual([]);
    expect(warned([['Wasser', 200]], { type: 'steam', time_s: 900 })).toEqual(['step.steam.water']);
    // Was im Kocheinsatz liegt, ist kein Wasser.
    const r = recipe([['Wasser', 300], ['Brokkoli', 300]], [{ type: 'steam', time_s: 900 }]);
    (r.steps[1] as { where?: string }).where = 'basket';
    expect(validateRecipe(r).warnings.map((w) => w.code)).toEqual(['step.steam.water']);
  });
});
