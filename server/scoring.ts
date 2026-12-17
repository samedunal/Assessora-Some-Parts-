// Değerlendirme çekirdeği: saf fonksiyonlar. Rotalar (server/stage3.ts) ve birim testleri
// (server/stage3.test.ts) aynı fonksiyonları kullanır; böylece testler üretim mantığını doğrular (#15).
import { matchCompetency } from './competency-catalog.ts';

// ---------------------------------------------------------------- Genel puan (AC-11, AC-07, AC-12)

export type ScorePart = { score: number | null; weight: number; required: boolean };
export type OverallResult = { score: number | null; complete: boolean; missingRequired: number; excludedPreferred: number };

/**
 * Genel uyum = Σ(yetkinlik puanı × ağırlık) / Σ(ağırlık).
 * - Zorunlu bir yetkinlikte kanıt yoksa genel puan hesaplanmaz (null), 0 sayılmaz (AC-07).
 * - Tercih edilen bir yetkinlikte kanıt yoksa o yetkinlik hesaptan çıkarılır ve ağırlıklar yeniden normalize edilir.
 */
export function computeOverall(parts: ScorePart[]): OverallResult {
  const missingRequired = parts.filter(p => p.required && p.score === null).length;
  const scored = parts.filter(p => p.score !== null);
  const excludedPreferred = parts.filter(p => !p.required && p.score === null).length;
  const weightSum = scored.reduce((t, p) => t + p.weight, 0);
  if (missingRequired > 0 || scored.length === 0 || weightSum <= 0) {
    return { score: null, complete: false, missingRequired, excludedPreferred };
  }
  const value = scored.reduce((t, p) => t + (p.score as number) * p.weight, 0) / weightSum;
  return { score: Math.round(value * 10) / 10, complete: excludedPreferred === 0, missingRequired, excludedPreferred };
}

// ---------------------------------------------------------------- Eşzamanlı düzenleme (APP-07)

/** İyimser eşzamanlılık kontrolü: istemcinin gördüğü sürüm güncel değilse çakışma mesajı döner. */
export function revisionConflict(
  current: { score: number | string | null; revised_at: Date | string | null },
  expectedScore: unknown,
  expectedRevisedAt: unknown
): string | null {
  if (expectedScore !== undefined && expectedScore !== null && current.score !== null && Number(current.score) !== Number(expectedScore)) {
    return 'Bu değerlendirme puanı başka bir yetkili tarafından eşzamanlı güncellenmiş (APP-07 Sürüm Çakışması). Lütfen sayfayı yenileyerek güncel puan üzerinden işlem yapın.';
  }
  const normalize = (v: unknown) => v === null || v === undefined || v === '' ? '' : new Date(v as string).toISOString();
  if (expectedRevisedAt !== undefined && normalize(current.revised_at) !== normalize(expectedRevisedAt)) {
    return 'Bu değerlendirme kaydı başka bir yetkili tarafından değiştirildi (APP-07 Sürüm Çakışması). Lütfen sayfayı yenileyin.';
  }
  return null;
}

// ---------------------------------------------------------------- Davet erişimi (AC-02, AC-14)

export function invitationAccessError(
  inv: { invitation_status: string; expires_at: Date | string; candidate_id?: string },
  actorId?: string,
  now = Date.now()
): { status: number; message: string } | null {
  if (inv.invitation_status !== 'prepared' || new Date(inv.expires_at).getTime() <= now) {
    return { status: 410, message: 'Bu davetin süresi dolmuş veya iptal edilmiştir.' };
  }
  if (actorId !== undefined && inv.candidate_id !== undefined && inv.candidate_id !== actorId) {
    return { status: 403, message: 'Bu mülakat daveti sizin hesabınıza ait değil.' };
  }
  return null;
}

// ---------------------------------------------------------------- Görev teslimi (AC-08)

