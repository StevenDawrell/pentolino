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

describe('Import in vier weiteren Sprachen: zweites Rezept', () => {
  const expected: Record<Lang, { servings: number; steps: string[]; codes?: string[] }> = {
    en: {
      servings: 3,
      steps: ['+ spring onions, roughly chopped', '+ garlic clove', '+ flat-leaf parsley (bunch)', 'chop 4s v6', '·', '+ cooked chickpeas, drained', 'turbo 3s', '+ breadcrumbs', '+ egg', '+ ground cumin', '+ fine sea salt',
        'mix 15s v4 links', '·', '·', '·', '· leer', '+ mint leaves', 'chop 3s v7', '+ Greek yoghurt', '+ lemon juice', 'mix 10s v2', '+ baby spinach @aside'],
    },
    fr: {
      servings: 4,
      steps: ['+ parmesan', 'chop 10s v10', '· leer', '+ échalote', 'chop 3s v5', '+ beurre 20', '+ champignons de Paris émincés', 'saute 240s 120° v1 links', '+ riz arborio', 'cook 120s 120° v1 links becher:off', '+ vin blanc sec',
        '+ bouillon de volaille chaud', 'cook 900s 100° v1 links', '+ beurre 10', '+ crème fraîche épaisse', '+ noix de muscade', '·'],
    },
    it: {
      servings: 4, codes: ['varoma'],
      steps: ['+ pane raffermo', '+ prezzemolo (ciuffo)', 'chop 10s v7', '+ filetti di merluzzo', '+ uovo', '+ sale fino', 'mix 15s v4', '·', '+ acqua', 'steam 1200s', '· leer', '+ scalogno', '+ peperoni rossi', 'chop 5s v5',
        "+ olio d'oliva", 'saute 300s 120° v1', '+ passata di pomodoro', '+ peperoncino', 'cook 600s 100° v2 becher:on', 'blend 30s v4-6', '·'],
    },
    es: {
      servings: 8,
      steps: ['+ leche', '+ levadura fresca de panadería', '+ miel', 'cook 120s 37° v2', '+ harina de trigo integral', '+ aceite de girasol', '+ sal', 'mix 20s v6', 'knead 90s', '+ semillas variadas (lino, sésamo y calabaza) 25', 'mix 15s v3 links',
        '· leer', '·', '+ semillas variadas (lino, sésamo y calabaza) 25 @aside', '·', '·'],
    },
  };
  it.each(LANGS)('%s', (lang) => {
    const { recipe, item } = one(fixture(`${lang}-2`));
    expect({ servings: recipe.servings, steps: short(recipe) }).toEqual({ servings: expected[lang].servings, steps: expected[lang].steps });
    expect(item.notes.map((n) => n.code)).toEqual(expected[lang].codes ?? []);
    // Die Stufe 4 im Linkslauf steht so im Rezept, das Gerät kann dort nur 3.
    expect(item.result.warnings.map((w) => w.code)).toEqual(lang === 'en' ? ['step.speed.capped'] : []);
  });
  it('rechnet Mengen im Text um, Zeiten und Stufen nicht', () => {
    const text = (r: Recipe) => scaleSteps(r, 2).map((s) => s.text).filter(Boolean);
    const { recipe } = read('fr', 'Ajouter 2 cuillères à soupe d’huile de colza, puis laisser 20 minutes de repos.', '2 cuillères à soupe d’huile de colza\n300 g de riz');
    expect(text(recipe)).toEqual(['Ajouter 4 cuillères à soupe d’huile de colza, puis laisser 20 minutes de repos.']);
    expect(text(read('es', 'Añada 150 g de arroz y mezcle 10 seg/velocidad 2.', '300 g de arroz\n1 cebolla').recipe)).toEqual(['Añada 300 g de arroz y mezcle 10 seg/velocidad 2.']);
  });
});

