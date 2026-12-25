import { useState } from 'preact/hooks';
import { buildFixBrief, importRecipes, type ImportItem } from '@pentolino/recipe';
import { store } from '../store';

/** Gemeinsamer Ablauf für Import und KI-Antwort: Format erkennen → umwandeln → prüfen. */
export function useImport() {
  /** `null` = noch nichts geprüft, leer = kein Rezept gefunden. */
  const [items, setItems] = useState<ImportItem[] | null>(null);
  const [broken, setBroken] = useState(false);
  const check = (text: string) => {
    const found = importRecipes(text);
    setItems(found);
    // Sieht nach Rezept-JSON aus, lässt sich aber nicht lesen: meist fehlt das Ende.
    setBroken(!found.length && /"(schema|ingredients|steps|type)"\s*:/.test(text));
  };
  const cookable = (items ?? []).flatMap((x) => x.result.recipe ?? []);
  const take = (item: ImportItem) => {
    if (!item.result.recipe) return;
    const [entry] = store.addRecipes([item.result.recipe]);
    setItems(null);
    store.openRecipe(entry!.id);
  };
  const saveAll = () => {
    store.addRecipes(cookable);
    store.toast(store.t('rec.saved', { n: cookable.length }));
    setItems(null);
  };
  const fixBrief = ({ json, result }: ImportItem) => buildFixBrief(json, [...result.errors, ...result.warnings], store.i18n.issue, {
    title: store.t('ai.fix.title'),
    howto: store.t('ai.fix.howto'),
  }, store.state.settings.steamer);
  return { items, broken, cookable, check, take, saveAll, fixBrief };
}
