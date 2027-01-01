import { describe, expect, it } from 'vitest';
import {
  fillMass, importRecipes, keepSizes, maxServings, PAGE_DATA, PAGE_FIELDS, rescale, scaleIngredients, scaleRecipe, scaleSteps, sizeFor, sizesOf, toEditable, validateRecipe,
  type EditRecipe, type Ingredient, type Recipe, type RecipeSize, type Step,
} from '../src/index';

// Alle Rezepte hier sind für die Tests erfunden.
const g = (id: string, name: string, amount: number, unit: Ingredient['unit'] = 'g'): Ingredient => ({ id, name, amount, unit });
const steamed = (servings: number, moehren: number, wasser = 500, more: Step[] = []): RecipeSize => ({
  servings,
  ingredients: [g('moehren', 'Möhren', moehren), g('wasser', 'Wasser', wasser, 'ml'), g('butter', 'Butter', servings * 10)],
  steps: [
    { type: 'weigh', ingredient: 'wasser', text: `${wasser} ml kaltes Wasser einfüllen.` },
    { type: 'weigh', ingredient: 'moehren', where: 'basket', text: `${moehren} g Möhren in den Kocheinsatz geben.` },
    { type: 'steam', time_s: 900 },
    { type: 'manual', text: 'Kocheinsatz herausnehmen, das Wasser abgießen.', empties: true },
    { type: 'weigh', ingredient: 'butter' },
    ...more,
  ],
});
const recipe = (size: RecipeSize, sizes?: RecipeSize[]): Recipe => ({ schema: 'mc-compact-recipe/1', title: 'Möhren mit Butter', ...size, ...(sizes && { sizes }) });
const amounts = (r: Recipe, n: number) => Object.fromEntries([...scaleIngredients(r, n).values()].map((x) => [x.id, x.scaled]));

describe('Dampfwasser', () => {
  const two = recipe(steamed(2, 300));
  const four = recipe(steamed(4, 600));

  it('wächst und schrumpft nicht mit den Portionen', () => {
    expect(amounts(four, 2)).toEqual({ moehren: 300, wasser: 500, butter: 20 });
    expect(amounts(four, 3)).toEqual({ moehren: 450, wasser: 500, butter: 30 });
    expect(amounts(two, 3).wasser).toBe(500);
  });

  it('bleibt auch im Schritttext stehen, während die Zutat mitrechnet', () => {
    const [water, food] = scaleRecipe(four, 2).steps;
    expect(water).toMatchObject({ text: '500 ml kaltes Wasser einfüllen.' });
    expect(food).toMatchObject({ text: '300 g Möhren in den Kocheinsatz geben.' });
  });

  it('bleibt in allen Sprachen stehen', () => {
    for (const [lang, name, text] of [
      ['en', 'Water', 'Pour in 500 ml cold water.'], ['fr', 'Eau', 'Verser 500 ml d’eau froide.'],
      ['it', 'Acqua', 'Versare 500 ml di acqua fredda.'], ['es', 'Agua', 'Añadir 500 ml de agua fría.'],
    ] as const) {
      const r: Recipe = { ...four, lang, ingredients: four.ingredients.map((x) => (x.id === 'wasser' ? { ...x, name } : x)), steps: [{ ...four.steps[0]!, text } as Step, ...four.steps.slice(1)] };
      expect(amounts(r, 2).wasser, lang).toBe(500);
      expect(scaleSteps(r, 0.5)[0], lang).toMatchObject({ text });
    }
  });

  it('rechnet Teilmengen: Dampfwasser fest, Kochwasser mit', () => {
    const r = recipe({
      servings: 4,
      ingredients: [g('wasser', 'Wasser', 1100), g('fisch', 'Fisch', 400)],
      steps: [
        { type: 'weigh', ingredient: 'wasser', amount: 500 },
        { type: 'weigh', ingredient: 'fisch', where: 'steamer' },
        { type: 'steam', time_s: 900 },
        { type: 'manual', text: 'Das Wasser abgießen.', empties: true },
        { type: 'weigh', ingredient: 'wasser', amount: 600 },
      ],
    });
    expect(amounts(r, 2)).toEqual({ wasser: 800, fisch: 200 });
    expect(scaleRecipe(r, 2).steps.map((s) => ('amount' in s ? s.amount : undefined))).toEqual([500, undefined, undefined, undefined, 300]);
  });

  it('wächst mit, wenn es im Essen bleibt, aber nie unter die Mindestmenge', () => {
    const stock = recipe({
      servings: 4,
      ingredients: [g('wasser', 'Wasser', 800), g('linsen', 'Linsen', 200), g('fisch', 'Fisch', 400)],
      steps: [
        { type: 'weigh', ingredient: 'wasser' }, { type: 'weigh', ingredient: 'linsen' },
        { type: 'weigh', ingredient: 'fisch', where: 'steamer' }, { type: 'steam', time_s: 1500 },
      ],
    });
    expect(amounts(stock, 3).wasser).toBe(600);
    expect(amounts(stock, 1).wasser).toBe(500);
  });

  it('lässt Wasser ohne Dampfgaren wie jede andere Zutat mitrechnen', () => {
    const soup = recipe({ servings: 4, ingredients: [g('wasser', 'Wasser', 800)], steps: [{ type: 'weigh', ingredient: 'wasser' }, { type: 'cook', time_s: 600, temp_c: 100, speed: 1 }] });
    expect(amounts(soup, 2).wasser).toBe(400);
  });

  it('hält beim Dampfgaren die Portionen des Originals ein', () => {
    expect(maxServings(two)).toBe(2);
    expect(maxServings(recipe(steamed(2, 300), [steamed(4, 600)]))).toBe(4);
  });
});