describe('Import in vier weiteren Sprachen: Zutaten', () => {
  const list = (lang: Lang, lines: string) => {
    const [item] = importRecipes(FRAME[lang](lines, { en: 'Add everything to the mixing bowl.', fr: 'Mettre tout dans le bol.', it: 'Mettere tutto nel boccale.', es: 'Ponga todo en el vaso.' }[lang]));
    const raw = item!.result.raw as Recipe;
    expect(raw.lang).toBe(lang);
    return { rows: raw.ingredients.map((g) => [g.amount, g.unit, g.name, g.note].filter((x) => x !== undefined)), notes: item!.notes };
  };

  it('en: Brüche, Dezimalpunkt, Tausenderkomma, oz und lb', () => {
    const { rows, notes } = list('en', '1 1/2 tsp cumin\n½ tsp salt\n1.5 kg pumpkin\n1,500 g potatoes\n8 oz butter\n1 lb 8 oz carrots\n2 x 400 g tins chopped tomatoes\na pinch of nutmeg\nWater 500 ml\nRice\n200 g\n4 cloves\n2-3 leeks\nSome chives\nPepper to taste');
    expect(rows).toEqual([
      [1.5, 'tsp', 'cumin'], [0.5, 'tsp', 'salt'], [1500, 'g', 'pumpkin'], [1500, 'g', 'potatoes'], [227, 'g', 'butter', '8 oz'], [680, 'g', 'carrots', '1 lb 8 oz'], [800, 'g', 'chopped tomatoes (tins)'],
      [1, 'pinch', 'nutmeg'], [500, 'ml', 'Water'], [200, 'g', 'Rice'], [4, 'pc', 'cloves'], [2, 'pc', 'leeks', '2–3'], [1, 'taste', 'chives', 'Some'], [1, 'taste', 'Pepper', 'to taste'],
    ]);
    expect(notes).toEqual([]);
  });

  it('en: rät bei cups kein Gewicht, nimmt aber eines, das dabeisteht', () => {
    const { rows, notes } = list('en', '2 cups flour\n1 cup (120 g) oats\n1 (14 oz) can coconut milk\n2 cans (400 g) beans\n1 fl oz rum');
    expect(rows).toEqual([[2, 'pc', 'flour (cups)'], [120, 'g', 'oats', '1 cup'], [397, 'g', 'coconut milk (can)', '14 oz'], [2, 'pc', '(400 g) beans (cans)'], [1, 'pc', 'rum (fl oz)']]);
    expect(notes).toEqual([{ code: 'volume', params: { n: 2, unit: 'cups' } }]);
  });

  it('fr: Löffel in allen Kürzeln, Artikel, Dezimalkomma, Tausender mit Leerzeichen', () => {
    const { rows, notes } = list('fr', '2 cuillères à soupe d’huile d’olive\n1 càs de crème\n1 cs de miel\n1 c. à c. rase de sel\n1 c.à.c. de cumin\n1,5 kg de courge\n1 500 g de tomates\n20 cl de lait\nune pincée de muscade\nun demi citron\n1 boîte de maïs\n1 verre de cidre\nBeurre\n50 g\nPoivre selon le goût\nPOUR LA GARNITURE\n50 g de noix');
    expect(rows).toEqual([
      [2, 'tbsp', 'huile d’olive'], [1, 'tbsp', 'crème'], [1, 'tbsp', 'miel'], [1, 'tsp', 'sel', 'rase'], [1, 'tsp', 'cumin'], [1500, 'g', 'courge'], [1500, 'g', 'tomates'], [200, 'ml', 'lait'],
      [1, 'pinch', 'muscade'], [0.5, 'pc', 'citron'], [1, 'pc', 'maïs (boîte)'], [1, 'pc', 'cidre (verre)'], [50, 'g', 'Beurre'], [1, 'taste', 'Poivre', 'selon le goût'], [50, 'g', 'noix', 'Pour la Garniture'],
    ]);
    expect(notes).toEqual([{ code: 'volume', params: { n: 1, unit: 'verre' } }]);
  });

  it('it: q.b., cucchiai, etto, Tausenderpunkt', () => {
    const { rows, notes } = list('it', "2 cucchiai d'olio\n1 cucchiaino raso di sale\n1.500 g di pomodori\n1,5 kg di zucca\n1 etto di prosciutto\n2 dl di panna\n1 pizzico di noce moscata\nmezzo limone\n2-3 carote\nFarina 00 200 g\nPepe q.b.\nun po' di burro\n1 bicchiere di latte\nPer la salsa:\n1 spicchio d'aglio");
    expect(rows).toEqual([
      [2, 'tbsp', 'olio'], [1, 'tsp', 'sale', 'raso'], [1500, 'g', 'pomodori'], [1500, 'g', 'zucca'], [100, 'g', 'prosciutto'], [200, 'ml', 'panna'], [1, 'pinch', 'noce moscata'], [0.5, 'pc', 'limone'],
      [2, 'pc', 'carote', '2–3'], [200, 'g', 'Farina 00'], [1, 'taste', 'Pepe', 'q.b.'], [1, 'taste', 'burro', "un po'"], [1, 'pc', 'latte (bicchiere)'], [1, 'pc', 'aglio (spicchio)', 'Per la Salsa'],
    ]);
    expect(notes).toEqual([{ code: 'volume', params: { n: 1, unit: 'bicchiere' } }]);
  });

  it('es: cucharadas, dientes, al gusto, Tausenderpunkt', () => {
    const { rows, notes } = list('es', '2 cucharadas soperas de aceite\n1 cdta. de comino\n1.500 g de tomates\n1,5 kg de calabaza\n100 cc de nata\n1 pizca de canela\nmedio limón\n2 o 3 zanahorias\n4 dientes de ajo\nSal al gusto\nunas hojas de albahaca\nArroz\n150 g\n1 lata (400 g) de tomate\n1 taza de harina\nPARA DECORAR\n1 manojo de perejil');
    expect(rows).toEqual([
      [2, 'tbsp', 'aceite'], [1, 'tsp', 'comino'], [1500, 'g', 'tomates'], [1500, 'g', 'calabaza'], [100, 'ml', 'nata'], [1, 'pinch', 'canela'], [0.5, 'pc', 'limón'], [2, 'pc', 'zanahorias', '2–3'],
      [4, 'pc', 'ajo (dientes)'], [1, 'taste', 'Sal', 'al gusto'], [1, 'taste', 'albahaca (hojas)'], [150, 'g', 'Arroz'], [400, 'g', 'tomate', '1 lata'], [1, 'pc', 'harina (taza)'], [1, 'pc', 'perejil (manojo)', 'Para Decorar'],
    ]);
    expect(notes).toEqual([{ code: 'volume', params: { n: 1, unit: 'taza' } }]);
  });
});

