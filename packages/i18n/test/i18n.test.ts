import { describe, expect, it } from 'vitest';
import { IMPORT_NOTE_CODES, ISSUE_CODES, WHERE, STEP_TYPES, UNITS, validateRecipe } from '@pentolino/recipe';
import { CATALOGS, createI18n, LOCALES, resolveLocale } from '../src/index';
import { de } from '../src/messages/de';

describe('Sprachen', () => {
  const keys = Object.keys(de).sort();
  for (const [lang, msgs] of Object.entries(CATALOGS)) {
    it(`${lang}: hat genau dieselben Schlüssel wie Deutsch`, () => {
      expect(Object.keys(msgs).sort()).toEqual(keys);
    });
    it(`${lang}: nutzt dieselben Platzhalter wie Deutsch`, () => {
      for (const k of keys) {
        const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(ph((msgs as Record<string, string>)[k]!), `${lang} ${k}`).toEqual(ph((de as Record<string, string>)[k]!));
      }
    });
  }

  it('hat für jeden Prüf-Fund, jede Einheit und jede Schritt-Art einen Text', () => {
    for (const c of ISSUE_CODES) expect(de).toHaveProperty(`issue.${c}`);
    for (const c of IMPORT_NOTE_CODES) expect(de).toHaveProperty(`import.${c}`);
    for (const w of WHERE) expect(de).toHaveProperty(`cook.where.${w}`);
    for (const u of UNITS) expect(de).toHaveProperty(`unit.${u}`);
    for (const s of STEP_TYPES) expect(de).toHaveProperty(`step.${s}`);
  });

  it('schreibt in der Schweiz ss statt ß', () => {
    const ch = createI18n('de-CH');
    expect(ch.t('cook.simPour')).not.toMatch(/ß/);
    expect(createI18n('de-DE').t('ai.how')).toContain('So geht’s');
    expect(ch.t('issue.ingredient.amount.invalid')).toBe('Menge muss eine Zahl grösser 0 sein.');
  });

  it('formatiert Zahlen je Land', () => {
    expect(createI18n('de-DE').num(1234.5, 1)).toBe('1.234,5');
    expect(createI18n('de-CH').num(1234.5, 1)).toBe("1'234.5"); // Schweiz: Apostroph und Punkt
    expect(createI18n('fr-FR').num(0.9, 1)).toBe('0,9');
    expect(createI18n('en-GB').num(0.9, 1)).toBe('0.9');
    expect(createI18n('de-DE').num(-0.3)).toBe('0'); // leere Waage
    expect(createI18n('de-DE').num(-3)).toBe('-3');
  });

  it('übersetzt Prüf-Funde mit Werten', () => {
    const r = validateRecipe({ schema: 'mc-compact-recipe/1', title: 'x', servings: 1, ingredients: [{ id: 'a', name: 'A', amount: 1, unit: 'g' }], steps: [{ type: 'weigh', ingredient: 'a' }, { type: 'steam', time_s: 60, temp_c: 100 }] });
    const msg = createI18n('it-IT').issue(r.errors[0]!);
    expect(msg).toBe('Cuocere a vapore regola il calore da solo – togli la temperatura.');
  });

  it('findet die passende Sprache zum Gerät', () => {
    expect(resolveLocale(['fr-CH', 'de']).code).toBe('fr-CH');
    expect(resolveLocale(['it']).code).toBe('it-IT');
    expect(resolveLocale(['pl-PL', 'en-US']).code).toBe('en-GB');
    expect(resolveLocale(['pl-PL']).code).toBe('de-DE');
  });

  it('jede Region zeigt auf einen vorhandenen Katalog', () => {
    for (const l of LOCALES) expect(CATALOGS[l.lang]).toBeDefined();
  });
});
