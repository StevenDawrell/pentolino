import { ALLERGENS, DIETS } from '@pentolino/recipe';
import { allergenName, dietName, NO_DIET, writeDiet, type DietInfo } from '../diet';
import { store } from '../store';
import { Chips } from './Chips';

/** Allergien und Ernährung für den KI-Auftrag. Zugeklappt steht da, was mitgeht. */
export function DietBox({ diet, onChange }: { diet: DietInfo; onChange: (d: DietInfo) => void }) {
  const t = store.t;
  const i = store.i18n;
  const change = (d: DietInfo) => {
    if (!writeDiet(d)) store.toast(t('app.storageFull'));
    onChange(d);
  };
  const any = diet.allergies.length + diet.diets.length > 0;
  return (
    <div class="f-diet">
      <details class="legal diet">
        <summary>{t('diet.title')}</summary>
        <p>{t('diet.why')}</p>
        <span class="fl">{t('diet.allergies')}</span>
        <Chips known={Object.keys(ALLERGENS)} on={diet.allergies} label={(x) => allergenName(x, i)} add={t('diet.addAllergy')} onChange={(allergies) => change({ ...diet, allergies })} />
        <span class="fl ed-gap">{t('diet.diets')}</span>
        <Chips known={Object.keys(DIETS)} on={diet.diets} label={(x) => dietName(x, i)} add={t('diet.addDiet')} onChange={(diets) => change({ ...diet, diets })} />
        {any && <button type="button" class="ghost small ed-gap" onClick={() => { change(NO_DIET); store.toast(t('diet.cleared')); }}>{t('diet.clear')}</button>}
      </details>
      {diet.diets.length > 0 && <p class="diet-on">{t('diet.diets')}: <b>{diet.diets.map((x) => dietName(x, i)).join(', ')}</b></p>}
      {diet.allergies.length > 0 && <p class="diet-on">{t('diet.without')}: <b>{diet.allergies.map((x) => allergenName(x, i)).join(', ')}</b></p>}
      {diet.allergies.length > 0 && <p class="hint">{t('diet.check')}</p>}
    </div>
  );
}
