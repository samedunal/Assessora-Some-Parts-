// Güven ve uyum katmanı:
//  - Adaya geri bildirim raporu (#72): insan onayıyla yayımlanır.
//  - KVKK aydınlatma / açık rıza, veri dışa aktarma ve silme talepleri (#43).
//  - Gönüllü eşitlik izleme verisi ve 4/5 kuralı ile adil değerlendirme denetimi (#42).
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { pool, transaction } from './db.ts';
import { newId } from './security.ts';
import { HttpError, ValidationError, uuidPattern } from './validation.ts';
import { buildCandidateFeedback, type FeedbackMode } from './feedback.ts';
import { computeAdverseImpact } from './fairness.ts';
import type { Membership } from './types.ts';

export const CONSENT_VERSION = '2026-12';
const INTERVIEW_PASS_SCORE = 70;
const ERASED = '[KVKK talebiyle silindi]';

const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
const idParam = (req: Request, name = 'id') => {
  const v = req.params[name];
  if (typeof v !== 'string' || !uuidPattern.test(v)) throw new HttpError(404, 'Kayıt bulunamadı.');
  return v;
};

async function feedbackRows(applicationId: string) {
  return (await pool.query<{ label: string; score: string | null; strengths: unknown; improvements: unknown; status: string; weight: string; required: boolean }>(`
    SELECT pr.label, a.score, a.strengths, a.improvements, a.status, pr.weight, pr.required
    FROM assessments a JOIN position_requirements pr ON pr.id = a.requirement_id
    WHERE a.application_id = $1 AND NOT a.is_overall ORDER BY pr.sort_order`, [applicationId])).rows
    .map(r => ({ ...r, score: r.score === null ? null : Number(r.score) }));
}

async function orgFeedbackMode(orgId: string): Promise<FeedbackMode> {
  return ((await pool.query<{ m: FeedbackMode }>('SELECT candidate_feedback_mode AS m FROM organization_settings WHERE organization_id = $1', [orgId])).rows[0]?.m) || 'bands';
}

