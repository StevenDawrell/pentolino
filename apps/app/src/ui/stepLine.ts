import { isUnit, WHERE, type EditStep, type Unit } from '@pentolino/recipe';
import { store } from '../store';

/** Ein Schritt in einer Zeile. Im Editor können Werte noch fehlen oder unlesbar sein. */
export function stepLine(r: { ingredients: { id: string; name: string; amount?: unknown; unit: string }[] }, st: EditStep): string {
  const { t, i18n: i } = store;
  const num = (v: unknown, unit = '') => (typeof v === 'number' ? `${i.num(v, 1)}${unit}` : '');
  if (st.type === 'weigh' || st.type === 'season') {
    const g = r.ingredients.find((x) => x.id === st.ingredient);
    const n = st.amount ?? g?.amount;
    const amount = st.type === 'season' ? num(st.percent, ' %') : g && isUnit(g.unit) && typeof n === 'number' ? i.amount(n, g.unit as Unit) : '';
    const where = WHERE.find((w) => w === st.where);
    return [g?.name.trim() || '–', amount, where && t(`cook.where.${where}`)].filter(Boolean).join(' · ');
  }
  if (st.type === 'manual') return String(st.text ?? '');
  return [
    typeof st.target_g === 'number' && t('cook.reduceTo', { target: i.num(st.target_g) }), typeof st.time_s === 'number' && i.time(st.time_s), num(st.temp_c, ' °C'),
    typeof st.speed === 'number' && `${t('man.speedShort')} ${st.speed}${typeof st.ramp_to === 'number' ? `→${st.ramp_to}` : ''}`, st.reverse === true && t('man.reverse'), st.text,
  ].filter(Boolean).join(' · ');
}
