import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALLERGENS, buildAiBrief, buildFixBrief, extractRecipeJson, importRecipes, needsSteamer, validateRecipe, type BriefOptions, type Recipe } from '../src/index';

const json = readFileSync(new URL('./fixtures/suppe.json', import.meta.url), 'utf8');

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

describe('Umschreiben, Foto, Allergien', () => {
  const recipe = { ...JSON.parse(json) as Recipe, source: 'https://example.org/geheim', notes: 'Passt gut zu Brot.' };
  const brief = (o: Partial<BriefOptions>) => buildAiBrief({ lang: 'de-DE', languageName: 'German', header: { title: 'Auftrag', howto: 'Teilen.' }, ...o });

  it('schickt das Rezept und die Änderung mit, ohne Quelle und unbekannte Felder', () => {
    const odd = { ...recipe, secret: 'intern', steps: recipe.steps.map((s) => ({ ...s, hidden: 'versteckt' })) } as unknown as Recipe;
    const b = brief({ rewrite: odd, wish: 'ohne Milch', servings: 6 });
    expect(b).toContain('Change: ohne Milch');
    expect(b).toContain('Servings: 6 instead of 4');
    for (const g of recipe.ingredients) expect(b).toContain(`${g.id}: ${g.name}, ${g.amount} ${g.unit}`);
    expect(b).toContain(`${recipe.steps.length}. manual, text: Mit einem Spritzer Limette`);
    expect(b).toContain('Notes: Passt gut zu Brot.');
    expect(b).not.toMatch(/geheim|intern|versteckt|Surprise me/);
  });

  it('hält das alte Rezept nie für die Antwort, auch wenn der ganze Chat eingefügt wird', () => {
    const asked = brief({ rewrite: recipe, wish: 'vegan' });
    const title = (chat: string) => importRecipes(chat).map((x) => x.result.recipe?.title);
    expect(title(`${asked}\n\nTut mir leid, das geht nicht.`)).not.toContain(recipe.title);
    expect(title(`${asked}\n\n\`\`\`json\n${JSON.stringify({ ...recipe, title: 'Vegane Suppe' })}\n\`\`\``)).toEqual(['Vegane Suppe']);
  });

  it('nennt gleiche Portionen nicht als Änderung', () => {
    expect(brief({ rewrite: recipe, servings: 4 })).not.toContain('instead of 4');
  });

  it('sagt beim Foto, was zu tun ist, wenn keins ankommt', () => {
    const b = brief({ photo: true });
    expect(b).toContain('attaches one photo');
    expect(b).toContain('do not invent a recipe');
    expect(b).not.toContain('Surprise me');
  });

  it('nennt Allergien als harte Grenze vor allen Wünschen, Eigenes wörtlich', () => {
    for (const o of [{}, { rewrite: recipe }, { photo: true }]) {
      const b = brief({ ...o, wish: 'cremig', pantry: ['Sahne'], allergies: ['milk', 'Kiwi'], profile: { diet: ['vegetarian', 'wenig Fett'] } });
      expect(b).toContain('## ALLERGIES: hard limit');
      expect(b).toContain(`- ${ALLERGENS.milk}`);
      expect(b).toContain('- Kiwi');
      expect(b.indexOf('ALLERGIES')).toBeLessThan(b.indexOf('cremig'));
      expect(b).toMatch(/Diet, always keep to it: vegetarian \(.*\); wenig Fett/);
    }
  });

  it('erwähnt Allergien und Ernährung gar nicht, wenn nichts eingetragen ist', () => {
    expect(brief({ allergies: [], profile: { diet: [] } })).not.toMatch(/allerg|diet/i);
  });
});

describe('Dampfgaraufsatz', () => {
  const brief = (steamer?: boolean) => buildAiBrief({ lang: 'de-DE', languageName: 'German', header: { title: 'Auftrag', howto: 'Teilen.' }, steamer });
  const fix = (steamer?: boolean) => buildFixBrief('{}', [], (i) => i.code, { title: 'Korrektur', howto: 'Zurück.' }, steamer);

  it('kommt nur in den Auftrag, wenn man ihn hat', () => {
    for (const b of [brief(), brief(false), fix()]) {
      expect(b).toContain('No steaming basket tower');
      expect(b).not.toContain('Steaming attachment:');
    }
    for (const b of [brief(true), fix(true)]) {
      expect(b).not.toContain('No steaming basket tower');
      expect(b).toContain('Steaming attachment: use it only when it suits the dish');
      expect(b).toContain('"where": "steamer"');
    }
  });

  it('ein Rezept nach diesen Regeln besteht die Prüfung und gilt als Rezept für den Aufsatz', () => {
    const { recipe, errors, warnings } = validateRecipe({
      schema: 'mc-compact-recipe/1', lang: 'de', title: 'Lachs mit Brokkoli', servings: 2,
      ingredients: [{ id: 'water', name: 'Wasser', amount: 1000, unit: 'g' }, { id: 'fish', name: 'Lachs', amount: 400, unit: 'g', base: true }, { id: 'broccoli', name: 'Brokkoli', amount: 500, unit: 'g' }],
      steps: [{ type: 'weigh', ingredient: 'water' }, { type: 'weigh', ingredient: 'broccoli', where: 'steamer' }, { type: 'weigh', ingredient: 'fish', where: 'steamer' }, { type: 'steam', time_s: 1200 }, { type: 'manual', text: 'Aufsatz vorsichtig abnehmen.' }],
    });
    expect([errors, warnings]).toEqual([[], []]);
    expect(needsSteamer(recipe!)).toBe(true);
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
