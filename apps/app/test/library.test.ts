import { beforeAll, describe, expect, it, vi } from 'vitest';
import { toEditable, type Recipe } from '@pentolino/recipe';
import { newDraft } from '../src/draft';

const recipe = (title: string, url?: string): Recipe => ({
  schema: 'mc-compact-recipe/1', lang: 'de', title, servings: 2, ...(url && { source: url }),
  ingredients: [{ id: 'a', name: 'Wasser', amount: 300, unit: 'ml' }], steps: [{ type: 'weigh', ingredient: 'a' }],
});
const page = 'https://example.org/suppe';

let store: (typeof import('../src/store'))['store'];
beforeAll(async () => {
  const memory = new Map<string, string>();
  // Ein Stand von vor der Suche: ohne Stern, Datum und Kennzeichen.
  memory.set('pentolino.library', JSON.stringify([{ id: 'alt', recipe: recipe('Alte Suppe', page), addedAt: 5, rating: { taste: 'perfect' } }]));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k),
  });
  vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible', documentElement: {} });
  vi.stubGlobal('window', { addEventListener: () => {} });
  vi.stubGlobal('location', new URL('https://example.org/?demo'));
  ({ store } = await import('../src/store'));
});

const titles = () => store.state.library.map((e) => e.recipe.title);
const byTitle = (title: string) => store.state.library.find((e) => e.recipe.title === title)!;

describe('Bibliothek', () => {
  it('lädt alte Einträge ohne die neuen Merkmale', () => {
    expect(store.state.library).toHaveLength(1);
    expect(store.state.library[0]).toMatchObject({ id: 'alt', addedAt: 5, rating: { taste: 'perfect' } });
    store.mark('alt', { favorite: true });
    expect(store.state.library[0]).toMatchObject({ id: 'alt', addedAt: 5, favorite: true });
  });

  it('aktualisiert ein unverändertes Rezept von derselben Seite, Stern und Bewertung bleiben', () => {
    store.addRecipes([recipe('Neue Suppe', page)]);
    expect(titles()).toEqual(['Neue Suppe']);
    expect(store.state.library[0]).toMatchObject({ id: 'alt', favorite: true, rating: { taste: 'perfect' } });
  });

  it('überschreibt von Hand Geändertes nicht', () => {
    store.openDraft(newDraft('alt', toEditable(byTitle('Neue Suppe').recipe)!, true));
    store.setDraft({ ...store.state.draft!, recipe: { ...store.state.draft!.recipe, title: 'Meine Suppe' } });
    store.saveDraft(recipe('Meine Suppe', page));
    expect(store.state.draft).toBeNull();
    expect(titles()).toEqual(['Meine Suppe']);

    store.addRecipes([recipe('Suppe von der Seite', page)]);
    expect(titles().sort()).toEqual(['Meine Suppe', 'Suppe von der Seite']);
    expect(byTitle('Meine Suppe')).toMatchObject({ id: 'alt', favorite: true });
    // Der Link gehört zur Fassung von der Seite. Sonst träfe die nächste Aktualisierung wieder die eigene.
    expect(byTitle('Meine Suppe').recipe.source).toBeUndefined();
    store.addRecipes([recipe('Noch neuer', page)]);
    expect(titles().sort()).toEqual(['Meine Suppe', 'Noch neuer']);
  });

  it('ersetzt Ungespeichertes im Editor nicht still', () => {
    const mine = { ...newDraft(null, toEditable(recipe('Angefangen'))!, false) };
    store.openDraft(mine);
    const other = newDraft('alt', toEditable(byTitle('Meine Suppe').recipe)!, true);
    store.openDraft(other);
    expect(store.state.draft).toBe(mine);
    expect(store.state.draftNext).toBe(other);
    store.setDraft(other);
    expect(store.state.draftNext).toBeNull();
  });
});
