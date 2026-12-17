// Toplu CV yükleme ve otomatik ön eleme sıralaması (#69).
// Kimlik çıkarımı ve uyum puanı saf fonksiyonlardır; testlerde doğrudan çağrılır.
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { pool, transaction } from './db.ts';
import { newId } from './security.ts';
import { HttpError, ValidationError, uuidPattern } from './validation.ts';
import { analyzeCvContent, extractTextFromPdf, validateCvDocument, type CriteriaMatch } from './cv-analysis.ts';
import type { Membership } from './types.ts';

export const BULK_MAX_FILES = 20;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5_000_000, files: BULK_MAX_FILES },
  fileFilter: (_req, file, done) => {
    if (file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf')) return done(new ValidationError(`${file.originalname}: yalnız PDF dosyası yüklenebilir.`));
    done(null, true);
  }
}).array('files', BULK_MAX_FILES);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const NAME_LINE = /^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:[ '-][A-ZÇĞİÖŞÜ][a-zçğıöşü]+){1,3}$/;
const UPPER_NAME_LINE = /^[A-ZÇĞİÖŞÜ]{2,}(?: [A-ZÇĞİÖŞÜ]{2,}){1,3}$/;
const NOT_NAME = /(özgeçmiş|ozgecmis|curriculum|vitae|resume|cv|iletişim|deneyim|eğitim|egitim|beceriler|hakkımda|profil|telefon|adres)/i;

const titleCase = (s: string) => s.toLocaleLowerCase('tr-TR').split(' ').map(w => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ');

/** CV metninden ad soyad ve e-posta çıkarır. Bulunamayan alan null döner; uydurma yapılmaz. */
export function extractIdentity(text: string, filename = ''): { fullName: string | null; email: string | null } {
  const email = EMAIL_RE.exec(text)?.[0].toLowerCase() ?? null;
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 12);
  let fullName: string | null = null;
  for (const line of lines) {
    const candidate = line.split(/\s[-–|·]\s/)[0].trim();
    if (NOT_NAME.test(candidate) || candidate.length > 60) continue;
    if (NAME_LINE.test(candidate)) { fullName = candidate; break; }
    if (UPPER_NAME_LINE.test(candidate)) { fullName = titleCase(candidate); break; }
  }
  if (!fullName && filename) {
    // Dosya adından (Ad_Soyad_CV.pdf) yalnız iki-dört kelimelik ad desenine uyuyorsa alınır.
    const base = filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\b(cv|özgeçmiş|ozgecmis|resume)\b/gi, '').replace(/\s+/g, ' ').trim();
    if (NAME_LINE.test(base)) fullName = base;
  }
  return { fullName, email };
}

/** Ağırlıklı CV uyum puanı: tam eşleşme 1, kısmi 0.5; eksik zorunlu yetkinlik sayısı ayrıca döner. */
export function cvFitScore(matches: Pick<CriteriaMatch, 'requirement_id' | 'match_level' | 'required'>[], reqs: { id: string; weight: number }[]) {
  const weightOf = new Map(reqs.map(r => [r.id, Number(r.weight) || 0]));
  const total = reqs.reduce((t, r) => t + (Number(r.weight) || 0), 0) || 1;
  const got = matches.reduce((t, m) => t + (weightOf.get(m.requirement_id) || 0) * (m.match_level === 'full' ? 1 : m.match_level === 'partial' ? 0.5 : 0), 0);
  return {
    score: Math.round((got / total) * 100),
    missingRequired: matches.filter(m => m.required && m.match_level === 'missing').length,
    full: matches.filter(m => m.match_level === 'full').length,
    partial: matches.filter(m => m.match_level === 'partial').length
  };
}

type BulkResult = {
  file: string;
  status: 'created' | 'skipped' | 'rejected';
  reason?: string;
  application_id?: string;
  candidate_name?: string;
  email?: string;
  match_status?: string;
  fit?: ReturnType<typeof cvFitScore>;
};

const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