describe('Import in vier weiteren Sprachen: Einstellungen', () => {
  /** Je Zeile: Satz und der letzte Schritt daraus. */
  const cases: Record<Lang, [string, string, string[]?][]> = {
    en: [
      ['Add everything and mix 10 sec/speed 3.5.', 'mix 10s v4', ['speed_rounded']],
      ['Add everything and cook 15 min/100 degrees/reverse/spoon.', 'cook 900s 100° v1 links'],
      ['Add everything and knead 3 min/dough mode.', 'knead 90s', ['knead_time']],
      ['Chop the potatoes 2 sec/Turbo.', 'turbo 2s'],
      ['Add everything and cook for 12 minutes at 95°C on speed 2.', 'cook 720s 95° v2'],
      ['Add the water, set 10 min, 100°C, speed 1 and cook.', 'cook 600s 100° v1'],
      ['Add the onion and blend on speed 8 for about 1 minute.', 'blend 60s v8'],
      ['Add the water and cook 1 hour 10 min/212°F/anti-clockwise/speed 1.', 'cook 4200s 100° v1 links', ['fahrenheit']],
      ['Add the water and blend 40 sec/speed 4, gradually increasing to speed 7.', 'blend 40s v4-7'],
      ['Add everything and simmer 10 min/Varoma/speed 2 without the measuring cup to reduce.', 'cook 600s 120° v2 becher:off', ['varoma']],
      ['Sauté the onion with the sauté button at 120°C for 6 minutes.', 'saute 360s 120° v1 links'],
    ],
    fr: [
      ['Ajouter tous les ingrédients et mélanger 10 sec/vitesse 3,5.', 'mix 10s v4', ['speed_rounded']],
      ['Ajouter tous les ingrédients et cuire 15 min/100 degrés/sens inverse/vitesse mijotage.', 'cook 900s 100° v1 links'],
      ['Mettre tous les ingrédients dans le bol et pétrir 3 min/pétrin.', 'knead 90s', ['knead_time']],
      ['Hacher les pommes de terre 2 sec/Turbo.', 'turbo 2s'],
      ['Ajouter tous les ingrédients et cuire pendant 12 minutes à 95 °C à vitesse 2.', 'cook 720s 95° v2'],
      ['Ajouter l’eau, programmer 10 min, 100 °C, vitesse 1.', 'cook 600s 100° v1'],
      ['Ajouter l’oignon et mixer à vitesse 8 environ 1 minute.', 'blend 60s v8'],
      ['Ajouter l’eau et cuire 1h10/100°C/marche à gauche/vit. 1.', 'cook 4200s 100° v1 links'],
      ['Ajouter l’eau et mixer 40 sec/vitesse 4 en augmentant progressivement jusqu’à vitesse 7.', 'blend 40s v4-7'],
      ['Ajouter tous les ingrédients et réduire 10 min/Varoma/vitesse 2 sans le gobelet.', 'cook 600s 120° v2 becher:off', ['varoma']],
      ['Faire revenir l’oignon avec la touche Saisir à 120 °C pendant 6 minutes.', 'saute 360s 120° v1 links'],
    ],
    it: [
      ['Aggiungere tutti gli ingredienti e mescolare 10 sec./vel. 3,5.', 'mix 10s v4', ['speed_rounded']],
      ['Aggiungere tutti gli ingredienti e cuocere 15 min./100°C/antiorario/vel. Soft.', 'cook 900s 100° v1 links'],
      ['Mettere nel boccale tutti gli ingredienti e impastare: 3 min./spiga.', 'knead 90s', ['knead_time']],
      ['Tritare le patate 2 sec./Turbo.', 'turbo 2s'],
      ['Aggiungere tutti gli ingredienti e cuocere per 12 minuti a 95 °C a velocità 2.', 'cook 720s 95° v2'],
      ['Aggiungere l’acqua e cuocere 10 min 100° vel 1.', 'cook 600s 100° v1'],
      ['Aggiungere la cipolla e frullare a vel. 8 per circa 1 minuto.', 'blend 60s v8'],
      ['Aggiungere l’acqua e cuocere 1 ora e 10 minuti/100°C/vel. 1/senso antiorario.', 'cook 4200s 100° v1 links'],
      ['Aggiungere l’acqua e frullare 40 sec./vel. 4 aumentando gradualmente fino a vel. 7.', 'blend 40s v4-7'],
      ['Aggiungere tutti gli ingredienti e far ridurre 10 min./temp. Varoma/vel. 2 senza misurino.', 'cook 600s 120° v2 becher:off', ['varoma']],
      ['Rosolare la cipolla con il tasto Rosolare a 120 °C per 6 minuti.', 'saute 360s 120° v1 links'],
    ],
    es: [
      ['Añada todos los ingredientes y mezcle 10 seg/vel 3,5.', 'mix 10s v4', ['speed_rounded']],
      ['Añada todos los ingredientes y cueza 15 min/100 grados/giro a la izquierda/vel cuchara.', 'cook 900s 100° v1 links'],
      ['Ponga en el vaso todos los ingredientes y amase 3 min/espiga.', 'knead 90s', ['knead_time']],
      ['Pique las patatas 2 seg/turbo.', 'turbo 2s'],
      ['Añada todos los ingredientes y cocine durante 12 minutos a 95 ºC a velocidad 2.', 'cook 720s 95° v2'],
      ['Añada el agua y programe 10’, 100º, giro inverso, velocidad 1.', 'cook 600s 100° v1 links'],
      ['Añada la cebolla y triture a velocidad 8 durante 1 minuto aproximadamente.', 'blend 60s v8'],
      ['Añada el agua y cueza 1 hora y 10 minutos/100ºC/vel 1.', 'cook 4200s 100° v1'],
      ['Añada el agua y triture 40 seg/vel 4 subiendo progresivamente hasta vel 7.', 'blend 40s v4-7'],
      ['Añada todos los ingredientes y reduzca 10 min/Varoma/vel 2 sin el cubilete.', 'cook 600s 120° v2 becher:off', ['varoma']],
      ['Sofría la cebolla con la función rehogar a 120 °C durante 6 minutos.', 'saute 360s 120° v1 links'],
    ],
  };
  it.each(LANGS.flatMap((l) => cases[l].map(([text, last, codes]) => ({ l, text, last, codes: codes ?? [] }))))('$l: $text', ({ l, text, last, codes }) => {
    const got = read(l, text);
    expect(got.last).toBe(last);
    expect(got.codes).toEqual(codes);
  });

  it('macht aus Varoma Dampfgaren mit Wasser im Topf und Kartoffeln im Aufsatz', () => {
    const text: Record<Lang, string> = {
      en: 'Pour the water into the mixing bowl, place the potatoes in the Varoma and steam 20 min/Varoma/speed 1.',
      fr: 'Verser l’eau dans le bol, mettre les pommes de terre dans le Varoma et cuire 20 min/Varoma/vitesse 1.',
      it: 'Mettere nel boccale l’acqua, disporre nel Varoma le patate e cuocere 20 min./Varoma/vel. 1.',
      es: 'Ponga en el vaso el agua, coloque las patatas en el Varoma y programe 20 min/Varoma/vel 1.',
    };
    for (const l of LANGS) {
      const { steps, warnings } = read(l, text[l]);
      expect(steps).toEqual([expect.stringMatching(/^\+ \w+$/), expect.stringMatching(/^\+ (?:potatoes|pommes de terre|patate|patatas) @steamer$/), 'steam 1200s']);
      expect(warnings).toEqual(['ingredient.unused']); // die Zwiebel
    }
  });

  it('teilt eine Zutat auf: erst die Hälfte, dann der Rest', () => {
    const text: Record<Lang, string> = {
      en: 'Add half of the potatoes and chop 5 sec/speed 5. Add the remaining potatoes and chop 5 sec/speed 5.',
      fr: 'Ajouter la moitié des pommes de terre et hacher 5 sec/vitesse 5. Ajouter le reste des pommes de terre et hacher 5 sec/vitesse 5.',
      it: 'Aggiungere metà delle patate e tritare 5 sec./vel. 5. Aggiungere le patate rimanenti e tritare 5 sec./vel. 5.',
      es: 'Añada la mitad de las patatas y trocee 5 seg/vel 5. Añada el resto de las patatas y trocee 5 seg/vel 5.',
    };
    for (const l of LANGS) expect(read(l, text[l]).steps).toEqual([expect.stringMatching(/ 150$/), 'chop 5s v5', expect.stringMatching(/ 150$/), 'chop 5s v5']);
  });

  it('macht aus „auf hoher Stufe 1 Minute“ nicht Stufe 1', () => {
    const text: Record<Lang, string> = { en: 'Blend on high speed 1 minute.', fr: 'Mixer à grande vitesse 1 minute.', it: 'Frullare ad alta velocità 1 minuto.', es: 'Triture a máxima velocidad 1 minuto.' };
    for (const l of LANGS) expect(read(l, text[l])).toMatchObject({ steps: ['·'], codes: ['unread'] });
  });

  it('kennt den Kocheinsatz, auch schon gefüllt', () => {
    const text: Record<Lang, string> = {
      en: 'Pour the water into the mixing bowl, insert the simmering basket with the potatoes and cook 20 min/100°C/speed 1.',
      fr: 'Verser l’eau dans le bol, mettre les pommes de terre dans le panier de cuisson et cuire 20 min/100°C/vitesse 1.',
      it: 'Versare l’acqua nel boccale, posizionare il cestello con le patate e cuocere 20 min./100°C/vel. 1.',
      es: 'Vierta el agua en el vaso, introduzca el cestillo con las patatas y programe 20 min/100°C/vel 1.',
    };
    for (const l of LANGS) expect(read(l, text[l]).steps).toEqual([expect.stringMatching(/^\+ \w+$/), expect.stringMatching(/@basket$/), 'cook 1200s 100° v1']);
  });

  it('liest mehrere Programme und die Zutaten dazwischen in einem Satz', () => {
    const text: Record<Lang, string> = {
      en: 'Chop the onion 5 sec/speed 5, add the potatoes and cook 3 min/120°C/speed 1, then add the water.',
      fr: 'Hacher l’oignon 5 sec/vitesse 5, ajouter les pommes de terre et cuire 3 min/120°C/vitesse 1, puis ajouter l’eau.',
      it: 'Tritare la cipolla 5 sec./vel. 5, unire le patate e cuocere 3 min./120°C/vel. 1, poi aggiungere l’acqua.',
      es: 'Trocee la cebolla 5 seg/vel 5, añada las patatas y cueza 3 min/120°C/vel 1, luego añada el agua.',
    };
    for (const l of LANGS) expect(read(l, text[l]).steps).toEqual([expect.stringMatching(/^\+/), 'chop 5s v5', expect.stringMatching(/^\+/), 'cook 180s 120° v1', expect.stringMatching(/^\+ (?:water|eau|acqua|agua)$/)]);
  });

  it('kochen ohne Temperatur bliebe kalt: Handgriff mit Hinweis', () => {
    const text: Record<Lang, string> = { en: 'Cook 10 min/speed 1.', fr: 'Cuire 10 min/vitesse 1.', it: 'Cuocere 10 min./vel. 1.', es: 'Cueza 10 min/vel 1.' };
    for (const l of LANGS) expect(read(l, text[l])).toMatchObject({ last: '·', notes: [{ code: 'unread', params: { n: 1, text: text[l].slice(0, -1) } }] });
  });
});

