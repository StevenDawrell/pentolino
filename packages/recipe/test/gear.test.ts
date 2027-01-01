import { describe, expect, it } from 'vitest';
import { handles, setupBefore, withGear, type Recipe, type Step } from '../src';

const short = (t: string) => handles(t).map((h) => `${h.on ? '+' : '-'}${h.part}`).join(' ');
const manual = (text: string, more: object = {}): Step => ({ type: 'manual', text, ...more });
const weigh = (where?: 'basket' | 'steamer' | 'aside'): Step => ({ type: 'weigh', ingredient: 'a', ...(where && { where }) });
const before = (steps: Step[], i = steps.length) => { const s = setupBefore(steps, i); return [...s.gear].join(' ') + (s.cup ? '' : ' ohne Becher'); };

describe('Handgriffe im Text', () => {
  it.each([
    ['Den Kocheinsatz in den Mixbehälter einsetzen.', '+basket'],
    ['Setze den Kocheinsatz in den Topf ein.', '+basket'],
    ['Den Kocheinsatz herausnehmen und das Wasser aus dem Mixbehälter entfernen.', '-basket'],
    ['Mit dem Spatel den Kocheinsatz herausheben.', '-basket'],
    ['Nimm den Kocheinsatz heraus und stelle ihn beiseite.', '-basket'],
    ['Die Kartoffeln in den Kocheinsatz geben und diesen in den Mixbehälter einsetzen.', '+basket'],
    ['Setze den Rühraufsatz auf die Messer des Mixbehälters.', '+whisk'],
    ['Rühraufsatz entfernen, Kocheinsatz einhängen und Deckel aufsetzen.', '-whisk +basket +lid'],
    ['Den Kocheinsatz und den Deckel aufsetzen.', '+basket +lid'],
    ['Deckel mitsamt Messbecher aufsetzen.', '+lid'],
    ['Den Topf mit dem Deckel verschließen.', '+lid'],
    ['Den Messbecher für die nächsten Schritte entfernen.', '-cup'],
    ['Den Messbecher wieder einsetzten.', '+cup'],
    ['Den flachen Dampfgareinsatz in den tiefen Dampfgaraufsatz einhängen, auf den Mixbehälter aufsetzen und verschließen.', '+steamer'],
    ['Put the lid on and lock it.', '+lid'],
    ['Insert the cooking basket into the bowl.', '+basket'],
    ['Remove the lid and the basket.', '-lid -basket'],
    ['Retire le panier de cuisson et réserve.', '-basket'],
    ['Inserisci il cestello di cottura nella ciotola.', '+basket'],
    ['Saca el cestillo y retira la mariposa.', '-basket -whisk'],
  ])('%s', (text, want) => expect(short(text)).toBe(want));

  it.each([
    '100 g Reis in den Kocheinsatz geben.', 'Die Kartoffeln im tiefen Dampfgaraufsatz verteilen.', 'Den Reis aus dem Kocheinsatz nehmen.',
    'Anstelle des Messbechers Gareinsatz als Spritzschutz auf den Mixtopfdeckel stellen', 'Die beiden Knödel in den Dampfgaraufsatz geben und den Deckel auflegen.',
    'Den Reis mit dem Spatel einmal durchrühren.', 'Ohne Deckel abkühlen lassen.', 'Den Kocheinsatz nicht herausnehmen.', 'Whisk the eggs and add them to the bowl.', 'Mit geschlossenem Deckel ruhen lassen.',
    'Put the rice into the basket.', 'Mets le riz dans le panier.', 'Metti il riso nel cestello.', 'Pon el arroz en el cestillo.', 'Brot rösten.',
  ])('verlangt nichts: %s', (text) => expect(short(text)).toBe(''));
});

describe('Was im Topf steckt', () => {
  const cook: Step = { type: 'cook', time_s: 900, temp_c: 100, speed: 1 };
  const steam: Step = { type: 'steam', time_s: 900 };

  it('bleibt bis zum Herausnehmen oder Leeren', () => {
    const steps = [manual('Kocheinsatz einsetzen.'), weigh('basket'), weigh(), cook, manual('Den Reis durchrühren.'), cook, manual('Kocheinsatz herausnehmen.'), cook];
    expect(steps.map((_, i) => before(steps, i))).toEqual(['', 'basket', 'basket', 'basket', 'basket', 'basket', 'basket', '']);
    expect(before([weigh('basket'), steam, manual('Alles umfüllen.', { empties: true })])).toBe('');
    expect(before([manual('Topf leeren, Rühraufsatz aufstecken.', { empties: true })])).toBe('whisk');
  });

  it('verträgt sich mit dem Messer', () => {
    expect(before([weigh('basket'), cook, { type: 'blend', time_s: 30, speed: 8 }])).toBe('');
    expect(before([manual('Rühraufsatz aufstecken.'), { type: 'mix', time_s: 60, speed: 4 }])).toBe('whisk');
    expect(before([manual('Rühraufsatz aufstecken.'), { type: 'mix', time_s: 60, speed: 6 }])).toBe('');
  });

  it('Dampfgaraufsatz: erst beim Garen auf dem Topf, für die nächste Zutat wieder ab', () => {
    expect(before([weigh('steamer')])).toBe('');
    expect(before([weigh('steamer'), steam])).toBe('steamer');
    expect(before([manual('Gemüse in den tiefen Dampfgaraufsatz geben.'), steam])).toBe('steamer');
    expect(before([weigh('steamer'), steam, weigh()])).toBe('');
  });

  it('Messbecher', () => {
    expect(before([{ ...cook, cup: 'off' }])).toBe(' ohne Becher');
    expect(before([{ ...cook, cup: 'off' }, manual('Den Messbecher wieder einsetzen.')])).toBe('');
  });
});