export function registerBulkCv(app: Express, company: (roles?: Membership['role'][]) => RequestHandler): void {
  app.post('/api/company/positions/:id/bulk-cv', company(['admin', 'recruiter']), upload, route(async (req, res) => {
    const positionId = req.params.id;
    if (typeof positionId !== 'string' || !uuidPattern.test(positionId)) throw new HttpError(404, 'Pozisyon bulunamadı.');
    const orgId = req.session.organization_id!;
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (!files.length) throw new ValidationError('En az bir PDF seçin.');
    const position = (await pool.query<{ id: string; title: string; status: string; current_version: number }>(
      'SELECT id, title, status, current_version FROM positions WHERE id = $1 AND organization_id = $2', [positionId, orgId])).rows[0];
    if (!position) throw new HttpError(404, 'Pozisyon bulunamadı.');
    if (position.status === 'closed') throw new ValidationError('Kapalı pozisyona başvuru eklenemez.');
    const reqs = (await pool.query<{ id: string; label: string; required: boolean; weight: number; sort_order: number }>(
      'SELECT id, label, required, weight, sort_order FROM position_requirements WHERE position_id = $1 AND version_no = $2 ORDER BY sort_order', [position.id, position.current_version])).rows;

    const results: BulkResult[] = [];
    for (const file of files) {
      const name = file.originalname.slice(0, 255);
      try {
        if (file.buffer.length < 8 || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') { results.push({ file: name, status: 'rejected', reason: 'Geçerli bir PDF başlığı taşımıyor.' }); continue; }
        const extracted = await extractTextFromPdf(file.buffer);
        const validation = await validateCvDocument(extracted.text, extracted.pageCount, extracted.parseError, name);
        if (!validation.isValidCv) { results.push({ file: name, status: 'rejected', reason: validation.reason }); continue; }
        const identity = extractIdentity(extracted.text, name);
        if (!identity.email) { results.push({ file: name, status: 'skipped', reason: 'CV’de e-posta adresi bulunamadı; aday tek tek eklenmeli.', candidate_name: identity.fullName || undefined }); continue; }
        const fullName = identity.fullName || identity.email.split('@')[0];
        const analysis = await analyzeCvContent(extracted.text, reqs, position.title);
        const created = await transaction(async client => {
          await client.query('INSERT INTO candidates (id, email, full_name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [newId(), identity.email, fullName]);
          const person = (await client.query<{ id: string }>('SELECT id FROM candidates WHERE lower(email) = $1', [identity.email])).rows[0];
          const applicationId = newId();
          const inserted = await client.query(`INSERT INTO applications (id, organization_id, position_id, position_version, candidate_id, candidate_name)
            VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (position_id, candidate_id) DO NOTHING RETURNING id`, [applicationId, orgId, position.id, position.current_version, person.id, fullName]);
          if (!inserted.rowCount) return null;
          const cvId = newId();
          await client.query(`INSERT INTO cv_documents (id, organization_id, application_id, original_filename, media_type, size_bytes, content, uploaded_by_user_id)
            VALUES ($1, $2, $3, $4, 'application/pdf', $5, $6, $7)`, [cvId, orgId, applicationId, name, file.buffer.length, file.buffer, req.session.actor_id]);
          await client.query(`INSERT INTO cv_analyses (id, organization_id, application_id, cv_document_id, match_status, summary, criteria_matches, extracted_projects, extracted_skills, limitations)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [newId(), orgId, applicationId, cvId, analysis.match_status, analysis.summary,
            JSON.stringify(analysis.criteria_matches), JSON.stringify(analysis.extracted_projects), JSON.stringify(analysis.extracted_skills), analysis.limitations]);
          return applicationId;
        });
        if (!created) { results.push({ file: name, status: 'skipped', reason: 'Bu adayın bu pozisyonda zaten başvurusu var.', candidate_name: fullName, email: identity.email }); continue; }
        results.push({ file: name, status: 'created', application_id: created, candidate_name: fullName, email: identity.email, match_status: analysis.match_status, fit: cvFitScore(analysis.criteria_matches, reqs) });
      } catch (e) {
        results.push({ file: name, status: 'rejected', reason: e instanceof ValidationError || e instanceof HttpError ? e.message : 'Dosya işlenemedi.' });
      }
    }
    const createdCount = results.filter(r => r.status === 'created').length;
    if (createdCount) {
      await pool.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale)
        VALUES ($1, $2, $3, 'cv_bulk_uploaded', 'position', $4, $5, $6)`, [newId(), orgId, req.session.actor_id, position.id,
        JSON.stringify({ files: files.length, created: createdCount }), `${position.title} pozisyonuna toplu CV yüklendi ve ön eleme analizi yapıldı.`]);
    }
    // Sıralama: önce eksik zorunlu yetkinliği az olan, sonra ağırlıklı uyum puanı yüksek olan.
    const ranked = results.filter(r => r.status === 'created').sort((a, b) => (a.fit!.missingRequired - b.fit!.missingRequired) || (b.fit!.score - a.fit!.score));
    res.status(201).json({ position: { id: position.id, title: position.title }, ranked, others: results.filter(r => r.status !== 'created'), total: files.length });
  }));
}
