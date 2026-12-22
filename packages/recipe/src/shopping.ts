import { scaleIngredients } from './scale';
import type { Recipe, Unit } from './types';

export interface ShoppingItem {
  /** Bleibt gleich, solange die Zutat auf der Liste steht. Daran hängt das Häkchen. */
  key: string;
  name: string;
  /** Leer bei „nach Geschmack“. Verschiedene Einheiten bleiben getrennt: 30 g + 2 EL. */
  amounts: { unit: Unit; amount: number }[];
  /** Titel der Rezepte, die sie brauchen. */
  from: string[];
}

/** Zubereitung, die beim Einkaufen egal ist: „Zwiebeln, halbiert“ sind Zwiebeln. Sorten wie „geräuchert“ bleiben. */
const PREPARED = /(?:^|[\s,(])(?:in \S+(?: \S+)?|geschält\S*|ungeschält\S*|halbiert\S*|geviertelt\S*|gewürfelt\S*|gehackt\S*|gerieben\S*|entkernt\S*|gewaschen\S*|geputzt\S*|abgetropft\S*|zerkleinert\S*|zimmerwarm\S*|warm\S*|heiß\S*|kalt\S*|lauwarm\S*|weich\S*|frisch\S*|fein\S*|grob\S*)(?=$|[\s,)])/gi;
const WATER = /^wasser$/i;

const clean = (name: string) => {
  let s = name;
  for (let last = ''; last !== s;) { last = s; s = s.replace(PREPARED, ' '); }
  return s.replace(/\(\s*\)/g, ' ').replace(/\s+([,)])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '').trim();
};
/** Einzahl und Mehrzahl zusammen: „Zwiebel“ und „Zwiebeln“. */
const keyOf = (name: string) => name.toLowerCase().split(/[\s,()-]+/).filter(Boolean).map((w) => (w.length > 4 ? w.replace(/(en|n|e)$/, '') : w)).join(' ');

/** Eine Liste aus mehreren Rezepten. Gleiche Zutaten werden zusammengezählt, Wasser kommt aus der Leitung. */
export function shoppingList(picks: readonly { recipe: Recipe; servings: number }[], locale = 'de'): ShoppingItem[] {
  const items = new Map<string, ShoppingItem>();
  for (const { recipe, servings } of picks) {
    for (const g of scaleIngredients(recipe, servings).values()) {
      const name = clean(g.name) || g.name;
      if (WATER.test(name)) continue;
      const key = keyOf(name);
      const item = items.get(key) ?? { key, name, amounts: [], from: [] };
      items.set(key, item);
      if (name.length > item.name.length) item.name = name; // eher die Mehrzahl
      if (!item.from.includes(recipe.title)) item.from.push(recipe.title);
      if (g.unit === 'taste') continue;
      const same = item.amounts.find((a) => a.unit === g.unit);
      if (same) same.amount += g.scaled;
      else item.amounts.push({ unit: g.unit, amount: g.scaled });
    }
  }
  return [...items.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
}
