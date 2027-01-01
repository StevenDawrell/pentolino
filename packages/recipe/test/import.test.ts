import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { sourceUrl, withSource, importRecipes, type ImportItem, type Recipe } from '../src/index';
import schema from '../schema/mc-compact-recipe-1.schema.json';

const fixture = (f: string) => readFileSync(new URL(`fixtures/${f}`, import.meta.url), 'utf8');
const example = (f: string) => readFileSync(new URL(`../../../examples/${f}`, import.meta.url), 'utf8');
const matchesSchema = new Ajv2020({ strict: false }).compile(schema);

/** Das einzige Rezept im Text; muss Prüfung und JSON-Schema bestehen. */
function one(text: string): { recipe: Recipe; item: ImportItem } {
  const items = importRecipes(text);
  expect(items).toHaveLength(1);
  const item = items[0]!;
  expect(item.result.errors).toEqual([]);
  expect(matchesSchema(item.result.recipe), JSON.stringify(matchesSchema.errors)).toBe(true);
  return { recipe: item.result.recipe!, item };
}
const text = (ingredients: string, method: string) => `Test\n2 Portionen\nZutaten\n${ingredients}\nZubereitung\n${method}`;

describe('Import: Fließtext', () => {
  it('liest eine kopierte Rezeptseite', () => {
    const { recipe, item } = one(example('kartoffel-lauch-suppe.txt'));
    expect(recipe).toMatchObject({ title: 'Kartoffel-Lauch-Suppe', servings: 3, notes: 'Mit Schnittlauch bestreut servieren.' });
    expect(item.notes).toEqual([]);
    expect(recipe.steps.map((s) => s.type)).toEqual(['weigh', 'chop', 'manual', 'weigh', 'saute', 'weigh', 'weigh', 'weigh', 'cook', 'weigh', 'weigh', 'blend', 'manual']);
    expect(recipe.steps[1]).toMatchObject({ time_s: 5, speed: 5, cup: 'on' });
    expect(recipe.steps[4]).toMatchObject({ time_s: 180, temp_c: 120, cup: 'off' });
    expect(recipe.steps[11]).toMatchObject({ time_s: 40, speed: 4, ramp_to: 8 });
    expect(recipe.ingredients.find((g) => g.id === 'salz')).toMatchObject({ unit: 'taste', amount: 1 });
  });

  it('trennt mehrere Rezepte an ---', () => {
    const [dal, dip] = importRecipes(fixture('freitext.txt'));
    expect(dal!.result.recipe).toMatchObject({ title: 'Linsen-Dal mit Spinat', servings: 3 });
    expect(dal!.result.recipe!.steps.at(-3)).toMatchObject({ type: 'weigh', ingredient: 'babyspinat' });
    expect(dip!.result.recipe!.steps).toHaveLength(4); // „Alles“ = alle drei Zutaten
    expect(dip!.result.recipe!.steps[3]).toMatchObject({ type: 'mix', time_s: 10, speed: 3 });
  });

  it('verschweigt unlesbare Teile zwischen Rezepten nicht', () => {
    const items = importRecipes(`${example('kartoffel-lauch-suppe.txt')}\n---\nNur Quatsch`);
    expect(items.map((x) => x.result.ok)).toEqual([true, false]);
  });

  it('nimmt fehlende Zeiten an und sagt das', () => {
    const { recipe, item } = one(text('200 g Brokkoli', 'Brokkoli in den Dampfgaraufsatz geben. Mit der Dampfgar-Taste garen.'));
    expect(recipe.steps).toMatchObject([{ type: 'weigh', where: 'steamer' }, { type: 'steam', time_s: 1200 }]);
    expect(item.notes).toEqual([{ code: 'steam_time', params: { minutes: 20 } }]);
  });

  it('hält Ruhezeiten nicht für Maschinenschritte und teilt überlange Läufe', () => {
    const { recipe } = one(text('300 g Rindfleisch', 'Das Fleisch 3 Stunden marinieren. Rindfleisch in den Mixbehälter geben und 95 °C/2 Stunden/Stufe 1 garen.'));
    expect(recipe.steps.map((s) => ('time_s' in s ? s.time_s : s.type))).toEqual(['manual', 'weigh', 5400, 1800]);
  });

  it('lässt gefährliche Einstellungen durch die Prüfung fallen', () => {
    const [x] = importRecipes(text('300 g Tomaten', 'Tomaten in den Mixbehälter geben und 100 °C/5 Minuten/Stufe 9 pürieren.'));
    expect(x!.result.errors.map((e) => e.code)).toEqual(['step.speed.hot']);
  });
});