export function registerTrust(app: Express, company: (roles?: Membership['role'][]) => RequestHandler, candidate: RequestHandler): void {
  // ------------------------------------------------------------------ #72 Geri bildirim (şirket)
  app.get('/api/company/applications/:id/feedback', company(), route(async (req, res) => {
    const id = idParam(req), orgId = req.session.organization_id!;
    const app_ = (await pool.query(`SELECT a.id, a.feedback_published_at, a.feedback_note, u.email AS published_by_email
      FROM applications a LEFT JOIN users u ON u.id = a.feedback_published_by WHERE a.id = $1 AND a.organization_id = $2`, [id, orgId])).rows[0];
    if (!app_) throw new HttpError(404, 'Başvuru bulunamadı.');
    const mode = await orgFeedbackMode(orgId);
    const rows = await feedbackRows(id);
    res.json({
      mode,
      can_publish: ['admin', 'recruiter'].includes(req.membership?.role || ''),
      published_at: app_.feedback_published_at,
      published_by_email: app_.published_by_email,
      note: app_.feedback_note,
      has_assessments: rows.length > 0,
      preview: buildCandidateFeedback(rows, mode === 'off' ? 'bands' : mode, app_.feedback_note)
    });
  }));

  app.post('/api/company/applications/:id/feedback/publish', company(['admin', 'recruiter']), route(async (req, res) => {
    const id = idParam(req), orgId = req.session.organization_id!;
    const note = String(req.body?.note ?? '').trim().slice(0, 1500);
    if ((await orgFeedbackMode(orgId)) === 'off') throw new ValidationError('Şirket ayarlarında adaya geri bildirim kapalı.');
    const rows = await feedbackRows(id);
    if (!rows.length) throw new ValidationError('Bu başvuru için henüz değerlendirme yok; geri bildirim yayımlanamaz.');
    const { rowCount } = await pool.query(`UPDATE applications SET feedback_published_at = now(), feedback_published_by = $1, feedback_note = $2
      WHERE id = $3 AND organization_id = $4`, [req.session.actor_id, note || null, id, orgId]);
    if (!rowCount) throw new HttpError(404, 'Başvuru bulunamadı.');
    await pool.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale)
      VALUES ($1, $2, $3, 'feedback_published', 'application', $4, $5, 'Adaya geri bildirim raporu insan onayıyla yayımlandı.')`,
      [newId(), orgId, req.session.actor_id, id, JSON.stringify({ note: note || null })]);
    res.json({ ok: true });
  }));

  app.post('/api/company/applications/:id/feedback/unpublish', company(['admin', 'recruiter']), route(async (req, res) => {
    const id = idParam(req), orgId = req.session.organization_id!;
    await pool.query('UPDATE applications SET feedback_published_at = NULL, feedback_published_by = NULL WHERE id = $1 AND organization_id = $2', [id, orgId]);
    await pool.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, rationale)
      VALUES ($1, $2, $3, 'feedback_unpublished', 'application', $4, 'Adaya geri bildirim yayından kaldırıldı.')`, [newId(), orgId, req.session.actor_id, id]);
    res.json({ ok: true });
  }));

  // ------------------------------------------------------------------ #72 Geri bildirim (aday)
  app.get('/api/candidate/applications/:id/feedback', candidate, route(async (req, res) => {
    const id = idParam(req);
    const row = (await pool.query(`SELECT a.organization_id, a.feedback_published_at, a.feedback_note FROM applications a WHERE a.id = $1 AND a.candidate_id = $2`, [id, req.session.actor_id])).rows[0];
    if (!row) throw new HttpError(404, 'Başvuru bulunamadı.');
    const mode = await orgFeedbackMode(row.organization_id);
    if (!row.feedback_published_at || mode === 'off') return res.json({ published: false });
    res.json({ published: true, published_at: row.feedback_published_at, feedback: buildCandidateFeedback(await feedbackRows(id), mode, row.feedback_note) });
  }));

  // ------------------------------------------------------------------ #43 KVKK rıza (aday)
  app.get('/api/candidate/consent', candidate, route(async (req, res) => {
    const c = (await pool.query('SELECT consent_version, consent_at FROM candidates WHERE id = $1', [req.session.actor_id])).rows[0];
    res.json({ version: CONSENT_VERSION, consented: c?.consent_version === CONSENT_VERSION, consent_at: c?.consent_at || null });
  }));

  app.post('/api/candidate/consent', candidate, route(async (req, res) => {
    if (req.body?.accept !== true) throw new ValidationError('Devam etmek için aydınlatma metnini onaylamanız gerekir.');
    await pool.query('UPDATE candidates SET consent_version = $1, consent_at = now() WHERE id = $2', [CONSENT_VERSION, req.session.actor_id]);
    res.json({ ok: true, version: CONSENT_VERSION });
  }));

  // ------------------------------------------------------------------ #42 Gönüllü eşitlik izleme (aday)
  app.get('/api/candidate/demographics', candidate, route(async (req, res) => {
    const row = (await pool.query('SELECT gender, age_band, collected_at FROM candidate_demographics WHERE candidate_id = $1', [req.session.actor_id])).rows[0];
    res.json({ demographics: row || null });
  }));

  app.put('/api/candidate/demographics', candidate, route(async (req, res) => {
    const gender = ['female', 'male', 'other', 'unspecified'].includes(req.body?.gender) ? req.body.gender : 'unspecified';
    const ageBand = ['18-24', '25-34', '35-44', '45+', 'unspecified'].includes(req.body?.ageBand) ? req.body.ageBand : 'unspecified';
    await pool.query(`INSERT INTO candidate_demographics (candidate_id, gender, age_band) VALUES ($1, $2, $3)
      ON CONFLICT (candidate_id) DO UPDATE SET gender = EXCLUDED.gender, age_band = EXCLUDED.age_band, collected_at = now()`, [req.session.actor_id, gender, ageBand]);
    res.json({ ok: true });
  }));

  app.delete('/api/candidate/demographics', candidate, route(async (req, res) => {
    await pool.query('DELETE FROM candidate_demographics WHERE candidate_id = $1', [req.session.actor_id]);
    res.json({ ok: true });
  }));

  // ------------------------------------------------------------------ #43 Veri dışa aktarma ve talepler (aday)
  app.get('/api/candidate/data-export', candidate, route(async (req, res) => {
    const cid = req.session.actor_id!;
    const q = async (sql: string) => (await pool.query(sql, [cid])).rows;
    const data = {
      generated_at: new Date().toISOString(),
      notice: 'KVKK md. 11 kapsamında hakkınızda işlenen verilerin dökümüdür. CV dosyalarının kendisi boyut nedeniyle dahil edilmemiştir.',
      profile: (await q('SELECT email, full_name, consent_version, consent_at, created_at FROM candidates WHERE id = $1'))[0] || null,
      voluntary_demographics: (await q('SELECT gender, age_band, collected_at FROM candidate_demographics WHERE candidate_id = $1'))[0] || null,
      applications: await q(`SELECT a.id, o.name AS organization, p.title AS position, a.status, a.created_at FROM applications a
        JOIN organizations o ON o.id = a.organization_id JOIN positions p ON p.id = a.position_id WHERE a.candidate_id = $1 ORDER BY a.created_at`),
      cv_documents: await q(`SELECT cv.application_id, cv.original_filename, cv.size_bytes, cv.uploaded_at FROM cv_documents cv JOIN applications a ON a.id = cv.application_id WHERE a.candidate_id = $1`),
      cv_analyses: await q(`SELECT ca.application_id, ca.match_status, ca.summary, ca.criteria_matches, ca.extracted_skills, ca.analyzed_at FROM cv_analyses ca JOIN applications a ON a.id = ca.application_id WHERE a.candidate_id = $1`),
      interview_transcripts: await q(`SELECT s.application_id, t.turn_number, t.speaker, t.transcript_text, t.created_at FROM interview_turns t
        JOIN interview_sessions s ON s.id = t.session_id WHERE s.candidate_id = $1 ORDER BY s.application_id, t.turn_number`),
      task_submissions: await q(`SELECT ts.application_id, ts.task_type, ts.code_content, ts.explanation_text, ts.submitted_at FROM task_submissions ts JOIN applications a ON a.id = ts.application_id WHERE a.candidate_id = $1`),
      assessments: await q(`SELECT asm.application_id, COALESCE(pr.label, 'Genel uyum') AS competency, asm.score, asm.status, asm.rationale, asm.created_at FROM assessments asm
        JOIN applications a ON a.id = asm.application_id LEFT JOIN position_requirements pr ON pr.id = asm.requirement_id WHERE a.candidate_id = $1`),
      appeals: await q('SELECT application_id, reason, status, decision, decision_note, created_at FROM appeals WHERE candidate_id = $1'),
      data_requests: await q('SELECT request_type, status, created_at, resolved_at FROM data_requests WHERE candidate_id = $1')
    };
    res.set('Content-Disposition', 'attachment; filename="assessora-verilerim.json"').json(data);
  }));

  app.get('/api/candidate/data-requests', candidate, route(async (req, res) => {
    const rows = (await pool.query(`SELECT d.id, d.request_type, d.status, d.candidate_note, d.resolution_note, d.created_at, d.resolved_at, o.name AS organization_name
      FROM data_requests d JOIN organizations o ON o.id = d.organization_id WHERE d.candidate_id = $1 ORDER BY d.created_at DESC`, [req.session.actor_id])).rows;
    const orgs = (await pool.query(`SELECT DISTINCT o.id, o.name FROM applications a JOIN organizations o ON o.id = a.organization_id WHERE a.candidate_id = $1 ORDER BY o.name`, [req.session.actor_id])).rows;
    res.json({ requests: rows, organizations: orgs });
  }));

  app.post('/api/candidate/data-requests', candidate, route(async (req, res) => {
    const { organizationId, type, note } = req.body || {};
    if (!['erasure', 'access'].includes(type)) throw new ValidationError('Geçersiz talep türü.');
    if (typeof organizationId !== 'string' || !uuidPattern.test(organizationId)) throw new ValidationError('Şirket seçin.');
    const has = (await pool.query('SELECT 1 FROM applications WHERE organization_id = $1 AND candidate_id = $2 LIMIT 1', [organizationId, req.session.actor_id])).rows[0];
    if (!has) throw new HttpError(404, 'Bu şirkette başvurunuz bulunmuyor.');
    const id = newId();
    const inserted = await pool.query(`INSERT INTO data_requests (id, organization_id, candidate_id, request_type, candidate_note) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT DO NOTHING`, [id, organizationId, req.session.actor_id, type, String(note || '').trim().slice(0, 1000) || null]);
    if (!inserted.rowCount) throw new HttpError(409, 'Bu şirkete aynı türde açık bir talebiniz zaten var.');
    await pool.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale)
      VALUES ($1, $2, NULL, 'data_request_created', 'data_request', $3, $4, 'Aday KVKK md. 11 kapsamında talepte bulundu.')`, [newId(), organizationId, id, JSON.stringify({ type })]);
    res.status(201).json({ ok: true, id });
  }));

  // ------------------------------------------------------------------ #43 Veri talepleri (şirket)
  app.get('/api/company/data-requests', company(['admin']), route(async (req, res) => {
    const rows = (await pool.query(`SELECT d.*, c.full_name AS candidate_name, c.email AS candidate_email, u.email AS resolved_by_email,
        (SELECT count(*)::int FROM applications a WHERE a.candidate_id = d.candidate_id AND a.organization_id = d.organization_id) AS application_count
      FROM data_requests d JOIN candidates c ON c.id = d.candidate_id LEFT JOIN users u ON u.id = d.resolved_by_user_id
      WHERE d.organization_id = $1 ORDER BY (d.status = 'open') DESC, d.created_at DESC`, [req.session.organization_id])).rows;
    res.json({ requests: rows });
  }));

  app.post('/api/company/data-requests/:id/resolve', company(['admin']), route(async (req, res) => {
    const id = idParam(req), orgId = req.session.organization_id!;
    const action = req.body?.action, note = String(req.body?.note || '').trim().slice(0, 1000);
    if (!['complete', 'reject'].includes(action)) throw new ValidationError('Geçersiz işlem.');
    if (action === 'reject' && note.length < 10) throw new ValidationError('Ret gerekçesi en az 10 karakter olmalıdır (KVKK md. 13).');
    const result = await transaction(async client => {
      const dr = (await client.query(`SELECT * FROM data_requests WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [id, orgId])).rows[0];
      if (!dr) throw new HttpError(404, 'Talep bulunamadı.');
      if (dr.status !== 'open') throw new HttpError(409, 'Bu talep zaten sonuçlandırılmış.');
      const affected: Record<string, number> = {};
      if (action === 'complete' && dr.request_type === 'erasure') {
        const apps = (await client.query<{ id: string }>('SELECT id FROM applications WHERE organization_id = $1 AND candidate_id = $2', [orgId, dr.candidate_id])).rows.map(r => r.id);
        const count = async (key: string, sql: string, params: unknown[]) => { affected[key] = (await client.query(sql, params)).rowCount || 0; };
        await count('cv_analyses', 'DELETE FROM cv_analyses WHERE application_id = ANY($1)', [apps]);
        await count('cv_documents', 'DELETE FROM cv_documents WHERE application_id = ANY($1)', [apps]);
        await count('transcript_turns', `UPDATE interview_turns SET transcript_text = $2 WHERE speaker = 'candidate' AND session_id IN (SELECT id FROM interview_sessions WHERE application_id = ANY($1))`, [apps, ERASED]);
        await client.query(`UPDATE evidence_items SET quote = $2 WHERE assessment_id IN (SELECT id FROM assessments WHERE application_id = ANY($1))`, [apps, ERASED]);
        await count('task_submissions', `UPDATE task_submissions SET code_content = '', explanation_text = $2, execution_output = NULL WHERE application_id = ANY($1)`, [apps, ERASED]);
        await client.query(`UPDATE appeals SET reason = $2 WHERE application_id = ANY($1)`, [apps, ERASED]);
        await client.query(`UPDATE interview_sessions SET video_asset_url = NULL WHERE application_id = ANY($1)`, [apps]);
        await count('applications', `UPDATE applications SET candidate_name = 'Silinmiş Aday', feedback_note = NULL WHERE id = ANY($1)`, [apps]);
        // Aday başka şirkette başvurusu yoksa kimlik kaydı da anonimleştirilir.
        const elsewhere = (await client.query('SELECT 1 FROM applications WHERE candidate_id = $1 AND organization_id <> $2 LIMIT 1', [dr.candidate_id, orgId])).rows[0];
        if (!elsewhere) {
          await client.query(`UPDATE candidates SET full_name = 'Silinmiş Aday', email = 'silindi-' || left(id::text, 8) || '@silindi.invalid' WHERE id = $1`, [dr.candidate_id]);
          await client.query('DELETE FROM candidate_demographics WHERE candidate_id = $1', [dr.candidate_id]);
          await client.query(`DELETE FROM sessions WHERE actor_type = 'candidate' AND actor_id = $1`, [dr.candidate_id]);
          affected.identity = 1;
        }
      }
      await client.query(`UPDATE data_requests SET status = $1, resolution_note = $2, resolved_by_user_id = $3, resolved_at = now() WHERE id = $4`,
        [action === 'complete' ? 'completed' : 'rejected', note || null, req.session.actor_id, id]);
      await client.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale)
        VALUES ($1, $2, $3, $4, 'data_request', $5, $6, $7)`,
        [newId(), orgId, req.session.actor_id, action === 'complete' ? 'data_request_completed' : 'data_request_rejected', id, JSON.stringify({ type: dr.request_type, affected }), note || 'KVKK talebi sonuçlandırıldı.']);
      return { affected };
    });
    res.json({ ok: true, ...result });
  }));

  // ------------------------------------------------------------------ #42 Adil değerlendirme analizi (şirket)
  app.get('/api/company/fairness', company(['admin', 'recruiter']), route(async (req, res) => {
    const orgId = req.session.organization_id!;
    const positionId = typeof req.query.positionId === 'string' && uuidPattern.test(req.query.positionId) ? req.query.positionId : null;
    const rows = (await pool.query<{ gender: string | null; age_band: string | null; match_status: string | null; overall: string | null }>(`
      SELECT d.gender, d.age_band, ca.match_status,
        (SELECT score FROM assessments s WHERE s.application_id = a.id AND s.is_overall LIMIT 1) AS overall
      FROM applications a
      LEFT JOIN candidate_demographics d ON d.candidate_id = a.candidate_id
      LEFT JOIN cv_analyses ca ON ca.application_id = a.id
      WHERE a.organization_id = $1 AND ($2::uuid IS NULL OR a.position_id = $2)`, [orgId, positionId])).rows;
    const total = rows.length;
    const declared = rows.filter(r => r.gender && r.gender !== 'unspecified' || r.age_band && r.age_band !== 'unspecified').length;
    const stage = (dim: 'gender' | 'age_band', filter: (r: typeof rows[number]) => boolean, selected: (r: typeof rows[number]) => boolean) =>
      computeAdverseImpact(rows.filter(filter).map(r => ({ group: r[dim] || 'unspecified', selected: selected(r) })));
    const hasCv = (r: typeof rows[number]) => r.match_status !== null;
    const hasScore = (r: typeof rows[number]) => r.overall !== null;
    res.json({
      total, declared, min_group_size: 3, pass_score: INTERVIEW_PASS_SCORE,
      stages: [
        { key: 'cv', label: 'CV ön eleme (Uygun)', gender: stage('gender', hasCv, r => r.match_status === 'suitable'), age_band: stage('age_band', hasCv, r => r.match_status === 'suitable') },
        { key: 'interview', label: `Mülakat (genel uyum ≥ ${INTERVIEW_PASS_SCORE})`, gender: stage('gender', hasScore, r => Number(r.overall) >= INTERVIEW_PASS_SCORE), age_band: stage('age_band', hasScore, r => Number(r.overall) >= INTERVIEW_PASS_SCORE) }
      ]
    });
  }));
}