describe('Kochwasser unter dem Kocheinsatz', () => {
  const rice = (servings: number, reis: number, wasser = 1500): RecipeSize => ({
    servings,
    ingredients: [g('reis', 'Reis', reis), g('salz', 'Salz', servings / 2, 'tsp'), g('wasser', 'Wasser', wasser)],
    steps: [
      { type: 'weigh', ingredient: 'reis', where: 'basket' }, { type: 'weigh', ingredient: 'salz' },
      { type: 'weigh', ingredient: 'wasser', text: `${wasser} g Wasser angießen.` }, { type: 'cook', time_s: 900, temp_c: 100, speed: 1 },
    ],
  });
  const own: Recipe = { ...recipe(rice(2, 200), [rice(1, 100)]), device: 'compact' };

  it('bleibt gleich, denn die Portionen ändern daran nichts', () => {
    expect(amounts(recipe(rice(4, 200, 900)), 2)).toEqual({ reis: 100, salz: 1, wasser: 900 });
    expect(maxServings(recipe(rice(2, 200, 900)))).toBe(2);
  });
  it('gilt auch dann, wenn ein Original für den Compact den Topf voller macht als die Anleitung', () => {
    const { errors, warnings } = validateRecipe(own);
    expect(errors).toEqual([]);
    expect(warnings).toContainEqual(expect.objectContaining({ code: 'fill.full', params: { mass: 1700, max: 1500 } }));
    expect(amounts(own, 1)).toMatchObject({ reis: 100, wasser: 1500 });
    expect(amounts(own, 2)).toMatchObject({ reis: 200, wasser: 1500 });
    expect(maxServings(own)).toBe(2);
  });
  it('ohne Angabe des Geräts, umgerechnet oder weit über dem Topf gilt die Anleitung', () => {
    const codes = (r: Recipe) => validateRecipe(r).errors.map((e) => e.code);
    expect(codes({ ...own, device: undefined })).toContain('fill.exceeded');
    expect(codes({ ...own, servings: 2, sizes: undefined, ingredients: rice(2, 400).ingredients })).toEqual(['fill.exceeded']);
    expect(scaleRecipe({ ...own, sizes: undefined }, 1)).not.toHaveProperty('device');
    const soup: Recipe = { ...recipe({ servings: 2, ingredients: [g('a', 'Tomaten', 1000)], steps: [{ type: 'weigh', ingredient: 'a' }] }), device: 'compact' };
    expect(maxServings(soup)).toBe(3);
  });
  it('nimmt dazwischen die größere Fassung, wenn die kleinere hochgerechnet überläuft', () => {
    const tomatoes = (servings: number, n: number): RecipeSize => ({ servings, ingredients: [g('a', 'Tomaten', n)], steps: [{ type: 'weigh', ingredient: 'a' }] });
    const r: Recipe = { ...recipe(tomatoes(1, 900), [tomatoes(5, 1600)]), device: 'compact' };
    expect(amounts(r, 2)).toEqual({ a: 640 });
    for (let n = 1; n <= maxServings(r); n++) expect(fillMass(r, n), String(n)).toBeLessThanOrEqual(1600);
  });
});

