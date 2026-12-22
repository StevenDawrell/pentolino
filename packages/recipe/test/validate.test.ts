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
