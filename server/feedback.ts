// Adaya geri bildirim raporu (#72): şirket onayıyla yayımlanan, kanıta dayalı ve yapıcı özet.
// Saf modül: rotalar ve testler aynı fonksiyonu kullanır.
import { growthTipsFor } from './competency-catalog.ts';

export type FeedbackMode = 'off' | 'bands' | 'scores';
export type FeedbackBand = 'strong' | 'solid' | 'developing' | 'insufficient';

export const BAND_LABELS: Record<FeedbackBand, string> = {
  strong: 'Güçlü',
  solid: 'Yeterli',
  developing: 'Gelişime açık',
  insufficient: 'Yeterli kanıt toplanamadı'
};

export function bandFor(score: number | null): FeedbackBand {
  if (score === null || Number.isNaN(score)) return 'insufficient';
  if (score >= 80) return 'strong';
  if (score >= 60) return 'solid';
  return 'developing';
}

type AssessmentRow = { label: string; score: number | null; strengths: unknown; improvements: unknown; status: string; weight?: number | string | null; required?: boolean | null };

const list = (v: unknown): string[] => Array.isArray(v) ? v.map(String).filter(Boolean) : [];

/** Değerlendirmelerden adaya gösterilecek geri bildirimi üretir. `scores` modunda sayısal puan da eklenir. */
export function buildCandidateFeedback(rows: AssessmentRow[], mode: FeedbackMode, note: string | null) {
  if (mode === 'off') return null;
  const competencies = rows.map(r => {
    const band = bandFor(r.score);
    return {
      label: r.label,
      weight: r.weight !== undefined && r.weight !== null ? Number(r.weight) : null,
      required: r.required ?? null,
      band,
      band_label: BAND_LABELS[band],
      score: mode === 'scores' && r.score !== null ? Math.round(r.score) : null,
      strengths: list(r.strengths).slice(0, 3),
      improvements: list(r.improvements).slice(0, 3),
      // Gelişim önerisi: güçlü olunan yetkinlikte de ileri seviye için tek öneri gösterilir.
      tips: growthTipsFor(r.label).slice(0, band === 'strong' ? 1 : 2),
      human_reviewed: r.status === 'revised_by_human'
    };
  });
  const top = competencies.filter(c => c.band === 'strong' || c.band === 'solid').map(c => c.label);
  const grow = competencies.filter(c => c.band === 'developing' || c.band === 'insufficient').map(c => c.label);
  const summary = [
    top.length ? `Mülakatta en güçlü kanıt sunduğunuz alanlar: ${top.join(', ')}.` : '',
    grow.length ? `Gelişim için öncelikli alanlar: ${grow.join(', ')}.` : ''
  ].filter(Boolean).join(' ');
  return { mode, summary, competencies, note: note?.trim() || null };
}