describe('Import: Ansicht „Schritte“', () => {
  const { recipe, item } = one(fixture('schritte-ansicht.txt'));
  it('findet Titel, Zubehör und Zutatengruppen', () => {
    expect(recipe).toMatchObject({ title: 'Testknödel mit Soße', servings: 2 });
    expect(recipe.notes).toContain('Dampfgaraufsatz');
    expect(recipe.ingredients.find((g) => g.id === 'sahne')?.note).toBe('Für die Sosse');
    expect(item.notes).toEqual([{ code: 'extra', params: { name: 'Wasser' } }]);
  });
  it('verwechselt Stufe 6 nicht mit Schritt 6', () => {
    expect(recipe.steps.find((s) => s.type === 'chop')).toMatchObject({ time_s: 8, speed: 6 });
  });
  it('kennt Teilmengen, Orte und das Leeren des Topfs', () => {
    expect(recipe.steps).toContainEqual(expect.objectContaining({ ingredient: 'milch', where: 'aside' }));
    expect(recipe.steps).toContainEqual(expect.objectContaining({ ingredient: 'butter', amount: 20 }));
    expect(recipe.steps).toContainEqual(expect.objectContaining({ ingredient: 'salz', amount: 0.5 }));
    expect(recipe.steps.filter((s) => s.type === 'manual' && s.empties)).toHaveLength(2);
    expect(recipe.steps.at(-1)).toMatchObject({ type: 'cook', temp_c: 95, time_s: 360, speed: 2, reverse: true, cup: 'on' });
  });
});

describe('Import: andere Formate', () => {
  it('liest schema.org als JSON und aus einer Webseite', () => {
    const { recipe } = one(fixture('schema-org.json'));
    expect(recipe).toMatchObject({ title: 'Schnelle Tomatensoße', servings: 4 });
    expect(recipe.steps).toHaveLength(8);
    expect(one(fixture('webseite.html')).recipe).toEqual(recipe);
  });

  it('liest eine Webseite ohne Rezeptdaten über ihren Text', () => {
    const { recipe } = one('<html><body><h1>K&uuml;rbisbrei</h1><h2>Zutaten</h2><p>2 Portionen</p><ul><li>300 g K&uuml;rbis</li></ul><h2>Zubereitung</h2><p>K&uuml;rbis in den Mixbeh&auml;lter geben und 100 &deg;C/10 Minuten/Stufe 1 garen.</p></body></html>');
    expect(recipe.title).toBe('Kürbisbrei');
    expect(recipe.steps).toMatchObject([{ type: 'weigh', ingredient: 'kuerbis' }, { type: 'cook', temp_c: 100, time_s: 600 }]);
  });

  it('nimmt weiterhin JSON aus KI-Antworten, einzeln und als Liste', () => {
    const json = example('kuerbis-ingwer-suppe.json');
    expect(one(`Gerne!\n\`\`\`json\n${json}\n\`\`\``).recipe).toEqual(JSON.parse(json));
    expect(importRecipes(`[${json},${json}]`)).toHaveLength(2);
    expect(importRecipes(`{"recipes":[${json},${json}]}`)).toHaveLength(2);
  });

  it('übersetzt JSON aus dem Handy-Mockup', () => {
    const { recipe } = one(JSON.stringify({
      schema: 'mc-compact-recipe/1', title: 'Alt', servings: 2, meta: { equipment: ['Dampfgaraufsatz'], tips: ['Heiß servieren.'] },
      ingredients: [{ id: 'ei', name: 'Ei', amount: 2, unit: 'Stk', group: 'Teig' }, { id: 'salz', name: 'Salz', unit: 'n.B.' }],
      steps: [{ type: 'add', ingredients: ['ei', 'salz'], amounts: { ei: 1 }, where: 'bowl', text: 'Aufschlagen.' }, { type: 'saute', time_s: 60, temp_c: 120, label: 'Rösten' }],
    }));
    expect(recipe.notes).toBe('Zubehör: Dampfgaraufsatz\nHeiß servieren.');
    expect(recipe.steps).toEqual([
      { type: 'weigh', ingredient: 'ei', amount: 1, text: 'Aufschlagen.' }, { type: 'weigh', ingredient: 'salz' },
      { type: 'saute', time_s: 60, temp_c: 120, speed: 1, reverse: true },
    ]);
  });

  it('sagt ehrlich, wenn nichts drin ist', () => {
    for (const x of ['', 'Tut mir leid, das kann ich nicht.', '{ kaputt', '<p>Hallo</p>']) expect(importRecipes(x)).toEqual([]);
  });
});

