import { describe, expect, it } from 'vitest';
import { fraction, scaleSteps, scaleText, type Recipe } from '../src/index';

const names = ['knoblauchzehen', 'zwiebeln', 'ei', 'wasser'];
const half = (s: string) => scaleText(s, 0.5, names);

describe('scaleText', () => {
  it.each([
    ['1 Knoblauchzehe schälen und in den Mixbehälter geben.', '½ Knoblauchzehe schälen und in den Mixbehälter geben.'],
    ['3 große Zwiebeln vierteln.', '1½ große Zwiebeln vierteln.'],
    ['2 Eier und 500 g Wasser zugeben.', '1 Eier und 250 g Wasser zugeben.'],
    ['1/2 TL Salz, 1 1/2 EL Öl', '¼ TL Salz, ¾ EL Öl'],
    ['2-4 EL Öl und 1,5 l Brühe', '1-2 EL Öl und 0,75 l Brühe'],
    ['250ml Milch', '125ml Milch'],
  ])('halbiert Mengen: %s', (a, b) => expect(half(a)).toBe(b));

  it.each([
    '5 Minuten bei 100 °C auf Stufe 2 garen.', '10 Sekunden/Stufe 4 mixen.', 'In 2 cm große Stücke schneiden.',
    'In 4 Portionen teilen.', 'Linkslauf/90 °C/10 Minuten/Stufe 1', 'Stufe 4 Zwiebeln hacken', 'Nach 20 Minuten wenden.',
  ])('lässt stehen: %s', (s) => expect(half(s)).toBe(s === 'Stufe 4 Zwiebeln hacken' ? 'Stufe 4 Zwiebeln hacken' : s));

  it('lässt Zeiten stehen, auch wenn sie im Namen der Zutat vorkommen', () => {
    const own = ['parboiled', 'reis', 'kochzeit', 'minuten', 'min', 'minze'];
    expect(scaleText('200 g Parboiled Reis (Kochzeit 20 Minuten), 2 Stunden oder 30 Min. quellen lassen.', 0.5, own)).toBe('100 g Parboiled Reis (Kochzeit 20 Minuten), 2 Stunden oder 30 Min. quellen lassen.');
    expect(scaleText('4 Minze', 0.5, own)).toBe('2 Minze');
  });

  it('ändert ohne Umrechnung nichts und bremst nicht bei Unsinn', () => {
    expect(scaleText('1 Knoblauchzehe', 1, names)).toBe('1 Knoblauchzehe');
    const t = performance.now();
    half('1 '.repeat(20_000) + '1-'.repeat(20_000));
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it('schreibt Bruchteile wie im Rezept', () => {
    expect([0.25, 0.5, 1.75, 2, 0.33].map(fraction)).toEqual(['¼', '½', '1¾', null, null]);
  });

  it('rechnet auch das Zielgewicht beim Einkochen um', () => {
    const r = { lang: 'de', servings: 4, ingredients: [], steps: [{ type: 'reduce', target_g: 1250, time_s: 900, temp_c: 100, speed: 1 }] } as unknown as Recipe;
    expect(scaleSteps(r, 0.5)[0]).toMatchObject({ target_g: 625, time_s: 900 });
    expect(r.steps[0]).toMatchObject({ target_g: 1250 });
  });
});