describe('Import in vier weiteren Sprachen: kein Gerät', () => {
  const oven: Record<Lang, { ingredients: string; method: string; steps: string[] }> = {
    en: {
      ingredients: '300 g flour\n180 g water\n1 tsp salt\n20 g butter',
      method: 'Add the flour, water and salt and knead 90 sec/dough mode.\nTransfer the dough to a bowl, cover and leave to rise for 1 hour at 37°C.\nPreheat the oven to 200°C.\nGrease a loaf tin with butter.\nBake for 35 minutes at 200°C/400°F until golden.\nChill for 2 hours in the fridge.\nToast slices in a frying pan for 5 minutes over medium heat.',
      steps: ['+ flour', '+ water', '+ salt', 'knead 90s', '· leer', '·', '+ butter @aside', '·', '·', '·'],
    },
    fr: {
      ingredients: '300 g de farine\n180 g d’eau\n1 c. à c. de sel\n20 g de beurre',
      method: 'Ajouter la farine, l’eau et le sel et pétrir 90 sec/pétrin.\nTransvaser la pâte dans un saladier, couvrir et laisser lever 1 heure à 37 °C.\nPréchauffer le four à 200 °C.\nGraisser un moule avec le beurre.\nEnfourner 35 minutes à 200 °C.\nRéfrigérer 2 heures.\nFaire dorer les tranches à la poêle pendant 5 minutes.',
      steps: ['+ farine', '+ eau', '+ sel', 'knead 90s', '· leer', '·', '+ beurre @aside', '·', '·', '·'],
    },
    it: {
      ingredients: '300 g di farina\n180 g di acqua\n1 cucchiaino di sale\n20 g di burro',
      method: 'Mettere nel boccale la farina, l’acqua e il sale e impastare 90 sec./spiga.\nTrasferire l’impasto in una ciotola, coprire e lasciare lievitare 1 ora a 37 °C.\nPreriscaldare il forno a 200 °C.\nUngere uno stampo con il burro.\nInfornare per 35 minuti a 200 °C.\nLasciar raffreddare in frigorifero per 2 ore.\nTostare le fette in padella per 5 minuti.',
      steps: ['+ farina', '+ acqua', '+ sale', 'knead 90s', '· leer', '·', '+ burro @aside', '·', '·', '·'],
    },
    es: {
      ingredients: '300 g de harina\n180 g de agua\n1 cucharadita de sal\n20 g de mantequilla',
      method: 'Ponga en el vaso la harina, el agua y la sal y amase 90 seg/espiga.\nPase la masa a un bol, tape y deje levar 1 hora a 37 °C.\nPrecaliente el horno a 200 °C.\nEngrase un molde con la mantequilla.\nHornee 35 minutos a 200 °C.\nDeje enfriar 2 horas en la nevera.\nDore las rebanadas en la sartén durante 5 minutos.',
      steps: ['+ harina', '+ agua', '+ sal', 'knead 90s', '· leer', '·', '+ mantequilla @aside', '·', '·', '·'],
    },
  };
  it.each(LANGS)('%s: Backofen, Pfanne, Kühlschrank und Gehen bleiben Handgriffe', (l) => {
    const { steps, warnings } = read(l, oven[l].method, oven[l].ingredients);
    expect(steps).toEqual(oven[l].steps);
    expect(warnings).toEqual([]);
  });
  it.each(LANGS)('%s: meldet nur, was nach dem Gerät klingt', (l) => {
    expect(read(l, oven[l].method, oven[l].ingredients).notes).toEqual([]);
    const lost: Record<Lang, string> = { en: 'Simmer gently for 15 minutes.', fr: 'Laisser mijoter 15 minutes.', it: 'Cuocere dolcemente per 15 minuti.', es: 'Deje cocer 15 minutos.' };
    expect(read(l, lost[l])).toMatchObject({ steps: ['·'], notes: [{ code: 'unread', params: { n: 1, text: lost[l].slice(0, -1) } }] });
  });
});