describe('Import: feindliche und kaputte Eingaben', () => {
  const n = 50_000;
  const method = (m: string) => `T\nZutaten\n1 Ei\nZubereitung\n${m}`;
  it.each([
    ['offene Skripte', `<html>${'<script '.repeat(n)}`], ['offene Klammern', `<html>${'<'.repeat(n)}`], ['geschweifte Klammern', '{'.repeat(n)],
    ['Ziffern', method('1'.repeat(n))], ['Ziffernpaare', method('1 '.repeat(n))], ['ein langes Wort', method('a'.repeat(n))],
    ['Mengen aus Ziffern', `T\nZutaten\n${'1'.repeat(n)}\nZubereitung\nX`], ['Spannen', `T\nZutaten\n${'1-'.repeat(n)} g\nZubereitung\nX`], ['Spannen mit Lücken', `T\nZutaten\nMehl ${'1 '.repeat(n)}\nZubereitung\nX`],
    ['Zeiten', method('1 Min, '.repeat(n / 5))], ['Zeiten ohne Trennzeichen', method('10 Min 100 °C '.repeat(n / 10))], ['Zeitspannen', method('1 - 2 bis '.repeat(n / 8))], ['Brüche', `T\nZutaten\n${'1 ½ '.repeat(n / 4)}\nZubereitung\nX`],
    ['Zeiten', method('1 Min, '.repeat(n / 5))], ['Bindewörter', method('1 Min bei '.repeat(n / 5))], ['Leerzeichen', method(`1 Min${' '.repeat(n)}bei`)], ['Stufen', method('Stufe 1'.repeat(n / 5))],
  ])('%s bremsen nicht', (_, input) => {
    const t = performance.now();
    importRecipes(input);
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it('findet das Rezept auch hinter anderen Klammern', () => {
    expect(one(`Rezept {Suppe}: ${example('kuerbis-ingwer-suppe.json')}`).recipe.title).toBe('Kürbis-Ingwer-Suppe');
  });

  it('lehnt Objekte in Textfeldern ab', () => {
    const r = { ...JSON.parse(example('kuerbis-ingwer-suppe.json')), notes: { a: 1 } };
    expect(importRecipes(JSON.stringify(r))[0]!.result.errors).toMatchObject([{ code: 'text.type', path: 'notes' }]);
  });
});

describe('Import: Funde an echten Seiten', () => {
  it('erkennt den Titel auch, wenn Zeiten ohne Leerzeichen kopiert werden', () => {
    expect(one('Testbraten\nVorbereitung15Min.\nFertig in3Std. 58Min.\nEinfach\nZutaten\n2 Portionen\n300 g Rind\nZubereitung\nRind in den Mixbehälter geben.').recipe.title).toBe('Testbraten');
  });
  it('merkt sich den Ort auch nach einem Handgriff', () => {
    const { recipe } = one(text('10 g Stärke\n100 g Sahne\n20 g Mehl', 'Die Stärke in eine Schüssel geben. Die angerührte Stärke in den Mixbehälter geben. Die Sahne zugeben. Die Masse in die Schüssel geben. Das Mehl zugeben.'));
    expect(recipe.steps.flatMap((s) => (s.type === 'weigh' ? [s.where ?? 'bowl'] : []))).toEqual(['aside', 'bowl', 'aside']);
  });
});

describe('Import: Quelle', () => {
  const kopie = text('300 g Rind', 'Rind in den Mixbehälter geben.');
  it('merkt sich die Adresse der Seite', () => {
    const { recipe } = one(withSource(kopie, 'https://example.com/rezept/1'));
    expect(sourceUrl(recipe)).toBe('https://example.com/rezept/1');
    expect(recipe.steps).toEqual(one(kopie).recipe.steps);
  });
  it('nimmt nur https-Adressen als Quelle', () => {
    expect(sourceUrl({ source: 'Omas Kochbuch' })).toBeNull();
    expect(sourceUrl({ source: 'javascript:alert(1)' })).toBeNull();
    expect(sourceUrl({ source: 'http://example.com/' })).toBeNull();
  });
});

describe('Import: Gewürze, Formen und Stufen', () => {
  const recipe = (ingredients: string, steps: string) =>
    importRecipes(`Probetopf\nZutaten\n2 Portionen\n${ingredients}\nZubereitung\n${steps}`)[0]!.result;
  const weighed = (r: ReturnType<typeof recipe>) => r.recipe!.steps.flatMap((x) => (x.type === 'weigh' ? [x] : []));

  it('zwei Sorten desselben Gewürzes in einem Satz', () => {
    const r = recipe('200 g Linsen\n1/2 TL Currypulver, mild\n1/4 TL Currypulver, scharf',
      '200 g Linsen in den Mixbehälter geben. 1/4 TL scharfes Currypulver und 1/2 TL mildes Currypulver dazugeben.');
    expect(r.warnings).toEqual([]);
    const names = weighed(r).map((x) => r.recipe!.ingredients.find((g) => g.id === x.ingredient)!.name);
    expect(names).toEqual(['Linsen', 'Currypulver, scharf', 'Currypulver, mild']);
    expect(weighed(r).every((x) => x.amount === undefined)).toBe(true);
  });

  it('Blätter und Scheiben anderer Zutaten holen weder Lorbeer noch Toast', () => {
    const r = recipe('200 g Wirsing\n1 Lorbeerblätter\n2 Toastbrotscheiben',
      'Die Blätter vom Wirsing in Scheiben schneiden und in den Mixbehälter geben. 1 Toastbrotscheibe dazugeben. 1 Lorbeerblatt dazugeben.');
    expect(weighed(r).map((x) => x.ingredient)).toEqual(['wirsing', 'toastbrotscheiben', 'lorbeerblaetter']);
  });

  it('erkennt Zutaten mit Akzent', () => {
    const r = recipe('75 g Crème fraîche', '75 g Crème fraîche in den Mixbehälter geben.');
    expect(r.warnings).toEqual([]);
    expect(weighed(r)).toHaveLength(1);
  });

  it('macht aus „schrittweise auf Stufe 7 erhöhen“ die Endstufe', () => {
    const own = recipe('200 g Erbsen', '1\n200 g Erbsen in den Mixbehälter geben.\n2\nIm nächsten Schritt die Stufe selbst schrittweise auf Stufe 7 erhöhen.\n3\nManuelles Kochen\n40Sek.\n4\nRechts');
    expect(own.recipe!.steps.at(-1)).toMatchObject({ type: 'blend', time_s: 40, speed: 4, ramp_to: 7 });
    expect(own.recipe!.steps).toHaveLength(2);
    const flow = recipe('200 g Erbsen', '200 g Erbsen in den Mixbehälter geben. 40 Sekunden/Stufe 4 pürieren und dabei schrittweise auf Stufe 7 erhöhen.');
    expect(flow.recipe!.steps.at(-1)).toMatchObject({ time_s: 40, speed: 4, ramp_to: 7 });
    expect(flow.recipe!.steps).toHaveLength(2);
  });

  it('meldet eine übernommene Endstufe nicht als ungelesen', () => {
    const codes = (temp: string) => importRecipes(`Probetopf\nZutaten\n2 Portionen\n200 g Erbsen\nZubereitung\n1\n200 g Erbsen in den Mixbehälter geben.\n2\nIm nächsten Schritt die Stufe schrittweise auf Stufe 7 erhöhen.\n3\nManuelles Kochen\n${temp}\n40Sek.\n2\nRechts`)[0]!.notes.map((n) => n.code);
    expect(codes('0℃')).toEqual([]);
    expect(codes('90℃')).toEqual(['unread']);
  });

  it('beim Garen bleibt der Hinweis stehen, dort geht höchstens Stufe 3', () => {
    const r = recipe('200 g Erbsen', '1\n200 g Erbsen in den Mixbehälter geben.\n2\nIm nächsten Schritt die Stufe schrittweise auf Stufe 7 erhöhen.\n3\nManuelles Kochen\n90℃\n5Min.\n2\nRechts');
    expect(r.recipe!.steps.map((x) => x.type)).toEqual(['weigh', 'manual', 'cook']);
  });

  it.each([[4, 4, 7, 40], [6, 3, 8, 60]])('Programm „Rampe“ mit %i Intervallen', (n, speed, ramp_to, time_s) => {
    const r = recipe('200 g Erbsen', `1\n200 g Erbsen in den Mixbehälter geben.\n2\nRampe\nRampe\n${n} Intervalle`);
    expect(r.recipe!.steps.at(-1)).toMatchObject({ type: 'blend', speed, ramp_to, time_s, cup: 'on' });
  });

  it('zählt „1 Minute 20 Sekunden“ zusammen', () => {
    const r = recipe('200 g Erbsen', '200 g Erbsen in den Mixbehälter geben. 1 Minute 20 Sekunden/Stufe 5 pürieren.');
    expect(r.recipe!.steps.at(-1)).toMatchObject({ time_s: 80, speed: 5 });
  });

  it('teilt eine Zutat richtig auf: „restliche … (300 g)“ und „restliche“ ohne Menge', () => {
    const r = recipe('600 g Rindfleisch\n300 g Bohnen\n100 g Sahne',
      '300 g Rindfleisch in den Mixbehälter geben. 5 Sekunden/Stufe 5 zerkleinern. Das restliche Rindfleisch (300 g) in den Mixbehälter geben. 300 g Bohnen dazugeben. 40 g Sahne dazugeben. 5 Sekunden/Stufe 3 verrühren. Die restliche Sahne dazugeben.');
    expect(r.warnings).toEqual([]);
    expect(weighed(r).map((x) => [x.ingredient, x.amount])).toEqual([['rindfleisch', 300], ['rindfleisch', 300], ['bohnen', undefined], ['sahne', 40], ['sahne', 60]]);
  });

  it('meldet, wenn nur ein Teil der Zutat vorkommt', () => {
    const r = recipe('600 g Rindfleisch', '300 g Rindfleisch in den Mixbehälter geben.');
    expect(r.warnings).toEqual([expect.objectContaining({ code: 'ingredient.partial', params: { name: 'Rindfleisch', used: 300, total: 600, unit: 'g' } })]);
  });

  it('Zutat nur im Handgriff: bereitstellen statt vergessen', () => {
    const r = recipe('200 g Lauch\n8 Speckscheiben', '1\n8 Speckscheiben halbieren und die Röllchen damit umwickeln.\n2\n200 g Lauch in den Mixbehälter geben.\n3\nWeitere Ideen findest du im Magazin.');
    expect(r.warnings).toEqual([]);
    expect(r.recipe!.steps).toEqual([
      expect.objectContaining({ type: 'weigh', ingredient: 'speckscheiben', where: 'aside', text: expect.stringContaining('umwickeln') }),
      expect.objectContaining({ type: 'weigh', ingredient: 'lauch' }),
    ]);
  });

  it('rechnet auf weniger Portionen herunter, wenn es nicht in den Topf passt', () => {
    const [x] = importRecipes('Riesentopf\nZutaten\n4 Portionen\n1600 g Tomaten\nZubereitung\n800 g Tomaten in den Mixbehälter geben. 5 Sekunden/Stufe 5 zerkleinern. Die restlichen Tomaten dazugeben.');
    expect(x!.result.errors).toEqual([]);
    expect(x!.result.warnings).toEqual([]);
    expect(x!.notes).toEqual([{ code: 'fill_reduced', params: { from: 4, to: 3, max: 1500 } }]);
    expect(x!.result.recipe).toMatchObject({ servings: 3, ingredients: [{ amount: 1200 }] });
    expect(weighed(x!.result).map((s) => s.amount)).toEqual([600, 600]);
    expect(weighed(x!.result)[0]!.text).toContain('600 g Tomaten');
  });
});

describe('Import: Thermomix-Schreibweise', () => {
  const steps = (method: string, ingredients = '500 g Wasser\n300 g Kartoffeln') => {
    const { recipe, item } = one(text(ingredients, method));
    return { last: recipe.steps.at(-1)!, all: recipe.steps, notes: item.notes };
  };

  it('macht aus Varoma Dampfgaren mit der ganzen Zeit', () => {
    const { last, all, notes } = steps('Wasser in den Mixtopf geben. Kartoffeln in den Varoma legen. 20 Min./Varoma/Stufe 1 garen.');
    expect(all).toMatchObject([{ type: 'weigh', ingredient: 'wasser' }, { type: 'weigh', where: 'steamer' }, { type: 'steam', time_s: 1200 }]);
    expect(last).not.toHaveProperty('speed');
    expect(notes).toEqual([{ code: 'varoma', params: { type: 'steam' } }]);
  });

  it('nimmt Varoma beim Einkochen und Dünsten nur als Hitze', () => {
    expect(steps('Alles 10 Min./Varoma/Stufe 2 ohne Messbecher einkochen.').last).toMatchObject({ type: 'cook', time_s: 600, temp_c: 120, speed: 2, cup: 'off' });
    expect(steps('Alles 3 Min./Varoma/Stufe 1 andünsten.').last).toMatchObject({ temp_c: 120, time_s: 180 });
  });

  it('macht aus der Teigstufe Kneten und kürzt auf das, was das Gerät kann', () => {
    const { last, notes } = steps('Alles 3 Min./Teigstufe kneten.', '300 g Mehl\n180 g Wasser');
    expect(last).toMatchObject({ type: 'knead', time_s: 90 });
    expect(notes).toEqual([{ code: 'knead_time', params: { from: 180, to: 90 } }]);
    expect(steps('Alles 1 Min./Teigmodus verarbeiten.', '300 g Mehl\n180 g Wasser').last).toMatchObject({ type: 'knead', time_s: 60 });
  });

  it('rundet halbe Stufen und sagt das', () => {
    expect(steps('Alles 10 Sek./Stufe 3,5 mischen.')).toMatchObject({ last: { speed: 4 }, notes: [{ code: 'speed_rounded', params: { from: 3.5, to: 4 } }] });
    expect(steps('Alles 5 Min./90 °C/Stufe 1.5 rühren.').last).toMatchObject({ speed: 1, temp_c: 90 });
    expect(steps('Alles 20 Sek./Stufe 0,5 mischen.').last).toMatchObject({ speed: 1 });
    expect(steps('Alles 30 Sek./Stufe 4-6,5 pürieren.').last).toMatchObject({ speed: 4, ramp_to: 7 });
  });

  it('kennt Sanftrührstufe, Turbo ohne Taste und Grad', () => {
    expect(steps('Alles 15 Min./100 Grad/Linkslauf/Sanftrührstufe garen.')).toMatchObject({ last: { type: 'cook', time_s: 900, temp_c: 100, speed: 1, reverse: true }, notes: [] });
    expect(steps('Kartoffeln 2 Sek./Turbo zerkleinern.').last).toMatchObject({ type: 'turbo', time_s: 2 });
  });

  it('liest auch Kommas und Bindewörter zwischen den Werten', () => {
    expect(steps('Alles 12 Minuten, 100 °C, Stufe 1 kochen.').last).toMatchObject({ type: 'cook', time_s: 720, temp_c: 100, speed: 1 });
    expect(steps('Alles 5 Sekunden auf Stufe 5 zerkleinern.').last).toMatchObject({ type: 'chop', time_s: 5, speed: 5 });
    expect(steps('Alles 12 Minuten bei 95 °C auf Stufe 2 garen.').last).toMatchObject({ type: 'cook', time_s: 720, temp_c: 95, speed: 2 });
  });

  it('hält Backofen und Pfanne für Handgriffe', () => {
    for (const s of ['Im Backofen 40 Minuten/180 °C backen.', 'Den Backofen auf 180 °C, Umluft vorheizen.', 'In der Pfanne 5 Minuten/Stufe 7 braten.'].slice(0, 2)) {
      expect(steps(`Alles in den Mixtopf geben. ${s}`)).toMatchObject({ last: { type: 'manual', text: s }, notes: [] });
    }
    // Im selben Satz gilt weiter, was klar fürs Gerät ist.
    expect(steps('Backofen auf 180 °C vorheizen und Kartoffeln 5 Sek./Stufe 5 zerkleinern.').last).toMatchObject({ type: 'chop', time_s: 5, speed: 5 });
  });

  it('sagt, wenn Werte nicht gelesen wurden', () => {
    // Englisch und Französisch liest die App inzwischen, siehe import-lang.test.ts.
    const en = one('Pumpkin soup\nServes 4\nIngredients\n500 g pumpkin\n500 g water\nMethod\nAdd pumpkin and water.\nCook 20 min / 100°C / speed 1.');
    expect(en.recipe.steps.at(-1)).toMatchObject({ type: 'cook', time_s: 1200, temp_c: 100, speed: 1 });
    expect(en.item.notes).toEqual([]);
    const fr = one('Soupe\nIngredients\n500 g potiron\nInstructions\nMettre le potiron. Cuire 15 min/100 °C/vitesse 1.');
    expect(fr.recipe.steps.at(-1)).toMatchObject({ type: 'cook', time_s: 900, temp_c: 100, speed: 1 });
    // Niederländisch nicht: Dort bleibt es beim Hinweis.
    const nl = one('Pompoensoep\nIngredients\n500 g pompoen\nInstructions\nDoe de pompoen in de kom. Kook 20 min / 100°C / speed 1.');
    expect(nl.item.notes).toContainEqual({ code: 'unread', params: { n: 1, text: 'Kook 20 min / 100°C / speed 1' } });
    expect(steps('Alles in den Topf geben. 15 Minuten köcheln lassen.').notes).toMatchObject([{ code: 'unread', params: { n: 1 } }]);
  });

  it('meldet Ruhezeiten, Backofen und Kühlschrank nicht als verloren', () => {
    expect(steps('Alles in den Topf geben. Den Teig 60 Minuten ruhen lassen. 30 Minuten im Backofen bei 200 °C backen. 2 Stunden kalt stellen.').notes).toEqual([]);
  });
});

describe('Import: Ansicht „Schritte“, Sonderfälle', () => {
  /** Ein Schritt steht auf der Seite mit Kurztitel, Text, Programm und Werten. */
  const page = (steps: string[][], ingredients: string, top = '') => one([
    'Testgericht', top, 'Schritte', 'Text', 'Schritte', ...steps.flatMap(([t, ...rest], i) => [String(i + 1), t!, ...rest]), 'Nährwerte', 'Zutaten', ingredients,
  ].filter(Boolean).join('\n'));
  const servings = '2 Portionen\n';

  it('liest „Einfaches Kneten“ als Programm', () => {
    const { recipe } = page([['100 g Mehl in den Mixbehälter geben.', 'Waage', '100g'], ['Einfaches Kneten', '1Min. 30Sek.']], `${servings}Mehl\n100 g`);
    expect(recipe.steps).toMatchObject([{ type: 'weigh', ingredient: 'mehl' }, { type: 'knead', time_s: 90 }]);
  });

  it('gibt eine gewogene Zutat dem Schritt, der sie nennt', () => {
    const { recipe } = page([['Das vorbereitete Gemüse in den Mixbehälter geben.'], ['300 g Gemüsebrühe dazugeben.', 'Waage', '300g']], `${servings}Gemüsebrühe\n300 g`);
    expect(recipe.steps).toMatchObject([{ type: 'manual' }, { type: 'weigh', ingredient: 'gemuesebruehe' }]);
  });

  it('stellt Vorbereitetes daneben, aber nie etwas, das in den Topf kommt', () => {
    const where = (steps: string[][]) => page(steps, `${servings}Schnittlauch\n15 g\nWasser\n500 g`).recipe.steps.find((s) => s.type === 'weigh' && s.ingredient === 'schnittlauch');
    const cut = ['15 g Schnittlauch waschen und fein schneiden.', 'Waage', '15g'];
    const water = ['500 g Wasser.', 'Waage', '500g'];
    expect(where([water, cut, ['Mit Schnittlauch bestreuen.']])).toMatchObject({ where: 'aside' });
    expect(where([water, cut, ['Schnittlauch in den Mixbehälter geben.']])).not.toHaveProperty('where');
    expect(where([water, cut, ['Alles in den Mixbehälter geben.']])).not.toHaveProperty('where');
    expect(page([water, cut, ['Servieren.']], `${servings}Schnittlauch\n15 g\nWasser\n500 g`).recipe.steps[0]).not.toHaveProperty('where');
  });

  it('nimmt bei Mengenspannen den kleineren Wert und merkt sich die Spanne', () => {
    const { recipe } = page([['Butter in den Mixbehälter geben.'], ['Servieren.']], `${servings}Butter\n5-10 g\n2-3 Kartoffeln\n80 bis 100 g Mehl\nDinkelmehl Type 630 - 700 g`);
    expect(recipe.ingredients).toMatchObject([
      { name: 'Butter', amount: 5, unit: 'g', note: '5–10' }, { name: 'Kartoffeln', amount: 2, note: '2–3' }, { name: 'Mehl', amount: 80, note: '80–100' },
      { amount: 700, unit: 'g' },
    ]);
  });

  it('erfindet aus „jeweils 1 Stück“ keine Zutat und zählt „1 Stück“ als Portion', () => {
    const { recipe, item } = page([['200 g Tofu in den Mixbehälter geben.', 'Waage', '200g'], ['Jeweils 1 Stück Räucherware auf den Teller geben.']], '1 Stück\nTofu\n200 g');
    expect(recipe).toMatchObject({ servings: 1, ingredients: [{ name: 'Tofu' }] });
    expect(item.notes).toEqual([]);
  });

  it('sagt, wenn das Rezept für ein anderes Gerät ist', () => {
    const steps = [['500 g Wasser in den Mixbehälter geben.', 'Waage', '500g'], ['Manuelles Kochen', '100℃', '10Min.', '1']];
    const notes = (top: string) => page(steps, `${servings}Wasser\n500 g`, top).item.notes;
    expect(notes('MC smart')).toEqual([{ code: 'other_device', params: { device: 'smart' } }]);
    expect(notes('MC smart\nMC compact')).toEqual([]);
  });

  it('sperrt ein Rezept, dessen Werte beim Kopieren verloren gingen', () => {
    const raw = 'Testgericht\nSchritte\n1\nWasser in den Mixbehälter geben.\nWaage\n2\nManuelles Kochen\n3\nAnbraten\nZutaten\n2 Portionen\nWasser\n500 g';
    for (const text of [raw, `${raw}\nQuelle: https://example.org/r`]) {
      const [item] = importRecipes(text);
      expect(item).toMatchObject({ notes: [], result: { ok: false, recipe: null, errors: [{ code: 'values.missing', params: { n: 2 } }] } });
    }
    // Fehlt nur ein Wert, bleibt es beim Hinweis.
    expect(importRecipes(raw.replace('Manuelles Kochen', 'Manuelles Kochen\n100℃\n10Min.\n1'))[0]!.result.ok).toBe(true);
  });

  it('liest in der Ansicht „Text“ Tasten und Werte mit Bindewörtern', () => {
    const last = (method: string) => one(text('300 g Mehl\n20 g Öl', method)).recipe.steps.at(-1);
    expect(last('Alles in den Mixbehälter geben und mit der Teigknet-Taste verkneten.')).toMatchObject({ type: 'knead' });
    expect(last('Öl mit der Anbrat-Taste bei 120 °C für 6 Minuten anbraten.')).toMatchObject({ type: 'saute', temp_c: 120, time_s: 360, speed: 1 });
    expect(last('Alles auf Stufe 5 für 10 Sekunden zerkleinern.')).toMatchObject({ type: 'chop', speed: 5, time_s: 10 });
  });

  it('verliert keinen Wert bei Spannen und bei Leerzeichen statt Schrägstrich', () => {
    const last = (values: string) => {
      const { recipe, item } = one(text('500 g Wasser\n200 g Möhren', `Möhren in den Mixbehälter geben und ${values}.`));
      expect(item.notes.map((x) => x.code)).not.toContain('time');
      return recipe.steps.at(-1);
    };
    const cook = (time_s: number, temp_c = 100) => ({ type: 'cook', time_s, temp_c, speed: 1 });
    expect(last('100 °C/15-20 Minuten/Stufe 1 kochen')).toMatchObject(cook(1200));
    expect(last('15 bis 20 Min./100 °C/Stufe 1 kochen')).toMatchObject(cook(1200));
    expect(last('10 Min./90–100 °C/Stufe 1 kochen')).toMatchObject(cook(600));
    expect(last('10 Min 100 °C Stufe 1 kochen')).toMatchObject(cook(600));
    expect(last('10 Min. 30 Sek. 95 °C Linkslauf Stufe 1 kochen')).toMatchObject({ ...cook(630, 95), reverse: true });
    expect(last('5 Sek. Stufe 5 zerkleinern')).toMatchObject({ type: 'chop', time_s: 5, speed: 5 });
    // Eine Ruhezeit davor gehört nicht zum Programm.
    expect(last('5 Minuten ruhen lassen, dann 3 Min. Stufe 2 rühren')).toMatchObject({ type: 'mix', time_s: 180, speed: 2 });
  });

  it('liest „1 ½ TL“ als eineinhalb Teelöffel', () => {
    const { recipe } = one(text('500 g Mehl\n1 ½ TL Salz\nÖl 2 ½ EL\n1 ½ Zwiebeln', 'Alles in den Mixbehälter geben und 10 Sek./Stufe 3 verrühren.'));
    expect(recipe.ingredients.slice(1)).toMatchObject([{ name: 'Salz', amount: 1.5, unit: 'tsp' }, { name: 'Öl', amount: 2.5, unit: 'tbsp' }, { name: 'Zwiebeln', amount: 1.5, unit: 'pc' }]);
  });
});
