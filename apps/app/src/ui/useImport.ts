import { useState } from 'preact/hooks';
import { buildFixBrief, extractRecipeJson, validateRecipe, type ValidationResult } from '@pentolino/recipe';
import { store } from '../store';

export interface Checked {
  result: ValidationResult | null;
  json: string;
  repaired: boolean;
  noJson: boolean;
}

/** Gemeinsamer Ablauf für Import und KI-Antwort: herausziehen → reparieren → prüfen. */
export function useImport() {
  const [checked, setChecked] = useState<Checked | null>(null);
  const check = (text: string) => {
    const ex = extractRecipeJson(text);
    if (!ex.ok) return setChecked({ result: null, json: '', repaired: false, noJson: true });
    let data: unknown;
    try {
      data = JSON.parse(ex.json);
    } catch {
      return setChecked({ result: null, json: ex.json, repaired: false, noJson: true });
    }
    setChecked({ result: validateRecipe(data), json: ex.json, repaired: ex.repaired.length > 0, noJson: false });
  };
  const take = () => {
    const r = checked?.result;
    if (!r?.ok || !r.recipe) return;
    const e = store.addRecipe(r.recipe);
    setChecked(null);
    store.openRecipe(e.id);
  };
  const fixBrief = () => {
    const r = checked?.result;
    if (!r) return '';
    return buildFixBrief(checked.json, [...r.errors, ...r.warnings], store.i18n.issue, {
      title: store.t('ai.fix.title'),
      howto: store.t('ai.fix.howto'),
    });
  };
  return { checked, check, take, fixBrief, reset: () => setChecked(null) };
}
