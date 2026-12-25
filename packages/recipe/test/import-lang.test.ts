import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { importRecipes, isMachineStep, scaleSteps, type ImportItem, type Recipe, type Step } from '../src/index';
import schema from '../schema/mc-compact-recipe-1.schema.json';

type Lang = 'en' | 'fr' | 'it' | 'es';
const LANGS: Lang[] = ['en', 'fr', 'it', 'es'];
const fixture = (f: string) => readFileSync(new URL(`fixtures/sprachen/${f}.txt`, import.meta.url), 'utf8');
const matchesSchema = new Ajv2020({ strict: false }).compile(schema);

function one(text: string): { recipe: Recipe; item: ImportItem } {
  const items = importRecipes(text);
  expect(items).toHaveLength(1);
  const item = items[0]!;
  expect(item.result.errors).toEqual([]);
  expect(matchesSchema(item.result.recipe), JSON.stringify(matchesSchema.errors)).toBe(true);
  return { recipe: item.result.recipe!, item };
}

/** Schritte in Kurzform: „+ Zutat Menge @Ort“, „cook 1200s 100° v1 links“, „·“ für Handgriffe, „· leer“ für einen geleerten Topf. */
function short(recipe: Recipe): string[] {
  const line = (s: Step): string => {
    if (s.type === 'weigh') return ['+', recipe.ingredients.find((g) => g.id === s.ingredient)!.name, s.amount, s.where && `@${s.where}`].filter(Boolean).join(' ');
    if (isMachineStep(s)) return [s.type, `${s.time_s}s`, s.temp_c && `${s.temp_c}°`, s.speed && `v${s.speed}${s.ramp_to ? `-${s.ramp_to}` : ''}`, s.reverse && 'links', s.cup && `becher:${s.cup}`].filter(Boolean).join(' ');
    return s.type === 'manual' && s.empties ? '· leer' : '·';
  };
  return recipe.steps.map(line);
}

/** Kleinstes Rezept je Sprache um einen Zubereitungstext herum. */
const FRAME: Record<Lang, (ingredients: string, method: string) => string> = {
  en: (i, m) => `Test dish\nServes 2\nIngredients\n${i}\nMethod\n${m}`,
  fr: (i, m) => `Plat d’essai\nPour 2 personnes\nIngrédients\n${i}\nPréparation\n${m}`,
  it: (i, m) => `Piatto di prova\nPer 2 persone\nIngredienti\n${i}\nPreparazione\n${m}`,
  es: (i, m) => `Plato de prueba\nPara 2 personas\nIngredientes\n${i}\nPreparación\n${m}`,
};
const BASE: Record<Lang, string> = {
  en: '500 g water\n300 g potatoes\n1 onion', fr: '500 g d’eau\n300 g de pommes de terre\n1 oignon',
  it: '500 g di acqua\n300 g di patate\n1 cipolla', es: '500 g de agua\n300 g de patatas\n1 cebolla',
};
const read = (lang: Lang, method: string, ingredients = BASE[lang]) => {
  const { recipe, item } = one(FRAME[lang](ingredients, method));
  expect(recipe.lang).toBe(lang);
  return { recipe, steps: short(recipe), last: short(recipe).at(-1)!, codes: item.notes.map((n) => n.code), notes: item.notes, warnings: item.result.warnings.map((w) => w.code) };
};

describe('Import in vier weiteren Sprachen: ganzes Rezept', () => {
  const expected: Record<Lang, { title: string; servings: number; steps: string[] }> = {
    en: {
      title: 'Smoky Carrot and Lentil Soup', servings: 4,
      steps: ['+ onion, quartered', '+ garlic (cloves)', 'chop 5s v5', '·', '+ olive oil', '+ smoked paprika', 'saute 180s 120° v1 becher:off',
        '+ carrots, cut into chunks', '+ red lentils, rinsed', '+ vegetable stock', 'cook 1200s 100° v1 links', '+ single cream', 'blend 40s v4-6', '+ fresh coriander (handful) @aside'],
    },
    fr: {
      title: 'Velouté de potiron au lait de coco', servings: 4,
      steps: ['+ oignon jaune', '+ ail (gousses)', 'chop 5s v5', '·', '+ huile d’olive', '+ curry', 'saute 180s 120° v1 becher:off',
        '+ potiron, épluché et coupé en morceaux', '+ eau', '+ bouillon de légumes (cube)', 'cook 1200s 100° v1 links', '+ lait de coco', 'blend 60s v4-6', '+ ciboulette (botte) @aside'],
    },
    it: {
      title: 'Crema di zucchine e patate', servings: 3,
      steps: ['+ cipolla piccola', "+ aglio (spicchio)", 'chop 5s v5', '·', "+ olio extravergine d'oliva", 'saute 180s 120° v1',
        '+ zucchine', '+ patate, sbucciate e a pezzi', '+ acqua', '+ dado vegetale', 'cook 1200s 100° v1 links', '+ parmigiano grattugiato', '+ basilico (foglie)', 'blend 40s v4-6', '·'],
    },
    es: {
      title: 'Crema de calabacín con quesitos', servings: 4,
      steps: ['+ cebolla mediana', '+ ajo (diente)', 'chop 5s v5', '·', '+ aceite de oliva virgen extra', 'saute 300s 120° v1',
        '+ calabacines en trozos', '+ agua', '+ patata mediana', '+ sal', '+ pimienta', 'cook 1200s 100° v1 links', '+ quesitos', 'blend 60s v4-6', '·'],
    },
  };
  it.each(LANGS)('%s', (lang) => {
    const { recipe, item } = one(fixture(lang));
    expect({ title: recipe.title, servings: recipe.servings, steps: short(recipe) }).toEqual(expected[lang]);
    expect(recipe.lang).toBe(lang);
    expect(item.notes).toEqual([]);
    expect(item.result.warnings).toEqual([]);
    expect(recipe.notes).toMatch(/\p{L}{3}/u); // der Tipp
  });
});