describe('Mehrere Portionsgrößen', () => {
  const r = recipe(steamed(4, 600), [steamed(2, 300), steamed(6, 900, 600)]);

  it('nimmt genau die Fassung, die zur Portionenzahl gehört', () => {
    expect(sizesOf(r)).toEqual([2, 4, 6]);
    expect(amounts(r, 6)).toEqual({ moehren: 900, wasser: 600, butter: 60 });
    expect(scaleRecipe(r, 2)).toEqual(recipe(steamed(2, 300)));
  });

  it('rechnet dazwischen von der nächsten Größe aus, im Zweifel von der größeren', () => {
    expect(sizeFor(r, 1).servings).toBe(2);
    expect(sizeFor(r, 3).servings).toBe(4);
    expect(sizeFor(r, 5).servings).toBe(6);
    expect(amounts(r, 3).moehren).toBe(450);
    expect(sizeFor(r, 3).sizes).toBeUndefined();
  });

  it('prüft die Füllmenge je Fassung', () => {
    expect(fillMass(r, 4)).toBe(1100);
    expect(fillMass(r, 6)).toBe(1500);
  });

  it('prüft jede Fassung wie ein eigenes Rezept', () => {
    expect(validateRecipe(r).errors).toEqual([]);
    const codes = (sizes: unknown) => validateRecipe({ ...r, sizes }).errors.map((e) => [e.code, e.path, e.params.n]);
    expect(codes([steamed(2, 300), { ...steamed(6, 900), steps: [{ type: 'turbo', time_s: 99 }] }])).toEqual([['sizes.invalid', 'sizes[1]', '6']]);
    expect(codes([steamed(6, 2000)])).toEqual([['sizes.invalid', 'sizes[0]', '6']]);
    for (const x of ['viel', [null], [{}], {}]) expect(codes(x)).toHaveLength(1);
  });

  it('bleibt beim Ändern von Titel und Notizen, sonst gilt nur noch die bearbeitete Fassung', () => {
    const e = r as unknown as EditRecipe;
    expect(keepSizes(e, { ...e, title: 'Neu', notes: 'Gut' }).sizes).toBe(e.sizes);
    for (const change of [{ servings: 3 }, { steps: [...e.steps] }, { ingredients: [...e.ingredients] }]) expect(keepSizes(e, { ...e, ...change })).not.toHaveProperty('sizes');
    expect(toEditable({ ...r, servings: 'vier', sizes: [7] })).not.toHaveProperty('sizes');
    expect(rescale({ ...e, servings: 3, sizes: undefined }, 4).ingredients.map((x) => x.amount)).toEqual([450, 500, 30]);
  });
});