export function validateTaskSubmission(body: { sessionId?: unknown; codeContent?: unknown; explanationText?: unknown }, isUuid: (v: string) => boolean): string | null {
  if (!body.sessionId || !isUuid(String(body.sessionId))) return 'Geçersiz oturum.';
  if (!body.codeContent || String(body.codeContent).trim().length < 5) return 'Lütfen görev çözüm kodunuzu girin.';
  if (!body.explanationText || String(body.explanationText).trim().length < 10) return 'Lütfen en az 10 karakterlik çözüm açıklaması girin.';
  return null;
}

// ---------------------------------------------------------------- Anlaşılmayan cevap (INT-06)

export function isUnclearAnswer(text: string): boolean {
  const clean = text.trim();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  return clean.length < 15 || wordCount < 3 || /^(ses|deneme|alo|duyuyor|anlamadım|bilmiyorum|\.+|\?+)$/i.test(clean);
}

// ---------------------------------------------------------------- İçerik tabanlı yetkinlik puanı (#1)

export type AnswerSignals = { relevance: number; specificity: number; ownership: number; reasoning: number; outcome: number; words: number };
export type RequirementScore = {
  score: number | null;
  status: 'completed' | 'incomplete_evidence';
  rationale: string;
  strengths: string[];
  improvements: string[];
  evidenceIndex: number | null;
  evidenceQuote: string | null;
  signals: AnswerSignals;
};

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
const STOP = new Set(['ve', 'ile', 'için', 'bir', 'the', 'and', 'of']);

