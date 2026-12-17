// Adil değerlendirme denetimi (#42): 4/5 (yüzde 80) kuralı ile olası olumsuz etki analizi.
// Gönüllü beyan edilen grup bilgisi yalnız toplu olarak kullanılır; küçük gruplar raporlanmaz.

export type ImpactRow = { group: string; selected: boolean };
export type ImpactGroup = {
  group: string;
  n: number;
  selected: number;
  rate: number | null;
  impactRatio: number | null;
  status: 'reference' | 'ok' | 'adverse' | 'insufficient';
};

export const MIN_GROUP_SIZE = 3;
export const FOUR_FIFTHS = 0.8;

/**
 * Her grubun seçilme oranını en yüksek orana böler (etki oranı).
 * Oran 0.8'in altındaysa "olası olumsuz etki" olarak işaretlenir. `unspecified` ve
 * MIN_GROUP_SIZE altındaki gruplar karşılaştırmaya alınmaz (gizlilik ve istatistiksel güvenilirlik).
 */
export function computeAdverseImpact(rows: ImpactRow[], minN = MIN_GROUP_SIZE): { groups: ImpactGroup[]; flagged: boolean; comparable: number } {
  const map = new Map<string, { n: number; selected: number }>();
  for (const r of rows) {
    const g = map.get(r.group) || { n: 0, selected: 0 };
    g.n++; if (r.selected) g.selected++;
    map.set(r.group, g);
  }
  const eligible = [...map.entries()].filter(([g, v]) => g !== 'unspecified' && v.n >= minN);
  const maxRate = Math.max(0, ...eligible.map(([, v]) => v.selected / v.n));
  const groups: ImpactGroup[] = [...map.entries()].map(([group, v]) => {
    const isEligible = group !== 'unspecified' && v.n >= minN;
    const rate = isEligible ? v.selected / v.n : null;
    const impactRatio = rate !== null && maxRate > 0 ? rate / maxRate : null;
    const status: ImpactGroup['status'] = !isEligible ? 'insufficient'
      : impactRatio === null ? 'ok'
      : impactRatio >= 0.999 ? 'reference'
      : impactRatio < FOUR_FIFTHS ? 'adverse' : 'ok';
    return { group, n: v.n, selected: v.selected, rate, impactRatio, status };
  }).sort((a, b) => b.n - a.n);
  return { groups, flagged: groups.some(g => g.status === 'adverse'), comparable: eligible.length };
}