describe('Rezeptdaten einer Seite', () => {
  type Row = [name: string, description: string, mode?: string, setting?: object];
  const size = (amount: number, list: [string, number | string, string][], steps: Row[]) => ({
    id: amount, amount, unit: 'servings', instruction: 'egal',
    ingredientGroups: [{ title: '', ingredients: list.map(([title, n, unit]) => ({ title, amount: n, unit })) }],
    steps: steps.map(([name, description, mode = '', s]) => ({ name, description, deviceSetting: { mode, settings: s ? [{ temperature: 0, time: 0, speed: 0, weight: 0, clockwise: true, ...s }] : [] } })),
  });
  const page = (title: string, sizes: object[], shown = '4 Portionen', device = 'MC smart') =>
    `${title.toUpperCase()}\n${device}\n${shown}\nZutaten\n500 g Möhren\nAnweisung\nAlles garen.\n${PAGE_DATA}${JSON.stringify({ title, sizes }, [...PAGE_FIELDS])}`;
  const carrots = (n: number, water = 500) => size(n, [['Möhren', n * 150, 'g'], ['Butter', n * 10, 'g'], ['Salz', '', '']], [
    ['Möhren vorbereiten', `${n * 150} g Möhren schälen und in den Kocheinsatz geben.`, 'scale', { weight: n * 150 }],
    ['Wasser', `Den Mixbehälter mit ${water} g Wasser füllen.`, 'scale', { weight: water }],
    ['Dampfgaren', '', 'steaming', { time: 1200 }],
    ['Wasser weg', 'Den Kocheinsatz herausnehmen und das Wasser aus dem Mixbehälter entfernen.'],
    ['Zurück', 'Die Möhren in den Mixbehälter geben.'],
    ['Butter', `${n * 10} g Butter dazugeben.`, 'scale', { weight: n * 10 }],
    ['Manuelles Kochen', '', 'customized', { temperature: 90, time: 150, speed: 2, clockwise: false }],
    ['Zerkleinern', 'Alles fein zerkleinern.', 'customized', { time: 8, speed: 6 }],
  ]);

  it('liest Gewicht, Zeit, Temperatur, Stufe und Richtung, auch ohne Text daneben', () => {
    const [x, ...more] = importRecipes(page('Möhrenmus', [carrots(4)]));
    expect(more).toEqual([]);
    expect(x!.result.errors).toEqual([]);
    expect(x!.result.recipe).toMatchObject({ title: 'Möhrenmus', servings: 4 });
    expect(x!.result.recipe!.steps).toMatchObject([
      { type: 'weigh', ingredient: 'moehren', where: 'basket' }, { type: 'weigh', ingredient: 'wasser' }, { type: 'steam', time_s: 1200 },
      { type: 'manual', empties: true }, { type: 'manual' }, { type: 'weigh', ingredient: 'butter' },
      { type: 'cook', time_s: 150, temp_c: 90, speed: 2, reverse: true }, { time_s: 8, speed: 6, text: 'Alles fein zerkleinern.' },
    ]);
    expect(x!.result.recipe!.steps[1]).not.toHaveProperty('where');
    expect(x!.result.recipe!.steps[2]).not.toHaveProperty('text');
    expect(x!.notes.map((n) => n.code)).toContain('other_device');
  });

  it('behält alle Portionsgrößen und beginnt mit der auf der Seite gewählten', () => {
    const [x] = importRecipes(page('Möhrenmus', [carrots(4), carrots(2), carrots(6)], '2 Portionen'));
    const r = x!.result.recipe!;
    expect(r.servings).toBe(2);
    expect(sizesOf(r)).toEqual([2, 4, 6]);
    expect(amounts(r, 4)).toMatchObject({ moehren: 600, wasser: 500, butter: 40 });
    expect(x!.notes).toContainEqual({ code: 'sizes', params: { list: '2, 4, 6' } });
  });

  it('sagt, dass die Werte von der Rezeptseite stammen', () => {
    const text = page('Möhrenmus', [carrots(4), carrots(2)]);
    expect(importRecipes(text)[0]!.fromPage).toBe(true);
    expect(importRecipes(`${text}\nQuelle: https://rezepte.example/moehrenmus`)[0]!.fromPage).toBe(true);
    expect(importRecipes(text.replace(/^Pentolino-Daten.*$/m, ''))[0]).not.toHaveProperty('fromPage');
  });

  it('lässt Größen weg, die nicht in den Topf passen, auch wenn das Gegarte erst später zurückkommt', () => {
    // 10 Portionen: 1500 g Möhren kommen nach dem Dampfgaren zurück in den Topf, dazu 100 g Butter.
    const upstairs = JSON.parse(JSON.stringify(carrots(10)).replaceAll('in den Kocheinsatz', 'in den Dampfgaraufsatz')) as object;
    const [x] = importRecipes(page('Möhrenmus', [carrots(4), upstairs], '10 Portionen'));
    expect(sizesOf(x!.result.recipe!)).toEqual([4]);
    expect(x!.notes).toContainEqual({ code: 'sizes_left', params: { list: '10', max: 1500 } });
    const [only] = importRecipes(page('Möhrenmus', [upstairs], '10 Portionen'));
    expect(only!.result.recipe!.servings).toBe(9);
    expect(only!.notes).toContainEqual({ code: 'fill_reduced', params: { from: 10, to: 9, max: 1500 } });
  });

  it('übernimmt beim Compact jede Größe der Seite, bei größeren Geräten rechnet es herunter', () => {
    const rice = (n: number, reis: number): ReturnType<typeof size> => size(n, [['Reis', reis, 'g'], ['Wasser', 1500, 'g']], [
      ['Einsatz', 'Den Kocheinsatz in den Mixbehälter einsetzen.'],
      ['Reis', `${reis} g Reis in den Kocheinsatz geben.`, 'scale', { weight: reis }],
      ['Wasser', '1500 g Wasser in den Mixbehälter gießen.', 'scale', { weight: 1500 }],
      ['Garen', 'Garen.', 'customized', { temperature: 100, time: 900, speed: 1 }],
    ]);
    const read = (device: string, ...sizes: object[]) => importRecipes(`${device}\n${page('Reis', sizes, '2 Portionen')}`)[0]!;
    const own = read('MC compact', rice(2, 200), rice(1, 100));
    expect(own.result.errors).toEqual([]);
    expect(own.notes.map((x) => x.code)).toEqual(['sizes']);
    expect([1, 2].map((n) => amounts(own.result.recipe!, n).wasser)).toEqual([1500, 1500]);
    expect(read('MC compact', rice(2, 200), rice(4, 400)).notes).toContainEqual({ code: 'sizes_left', params: { list: '4', max: 1800 } });
    const big = read('MC smart', rice(4, 400));
    expect(big.result.recipe).toMatchObject({ servings: 3, ingredients: [{ amount: 300 }, { amount: 1200 }] });
    expect(big.result.recipe!.steps).toContainEqual(expect.objectContaining({ text: '1200 g Wasser in den Mixbehälter gießen.' }));
    expect(big.notes).toContainEqual({ code: 'fill_reduced', params: { from: 4, to: 3, max: 1500 } });
  });

  it('legt Vorbereitetes dorthin, wo es der nächste Schritt hinlegt', () => {
    const [x] = importRecipes(page('Gemüse', [size(4, [['Möhren', 600, 'g']], [
      ['Möhren', '600 g Möhren abwiegen, schälen und halbieren.', 'scale', { weight: 600 }],
      ['Aufsatz', 'Die Möhren im tiefen Dampfgaraufsatz verteilen.'],
      ['Wasser', 'Den Mixbehälter mit 1000 g Wasser füllen.', 'scale', { weight: 1000 }],
      ['Dampfgaren', '', 'steaming', { time: 1200 }],
    ])]));
    expect(x!.result.recipe!.steps).toMatchObject([{ ingredient: 'moehren', where: 'steamer' }, { type: 'manual' }, { ingredient: 'wasser' }, { type: 'steam' }]);
  });

  it('kennt die Programme in allen Sprachen der App', () => {
    for (const [lang, title, food, unit, head, steps] of [
      ['en', 'Carrot mash', 'Carrots', 'Servings', 'Ingredients', ['Add 600 g carrots to the mixing bowl.', 'Cook the carrots until soft.']],
      ['fr', 'Purée de carottes', 'Carottes', 'portions', 'Ingrédients', ['Mettre 600 g de carottes dans le bol mixeur.', 'Cuire les carottes.']],
      ['it', 'Purè di carote', 'Carote', 'porzioni', 'Ingredienti', ['Mettere 600 g di carote nel boccale.', 'Cuocere le carote con il burro.']],
      ['es', 'Puré de zanahorias', 'Zanahorias', 'raciones', 'Ingredientes', ['Poner 600 g de zanahorias en el vaso.', 'Cocer las zanahorias con la mantequilla.']],
    ] as const) {
      const data = { title, sizes: [size(4, [[food, 600, 'g']], [['1', steps[0], 'scale', { weight: 600 }], ['2', '', 'turbo', { time: 3 }], ['3', steps[1], 'customized', { temperature: 100, time: 720, speed: 1, clockwise: false }]])] };
      const [x] = importRecipes(`${title}\n4 ${unit}\n${head}\n600 g ${food}\n${PAGE_DATA}${JSON.stringify(data)}`);
      expect(x?.result.recipe, `${lang} ${JSON.stringify(x?.result.errors)}`).toMatchObject({
        lang, servings: 4, steps: [{ type: 'weigh' }, { type: 'turbo', time_s: 3 }, { type: 'cook', time_s: 720, temp_c: 100, speed: 1, reverse: true }],
      });
    }
  });

  it('fällt auf den Text zurück, wenn die Daten nichts taugen oder zu einer anderen Seite gehören', () => {
    const text = 'Möhrensuppe\n4 Portionen\nZutaten\n500 g Möhren\n500 g Wasser\nZubereitung\nMöhren und Wasser in den Mixbehälter geben und 20 Minuten/100 °C/Stufe 1 kochen.';
    const [plain] = importRecipes(text);
    const noProgram = size(4, [['Möhren', 500, 'g']], [['Alles', 'Alles kochen.']]);
    for (const data of ['{', '{}', '{"title":"Möhrensuppe"}', '{"title":"Möhrensuppe","sizes":[null,{},{"amount":4}]}', JSON.stringify({ title: 'Möhrensuppe', sizes: [noProgram] }), JSON.stringify({ title: 'Apfelmus', sizes: [carrots(4)] })]) {
      expect(importRecipes(`${text}\n${PAGE_DATA}${data}`), data.slice(0, 40)).toEqual([plain]);
    }
  });

  it('nimmt die Adresse der Seite mit', () => {
    const [x] = importRecipes(`${page('Möhrenmus', [carrots(4), carrots(2)])}\nQuelle: https://rezepte.example/moehrenmus`);
    expect(x!.result.recipe).toMatchObject({ source: 'https://rezepte.example/moehrenmus', sizes: [{ servings: 2 }] });
  });
});
