// Kör değerlendirme (#42): aday kimliğini ele veren alanları API yanıtında takma adla değiştirir.
// Sunucu tarafında uygulanır; istemci gerçek ada hiç ulaşmaz. Saf modül, testlerde doğrudan çağrılır.
import { createHash } from 'node:crypto';

const NAME_KEYS = new Set(['candidate_name']);
const EMAIL_KEYS = new Set(['candidate_email']);
const FILE_KEYS = new Set(['original_filename', 'cv_filename', 'cv_name']);
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?90[\s-]?)?\(?0?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g;

export function pseudonym(name: string, salt: string): string {
  const h = createHash('sha256').update(`${salt}:${name.trim().toLocaleLowerCase('tr-TR')}`).digest('hex');
  return `Aday ${h.slice(0, 4).toUpperCase()}`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Yanıttaki tüm aday adlarını toplar (anahtar: candidate_name, ya da e-posta ile birlikte gelen full_name). */
function collectNames(value: unknown, out: Set<string>) {
  if (Array.isArray(value)) { value.forEach(v => collectNames(v, out)); return; }
  if (!value || typeof value !== 'object') return;
  const obj = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (NAME_KEYS.has(k) && typeof v === 'string' && v.trim()) out.add(v.trim());
    else if (v && typeof v === 'object') collectNames(v, out);
  }
}

export function maskCandidateData<T>(body: T, salt: string): T {
  const names = new Set<string>();
  collectNames(body, names);
  // Tam ad ve ad/soyad parçaları (en az 3 harf) metin içinde de değiştirilir.
  const replacements: [RegExp, string][] = [];
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const alias = pseudonym(name, salt);
    replacements.push([new RegExp(`(?<![\\p{L}])${escapeRe(name)}(?![\\p{L}])`, 'gu'), alias]);
    for (const part of name.split(/\s+/).filter(p => p.length >= 3)) {
      replacements.push([new RegExp(`(?<![\\p{L}])${escapeRe(part)}(?![\\p{L}])`, 'gu'), alias]);
    }
  }
  const maskText = (s: string) => {
    let out = s.replace(EMAIL_RE, '[e-posta gizli]').replace(PHONE_RE, '[telefon gizli]');
    for (const [re, alias] of replacements) out = out.replace(re, alias);
    return out;
  };
  const walk = (value: unknown, key?: string, parent?: Record<string, unknown>): unknown => {
    if (typeof value === 'string') {
      if (key && NAME_KEYS.has(key)) return pseudonym(value, salt);
      if (key && EMAIL_KEYS.has(key)) return 'gizli (kör değerlendirme)';
      if (key === 'email' && parent && 'candidate_name' in parent) return 'gizli (kör değerlendirme)';
      if (key && FILE_KEYS.has(key)) return 'CV.pdf';
      return maskText(value);
    }
    if (Array.isArray(value)) return value.map(v => walk(v));
    if (value instanceof Date) return value;
    if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) out[k] = walk(v, k, obj);
      return out;
    }
    return value;
  };
  return walk(body) as T;
}

export type BlindPolicy = 'off' | 'reviewers' | 'all';
export const blindAppliesTo = (policy: BlindPolicy, role: string) => policy === 'all' || (policy === 'reviewers' && role === 'reviewer');
