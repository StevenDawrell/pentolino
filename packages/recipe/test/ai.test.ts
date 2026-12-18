import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildAiBrief, buildFixBrief, extractRecipeJson, validateRecipe } from '../src/index';

const json = readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8');

describe('KI-Auftrag', () => {
  const brief = buildAiBrief({
    lang: 'fr-CH', languageName: 'Swiss French', header: { title: 'Pentolino – commande de recette', howto: 'Partage ce fichier avec ton app IA.' },
    pantry: ['courge', 'gingembre'], servings: 4, profile: { saltAdj: -0.1, dislikes: ['coriandre'] },
  });
  it('enthält Sprache, Wünsche, Gerätegrenzen und das Gerüst', () => {
    expect(brief).toContain('Swiss French');
    expect(brief).toContain('courge, gingembre');
    expect(brief).toContain('Never use: coriandre');
    expect(brief).toContain('max. 1500 g/ml');
    expect(brief).toContain('"lang": "fr-CH"');
  });
  it('das Gerüst im Auftrag ist selbst gültiges JSON', () => {
    const r = extractRecipeJson(brief);
    expect(r.ok).toBe(true);
  });
  it('baut einen Korrektur-Auftrag mit den Fehlern', () => {
    const v = validateRecipe(readFileSync(new URL('../../../examples/fehlerhaft.json', import.meta.url), 'utf8'));
    const fix = buildFixBrief('{}', v.errors, (i) => i.code, { title: 'Korrektur', howto: 'Zurück an die KI.' });
    expect(fix).toContain('`steps[1].temp_c`: step.temp.range');
  });
});

describe('Antwort der KI einlesen', () => {
  it('holt JSON aus einem Codeblock mit Text drumherum', () => {
    const r = extractRecipeJson(`Gerne! Hier dein Rezept:\n\n\`\`\`json\n${json}\n\`\`\`\nGuten Appetit!`);
    expect(r.ok && validateRecipe(r.json).ok).toBe(true);
  });
  it('holt JSON auch ohne Codeblock', () => {
    const r = extractRecipeJson(`Rezept: ${json} – viel Spaß`);
    expect(r.ok && r.repaired).toEqual([]);
  });
  it('repariert typografische Anführungszeichen und Kommas am Ende', () => {
    const broken = json.replace(/"title": "Kürbis-Ingwer-Suppe"/, '\u201Ctitle\u201D: \u201EKürbis-Ingwer-Suppe\u201D').replace(/"Salz", "amount": 10, "unit": "g" }/, '"Salz", "amount": 10, "unit": "g", }');
    const r = extractRecipeJson(broken);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.repaired).toEqual(expect.arrayContaining(['quotes', 'trailing-commas']));
      expect(validateRecipe(r.json).ok).toBe(true);
    }
  });
  it('sagt ehrlich, wenn nichts drin ist', () => {
    expect(extractRecipeJson('Tut mir leid, das kann ich nicht.').ok).toBe(false);
  });
});