describe('Kocheinsatz vor dem Einwiegen', () => {
  const recipe = (steps: Step[], lang?: string) => ({ schema: 'mc-compact-recipe/1', title: 'T', servings: 2, ...(lang && { lang }), ingredients: [{ id: 'a', name: 'A', amount: 100, unit: 'g' }], steps }) as Recipe;
  const steam: Step = { type: 'steam', time_s: 900 };
  const place = manual('Den Kocheinsatz in den Mixbehälter einsetzen.');

  it('lässt in Ruhe, was schon stimmt', () => {
    for (const r of [recipe([place, weigh('basket'), weigh('basket'), steam]), recipe([weigh(), steam]), recipe([weigh('steamer'), steam])]) expect(withGear(r)).toBe(r);
  });
  it('zieht einen späteren Schritt nach vorn', () => {
    const r = recipe([weigh(), weigh('basket'), place, manual('Deckel aufsetzen.'), steam]);
    expect(withGear(r).steps).toEqual([weigh(), place, weigh('basket'), manual('Deckel aufsetzen.'), steam]);
    expect(r.steps).toHaveLength(5);
  });
  it('ergänzt ihn in der Sprache des Rezepts, und nur einmal', () => {
    for (const lang of [undefined, 'de', 'en', 'fr-CH', 'it', 'es', 'nl']) {
      const r = withGear(recipe([weigh('basket'), weigh('basket'), steam, manual('Alles umfüllen.', { empties: true }), weigh('basket'), steam], lang));
      expect(r.steps.map((s) => s.type).join(), lang).toBe('manual,weigh,weigh,steam,manual,manual,weigh,steam');
      expect(short((r.steps[0] as { text: string }).text), lang).toBe('+basket');
      expect(withGear(r)).toBe(r);
    }
  });
});

describe('Zubehör im Text eines Wiegeschritts', () => {
  const split = (...steps: Step[]) => withGear({ schema: 'mc-compact-recipe/1', title: 'T', servings: 2, ingredients: [{ id: 'a', name: 'A', amount: 100, unit: 'g' }], steps } as Recipe).steps.map((s) => (s.type === 'weigh' ? `=${s.text ?? ''}` : 'text' in s ? s.text : s.type));
  const says = (text: string): Step => ({ type: 'weigh', ingredient: 'a', text });

  it('bekommt einen eigenen Schritt davor oder danach', () => {
    expect(split(says('Den Rühraufsatz aufstecken. Die Kartoffeln schälen. 200 g hineingeben.'), weigh())).toEqual(['Den Rühraufsatz aufstecken.', '=Die Kartoffeln schälen. 200 g hineingeben.', '=']);
    expect(split(says('Die Sahne einfüllen. Den Rühraufsatz aufstecken.'), weigh(), manual('Warten.'))).toEqual(['=Die Sahne einfüllen.', '=', 'Den Rühraufsatz aufstecken.', 'Warten.']);
    expect(split(says('Insert the butterfly whisk. Add the cream.'))).toEqual(['Insert the butterfly whisk.', '=Add the cream.']);
    expect(split(says('Insère le fouet. Ajoute la crème.'))).toEqual(['Insère le fouet.', '=Ajoute la crème.']);
  });
  it('bleibt im Schritt, wenn im selben Satz etwas hineinkommt oder es nur um den Ort geht', () => {
    for (const t of ['Die Kartoffeln schälen. Sie in den Kocheinsatz geben und diesen einsetzen.', 'Den Rühraufsatz einsetzen und 200 g Sahne einfüllen. Kurz warten.', 'Zwiebel schälen. In den Mixbehälter geben.', 'Den Rühraufsatz aufstecken.', 'Den Deckel abnehmen. Milch hineingeben.']) expect(split(says(t)), t).toEqual([`=${t}`]);
  });
});
