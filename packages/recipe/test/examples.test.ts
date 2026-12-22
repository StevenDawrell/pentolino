import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecipe } from '../src';

/** Jedes Rezept unter examples/ muss die Prüfung bestehen, außer den absichtlich fehlerhaften. */
const dir = new URL('../../../examples/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('examples/', () => {
  it('enthält Rezepte', () => expect(files.length).toBeGreaterThan(0));
  for (const f of files) {
    const bad = f.startsWith('fehlerhaft');
    it(`${f} ${bad ? 'wird abgelehnt' : 'ist kochbar'}`, () => {
      const r = validateRecipe(readFileSync(new URL(f, dir), 'utf8'));
      expect(r.ok).toBe(!bad);
      if (!bad) expect(r.warnings).toEqual([]);
    });
  }
});