describe('Import: Sprache erkennen', () => {
  const german = (title: string, extra = '') => `${title}\n2 Portionen\nZutaten\n500 g Wasser\n300 g Kartoffeln\n${extra}Zubereitung\nAlles in den Mixbehälter geben und 100 °C/10 Minuten/Stufe 1 kochen.`;
  it('deutsches Rezept mit englischem Titel bleibt deutsch', () => {
    const { recipe } = one(german('The Best Slow Cooked Potatoes with Garlic and Butter'));
    expect(recipe).not.toHaveProperty('lang');
    expect(recipe.steps.at(-1)).toMatchObject({ type: 'cook', time_s: 600, temp_c: 100, speed: 1 });
  });
  it('englische Überschriften über einem französischen Rezept stören nicht', () => {
    const { recipe } = one('Soupe\nServings: 2\nIngredients\n500 g de potiron\nInstructions\nMettre le potiron dans le bol. Cuire 15 min/100 °C/vitesse 1.');
    expect(recipe).toMatchObject({ lang: 'fr', servings: 2 });
    expect(short(recipe)).toEqual(['+ potiron', 'cook 900s 100° v1']);
  });
  it('ohne Überschriften gibt es wie im Deutschen kein Rezept', () => {
    expect(importRecipes('Soupe de potiron\n500 g de potiron\nMettre le potiron dans le bol et cuire 15 min/100 °C/vitesse 1.')).toEqual([]);
  });
  it('fehlt nur eine Überschrift, fällt das Rezept durch die Prüfung statt still zu verschwinden', () => {
    const [item] = importRecipes('Soupe de potiron\nIngrédients\n500 g de potiron\nMettre le potiron dans le bol et cuire 15 min/100 °C/vitesse 1.');
    expect(item!.result).toMatchObject({ ok: false, errors: [{ code: 'steps.empty' }] });
  });
  it('hält Portugiesisch nicht für Spanisch', () => {
    expect(importRecipes('Sopa\nIngredientes\n500 g de abóbora\n1 cebola\nPreparo\nColoque a abóbora e a cebola no copo e cozinhe 20 minutos/100 °C/velocidade 1. Adicione o azeite com uma colher.')).toEqual([]);
  });
  it('erkennt jede Sprache für sich, wenn mehrere Rezepte zusammen kommen', () => {
    const items = importRecipes([german('Kartoffeln'), ...LANGS.map(fixture)].join('\n---\n'));
    expect(items.map((x) => x.result.recipe?.lang)).toEqual([undefined, ...LANGS]);
  });
  it('liest schema.org in der Sprache der Seite', () => {
    const page = { '@type': 'Recipe', name: 'Cr&egrave;me de carottes', recipeYield: '3 personnes', recipeIngredient: ['400 g de carottes', '300 ml d&rsquo;eau'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Mettre les carottes et l&#8217;eau dans le bol.' }, { '@type': 'HowToStep', text: 'Cuire <b>15 min/100 °C/vitesse 1</b>.' }] };
    const { recipe } = one(JSON.stringify(page));
    expect(recipe).toMatchObject({ lang: 'fr', title: 'Crème de carottes', servings: 3 });
    expect(short(recipe)).toEqual(['+ carottes', '+ eau', 'cook 900s 100° v1']);
  });
  it('„Preparation“ mit einer Dauer darunter ist eine Zeitangabe', () => {
    const { recipe } = one('Velouté\nPréparation\n15 min\nPour 2 personnes\nIngrédients\n400 g de carottes\nPréparation\nMettre les carottes dans le bol et hacher 5 sec/vitesse 5.');
    expect(recipe.title).toBe('Velouté');
    expect(short(recipe)).toEqual(['+ carottes', 'chop 5s v5']);
  });
});

describe('Import in vier weiteren Sprachen: Werte in eigenen Zeilen', () => {
  const page = (l: Lang, steps: string[][], ingredients: string) => one([
    'Test', FRAME[l]('', '').split('\n').at(-2)!, ...steps.flatMap((x, i) => [String(i + 1), ...x]), FRAME[l]('', '').split('\n')[2]!, FRAME[l]('', '').split('\n')[1]!, ingredients,
  ].join('\n'));
  // Programmnamen wie in den Anleitungen der Schwestergeräte, auf Italienisch die Wörter der App.
  const cases: Record<Lang, [string[][], string]> = {
    en: [[['Place the onion in the mixing bowl.', 'Scale', '80g'], ['Chop.', 'Chop with the measuring beaker in place.', 'Manual cooking', '0℃', '8sec', '3', 'Right'], ['Sauté without the measuring beaker.', 'Browning', '120℃', '4min'], ['Add the water.', 'Scale', '500g'], ['Cook the soup.', 'Manual cooking', '100℃', '20min', '1', 'Left']], 'Onion\n80 g\nWater\n500 g'],
    fr: [[['Mettre l’oignon dans le bol mixeur.', 'Balance', '80g'], ['Hacher.', 'Hacher avec le gobelet doseur.', 'Cuisson manuelle', '0℃', '8sec', '3', 'Droite'], ['Rissoler sans le gobelet doseur.', 'Saisir', '120℃', '4min'], ['Ajouter l’eau.', 'Balance', '500g'], ['Cuire la soupe.', 'Cuisson manuelle', '100℃', '20min', '1', 'Gauche']], 'Oignon\n80 g\nEau\n500 g'],
    it: [[['Mettere la cipolla nel boccale.', 'Bilancia', '80g'], ['Tritare.', 'Tritare con il misurino.', 'Cottura manuale', '0℃', '8sec', '3', 'Destra'], ['Soffriggere senza misurino.', 'Rosolare', '120℃', '4min'], ['Aggiungere l’acqua.', 'Bilancia', '500g'], ['Cuocere la zuppa.', 'Cottura manuale', '100℃', '20min', '1', 'Sinistra']], 'Cipolla\n80 g\nAcqua\n500 g'],
    es: [[['Ponga la cebolla en el vaso.', 'Balanza', '80g'], ['Picar.', 'Picar con el cubilete.', 'Cocción manual', '0℃', '8seg', '3', 'Derecha'], ['Dorar sin el cubilete.', 'Rehogar', '120℃', '4min'], ['Añada el agua.', 'Balanza', '500g'], ['Cocer la sopa.', 'Cocción manual', '100℃', '20min', '1', 'Izquierda']], 'Cebolla\n80 g\nAgua\n500 g'],
  };
  it.each(LANGS)('%s: Stufe 3 ist nicht Schritt 3', (l) => {
    const { recipe, item } = page(l, ...cases[l]);
    expect(recipe).toMatchObject({ lang: l, title: 'Test', servings: 2 });
    expect(short(recipe)).toEqual([expect.stringMatching(/^\+ (?:Onion|Oignon|Cipolla|Cebolla)$/), 'chop 8s v3 becher:on', 'saute 240s 120° v1 links becher:off', expect.stringMatching(/^\+ (?:Water|Eau|Acqua|Agua)$/), 'cook 1200s 100° v1 links']);
    expect(item.notes).toEqual([]);
    expect(item.result.warnings).toEqual([]);
  });
  it('meldet unbekannte Programme, statt ihren Namen zu deuten', () => {
    const { recipe, item } = page('en', [['Place the onion in the mixing bowl.'], ['Let it work.', 'Mystery mode', '60℃', '30min'], ['Let it rest.', 'Pause mode', '5min']], 'Onion\n80 g');
    expect(short(recipe)).toEqual(['+ Onion', 'cook 1800s 60° v1', '·']);
    expect(item.notes).toEqual([{ code: 'program', params: { name: 'Mystery mode', type: 'cook' } }, { code: 'unread', params: { n: 1, text: 'Let it rest. – 5min' } }]);
  });
  it('sperrt das Rezept, wenn beim Kopieren alle Werte fehlen', () => {
    const lost = (l: Lang) => cases[l][0].map((x) => x.filter((y) => !/^\d/.test(y))).flatMap((x, i) => [String(i + 1), ...x]);
    for (const l of LANGS) {
      const [item] = importRecipes(FRAME[l](cases[l][1], lost(l).join('\n')));
      expect(item).toMatchObject({ notes: [], result: { ok: false, errors: [{ code: 'values.missing', params: { n: 3 } }] } });
    }
  });
  it('nummerierte Absätze ohne solche Zeilen sind Fließtext', () => {
    const { recipe } = page('en', [['Add the onion and chop 5 sec/speed 5.'], ['Cook 3 min/120°C/speed 1.']], 'Onion\n80 g');
    expect(short(recipe)).toEqual(['+ Onion', 'chop 5s v5', 'cook 180s 120° v1']);
  });
});

describe('Import in vier weiteren Sprachen: feindliche Eingaben', () => {
  const n = 50_000;
  const words: Record<Lang, { min: string; speed: string; join: string; add: string; place: string; part: string }> = {
    en: { min: '1 min', speed: 'speed 1', join: 'at', add: 'add the', place: 'in the', part: 'half of the' },
    fr: { min: '1 min', speed: 'vitesse 1', join: 'à', add: 'ajouter le', place: 'dans le', part: 'moitié de la' },
    it: { min: '1 min', speed: 'velocità 1', join: 'a', add: 'aggiungere il', place: 'nel', part: 'metà della' },
    es: { min: '1 min', speed: 'velocidad 1', join: 'a', add: 'añada el', place: 'en el', part: 'mitad de la' },
  };
  const attacks = (l: Lang): [string, string][] => {
    const w = words[l];
    const method = (m: string) => FRAME[l](BASE[l], `${w.add} ${w.add} ${m}`);
    const list = (i: string) => FRAME[l](i, `${w.add} x.`);
    return [
      ['Ziffern', method('1'.repeat(n))], ['Ziffernpaare', method('1 '.repeat(n))], ['ein langes Wort', method('a'.repeat(n))], ['Leerzeichen', method(`${w.min}${' '.repeat(n)}${w.join}`)], ['Schrägstriche', method('/'.repeat(n))],
      ['Zeiten', method(`${w.min}, `.repeat(n / 5))], ['Bindewörter', method(`${w.min} ${w.join} `.repeat(n / 5))], ['Stufen', method(w.speed.repeat(n / 5))], ['Stufenspannen', method(`${w.speed}-1`.repeat(n / 5))], ['Grade', method('100°/'.repeat(n / 5))],
      ['Orte', method(`${w.place} `.repeat(n / 5))], ['Verben', method(`${w.add} `.repeat(n / 5))], ['Anteile', method(`${w.part} `.repeat(n / 5))], ['Punkte', method('a. A'.repeat(n / 4))], ['Klammern', method('(1 g '.repeat(n / 5))],
      ['Zutatennamen', method(`${BASE[l].split('\n')[2]} `.repeat(n / 10))], ['Akzente', method('é'.repeat(n))], ['Striche', method("'".repeat(n))],
      ['Mengen aus Ziffern', list('1'.repeat(n))], ['Spannen', list(`${'1-'.repeat(n)} g`)], ['Spannen mit Lücken', list(`x ${'1 '.repeat(n)}`)], ['lange Namen', list(`1 ${'ab '.repeat(n)}`)], ['viele Zutaten', list('1 a b c\n'.repeat(n / 10))],
      ['Nummern', method('1\n2\n'.repeat(n / 5))], ['Überschriften', `${FRAME[l]('', '').split('\n')[2]} `.repeat(n / 10)],
    ];
  };
  it.each(LANGS.flatMap((l) => attacks(l).map(([name, input]) => ({ l, name, input }))))('$l: $name bremsen nicht', ({ input }) => {
    const t = performance.now();
    importRecipes(input);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