function requirementTerms(label: string): string[] {
  const own = lower(label).split(/[^\p{L}\p{N}.#+]+/u).map(w => w.replace(/^\.+|\.+$/g, '')).filter(w => w.length > 2 && !STOP.has(w));
  const entry = matchCompetency(label);
  return [...new Set([...own, ...(entry?.keywords || [])])];
}

const RX = {
  metric: /(\d+([.,]\d+)?\s*(%|ms|sn|saniye|dakika|saat|gün|kat|x\b|k\b|bin|milyon|mb|gb|tb|rps|qps))|%\s*\d+|\d{2,}/giu,
  // Yalnız birinci tekil şahıs ('yaptım', 'ölçtüm'); 'yaptık' ekip katkısıdır, bireysel kanıt sayılmaz.
  ownership: /\p{L}+(d[ıiuü]m|t[ıiuü]m)(?![\p{L}])/giu,
  reasoning: /(çünkü|bu yüzden|bu nedenle|tercih|seçtim|ödünleşim|trade-?off|karşılaştır|alternatif|yerine|gerekçe|riski|dezavantaj)/giu,
  outcome: /(azal|düş|art[ıt]|iyileş|hızlan|kısal|önle|sonuç|kazandır|çözül|ölçtü|doğrula)/giu
};

const count = (rx: RegExp, s: string) => (s.match(rx) || []).length;

/** Bir cevabın rubrik sinyalleri (şeffaf ve açıklanabilir; görünüş/ses/duygu kullanılmaz). */
export function answerSignals(label: string, text: string): AnswerSignals {
  const t = lower(text);
  const terms = requirementTerms(label);
  const relevance = terms.filter(k => t.includes(k)).length;
  return {
    relevance,
    specificity: count(RX.metric, t),
    ownership: count(RX.ownership, t),
    reasoning: count(RX.reasoning, t),
    outcome: count(RX.outcome, t),
    words: t.split(/\s+/).filter(Boolean).length
  };
}

/**
 * Yetkinlik puanı: cevap içeriğindeki rubrik sinyallerinden hesaplanır.
 * Taban 40; ilgililik (≤20), somutluk/metrik (≤15), kişisel katkı (≤10), gerekçelendirme (≤10), sonuç/etki (≤5).
 * Toplam kelime 12'nin altındaysa veya yetkinlikle hiç ilgili ifade yoksa kanıt yetersiz sayılır (puan uydurulmaz).
 */
export function scoreRequirementAnswers(label: string, answers: string[]): RequirementScore {
  const empty: AnswerSignals = { relevance: 0, specificity: 0, ownership: 0, reasoning: 0, outcome: 0, words: 0 };
  const per = answers.map(a => answerSignals(label, a));
  const sum = per.reduce((acc, s) => ({
    relevance: acc.relevance + s.relevance, specificity: acc.specificity + s.specificity, ownership: acc.ownership + s.ownership,
    reasoning: acc.reasoning + s.reasoning, outcome: acc.outcome + s.outcome, words: acc.words + s.words
  }), empty);

  if (!answers.length || sum.words < 12 || sum.relevance === 0) {
    return {
      score: null, status: 'incomplete_evidence',
      rationale: !answers.length
        ? `${label} için görüşmede cevap alınamadı. AC-07 gereği puan verilmedi.`
        : `${label} için verilen cevap ${sum.relevance === 0 ? 'yetkinlikle ilişkili somut bir ifade içermiyor' : 'çok kısa'}. Puan uydurulmadı; insan incelemesi önerilir.`,
      strengths: [], improvements: [`${label} hakkında somut bir örnek ve kişisel katkı anlatılmadı.`],
      evidenceIndex: null, evidenceQuote: null, signals: sum
    };
  }

  const pts = {
    relevance: Math.min(20, sum.relevance * 5),
    specificity: Math.min(15, sum.specificity * 5),
    ownership: Math.min(10, sum.ownership * 4),
    reasoning: Math.min(10, sum.reasoning * 4),
    outcome: Math.min(5, sum.outcome * 3)
  };
  const score = Math.min(100, 40 + pts.relevance + pts.specificity + pts.ownership + pts.reasoning + pts.outcome);

  // Kanıt: en güçlü sinyalli cevaptaki en bilgilendirici cümle
  let bestIdx = 0, bestVal = -1;
  per.forEach((s, i) => { const v = s.relevance * 3 + s.specificity * 2 + s.ownership + s.reasoning + s.outcome; if (v > bestVal) { bestVal = v; bestIdx = i; } });
  const sentences = answers[bestIdx].split(/(?<=[.!?])\s+/).filter(Boolean);
  const quote = sentences.map(s => ({ s, v: answerSignals(label, s) })).sort((a, b) =>
    (b.v.relevance * 3 + b.v.specificity * 2 + b.v.ownership + b.v.reasoning) - (a.v.relevance * 3 + a.v.specificity * 2 + a.v.ownership + a.v.reasoning))[0]?.s || answers[bestIdx];

  const strengths: string[] = [], improvements: string[] = [];
  (pts.relevance >= 10 ? strengths : improvements).push(pts.relevance >= 10 ? `${label} ile doğrudan ilişkili kavramları kullandı.` : `${label} kavramlarıyla bağlantı daha açık kurulabilirdi.`);
  (pts.specificity >= 5 ? strengths : improvements).push(pts.specificity >= 5 ? 'Sonuçları sayısal veya ölçülebilir ifadelerle destekledi.' : 'Ölçülebilir sonuç (süre, oran, hacim) paylaşılmadı.');
  (pts.ownership >= 4 ? strengths : improvements).push(pts.ownership >= 4 ? 'Kendi katkısını birinci ağızdan net anlattı.' : 'Kişisel katkı ile ekip katkısı ayrıştırılmadı.');
  (pts.reasoning >= 4 ? strengths : improvements).push(pts.reasoning >= 4 ? 'Kararlarını gerekçelendirdi ve alternatiflere değindi.' : 'Karar gerekçeleri ve alternatifler tartışılmadı.');

  const rationale = `Kural tabanlı rubrik: ilgililik ${pts.relevance}/20, somutluk ${pts.specificity}/15, kişisel katkı ${pts.ownership}/10, gerekçelendirme ${pts.reasoning}/10, sonuç ${pts.outcome}/5 (taban 40). İnsan değerlendirici tarafından doğrulanmalıdır.`;
  return { score, status: 'completed', rationale, strengths, improvements, evidenceIndex: bestIdx, evidenceQuote: quote.trim(), signals: sum };
}
