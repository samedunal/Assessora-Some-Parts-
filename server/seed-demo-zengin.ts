import 'dotenv/config';
import type pg from 'pg';
import { pool, transaction } from './db.ts';
import { newId } from './security.ts';
import { invitationHash } from './invitation.ts';
import { analyzeCvContent, extractTextFromPdf } from './cv-analysis.ts';
import { asciiTr, buildPdf } from './simple-pdf.ts';
import { runSqlTask, sqlOutcomeText } from './sql-runner.ts';
import { DEFAULT_SQL_REFERENCE } from './sql-task.ts';

// Sunum demosu için seed-pdf-demo.ts verisini tamamlar ve zenginleştirir.
// Tekrar çalıştırılabilir: eksik olanı ekler, var olanı çoğaltmaz.
// Önce `npx tsx server/seed-pdf-demo.ts` çalıştırılmış olmalıdır.

type Client = pg.PoolClient;
type Req = { id: string; label: string; required: boolean; weight: number };

// ---------------------------------------------------------------- yardımcılar
async function requirementsOf(client: Client, positionId: string): Promise<Req[]> {
  return (await client.query<Req>(`SELECT r.id, r.label, r.required, r.weight FROM position_requirements r
    JOIN positions p ON p.id = r.position_id AND r.version_no = p.current_version WHERE r.position_id = $1 ORDER BY r.sort_order`, [positionId])).rows;
}

async function ensureCv(client: Client, orgId: string, uploaderId: string, appId: string, positionTitle: string, reqs: Req[], name: string, cvLines: string[]) {
  const existing = (await client.query('SELECT id FROM cv_documents WHERE application_id = $1', [appId])).rows[0];
  if (existing) return;
  const pdf = buildPdf(`${name} - Ozgecmis`, cvLines);
  const cvId = newId();
  await client.query(`INSERT INTO cv_documents (id, organization_id, application_id, original_filename, media_type, size_bytes, content, review_status, uploaded_by_user_id, uploaded_at)
    VALUES ($1, $2, $3, $4, 'application/pdf', $5, $6, 'reviewed', $7, now() - interval '3 days')`,
    [cvId, orgId, appId, `${asciiTr(name).replace(/\s+/g, '_')}_CV.pdf`, pdf.length, pdf, uploaderId]);
  // Analiz, platformun kendi CV analiz motoruyla üretilir (elle yazılmış sonuç değildir).
  const text = [name, ...cvLines.map(l => l.replace(/^## /, ''))].join('\n');
  const analysis = await analyzeCvContent(text, reqs, positionTitle);
  await client.query(`INSERT INTO cv_analyses (id, organization_id, application_id, cv_document_id, match_status, summary, criteria_matches, extracted_projects, extracted_skills, limitations, analyzed_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() - interval '3 days')
    ON CONFLICT (application_id) DO NOTHING`,
    [newId(), orgId, appId, cvId, analysis.match_status, analysis.summary, JSON.stringify(analysis.criteria_matches),
      JSON.stringify(analysis.extracted_projects), JSON.stringify(analysis.extracted_skills), analysis.limitations]);
}

type Turn = { req: number | null; ai: string; answer?: string; followup?: boolean };

async function ensureTurns(client: Client, sessionId: string, reqs: Req[], turns: Turn[]): Promise<Record<number, string>> {
  const has = (await client.query<{ c: number }>('SELECT count(*)::int AS c FROM interview_turns WHERE session_id = $1', [sessionId])).rows[0].c;
  const byReq: Record<number, string> = {};
  if (has > 0) {
    const rows = (await client.query<{ id: string; requirement_id: string }>(`SELECT DISTINCT ON (requirement_id) id, requirement_id FROM interview_turns
      WHERE session_id = $1 AND speaker = 'candidate' AND requirement_id IS NOT NULL ORDER BY requirement_id, turn_number`, [sessionId])).rows;
    rows.forEach(r => { const i = reqs.findIndex(q => q.id === r.requirement_id); if (i >= 0) byReq[i] = r.id; });
    return byReq;
  }
  let n = 0, t = 4;
  for (const turn of turns) {
    const reqId = turn.req === null ? null : reqs[turn.req].id;
    const label = turn.req === null ? null : reqs[turn.req].label;
    const aiLen = Math.max(6, Math.round(turn.ai.length / 14));
    await client.query(`INSERT INTO interview_turns (id, session_id, turn_number, speaker, requirement_id, question_text, transcript_text, audio_timestamp_start, audio_timestamp_end, is_followup)
      VALUES ($1, $2, $3, 'ai', $4, $5, $6, $7, $8, $9)`, [newId(), sessionId, ++n, reqId, label, turn.ai, t, t + aiLen, Boolean(turn.followup)]);
    t += aiLen + 2;
    if (turn.answer) {
      const id = newId(), len = Math.max(10, Math.round(turn.answer.length / 11));
      await client.query(`INSERT INTO interview_turns (id, session_id, turn_number, speaker, requirement_id, question_text, transcript_text, audio_timestamp_start, audio_timestamp_end, is_followup)
        VALUES ($1, $2, $3, 'candidate', $4, $5, $6, $7, $8, $9)`, [id, sessionId, ++n, reqId, label, turn.answer, t, t + len, Boolean(turn.followup)]);
      if (turn.req !== null && byReq[turn.req] === undefined) byReq[turn.req] = id;
      t += len + 3;
    }
  }
  return byReq;
}

type Score = { score: number | null; rationale: string; strengths: string[]; improvements: string[]; quote?: string };

async function ensureAssessments(client: Client, orgId: string, appId: string, sessionId: string, reqs: Req[], scores: Score[], turnByReq: Record<number, string>, overallNote: { strengths: string[]; improvements: string[] }) {
  const existing = (await client.query<{ c: number }>('SELECT count(*)::int AS c FROM assessments WHERE application_id = $1 AND NOT is_overall', [appId])).rows[0].c;
  if (existing > 0) return;
  await client.query('DELETE FROM assessments WHERE application_id = $1', [appId]);
  let total = 0, complete = true;
  for (const [i, r] of reqs.entries()) {
    const s = scores[i];
    const asmId = newId();
    if (s.score === null) complete = false; else total += s.score * r.weight / 100;
    await client.query(`INSERT INTO assessments (id, organization_id, application_id, session_id, requirement_id, is_overall, score, weight, status, rationale, strengths, improvements)
      VALUES ($1, $2, $3, $4, $5, false, $6, $7, $8, $9, $10, $11)`,
      [asmId, orgId, appId, sessionId, r.id, s.score, r.weight, s.score === null ? 'incomplete_evidence' : 'completed', s.rationale, JSON.stringify(s.strengths), JSON.stringify(s.improvements)]);
    const turnId = turnByReq[i];
    if (turnId && s.score !== null) {
      const turn = (await client.query<{ transcript_text: string; audio_timestamp_start: string; audio_timestamp_end: string }>('SELECT transcript_text, audio_timestamp_start, audio_timestamp_end FROM interview_turns WHERE id = $1', [turnId])).rows[0];
      await client.query(`INSERT INTO evidence_items (id, assessment_id, turn_id, video_timestamp_start, video_timestamp_end, quote, explanation) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [newId(), asmId, turnId, turn.audio_timestamp_start, turn.audio_timestamp_end, s.quote || turn.transcript_text, `${r.label} ölçütüne doğrudan kanıt.`]);
    }
  }
  const overall = complete ? Math.round(total * 10) / 10 : null;
  const formula = reqs.map((r, i) => `${scores[i].score ?? '—'}×${(r.weight / 100).toFixed(2)}`).join(' + ');
  await client.query(`INSERT INTO assessments (id, organization_id, application_id, session_id, is_overall, score, weight, status, rationale, strengths, improvements)
    VALUES ($1, $2, $3, $4, true, $5, 100, $6, $7, $8, $9)`,
    [newId(), orgId, appId, sessionId, overall, complete ? 'completed' : 'incomplete_evidence',
      complete ? `Tüm zorunlu yetkinlikler değerlendirilmiştir. Genel uyum: %${overall} (${formula}).` : 'Eksik kanıt bulunan zorunlu yetkinlikler olduğundan genel puan hesaplanmamıştır (AC-07).',
      JSON.stringify(overallNote.strengths), JSON.stringify(overallNote.improvements)]);
}

async function ensureCandidate(client: Client, email: string, name: string): Promise<string> {
  const found = (await client.query<{ id: string }>('SELECT id FROM candidates WHERE lower(email) = $1', [email])).rows[0];
  if (found) return found.id;
  const id = newId();
  await client.query('INSERT INTO candidates (id, email, full_name) VALUES ($1, $2, $3)', [id, email, name]);
  return id;
}

async function appIdFor(client: Client, positionId: string, email: string) {
  return (await client.query<{ id: string; session_id: string | null }>(`SELECT a.id, s.id AS session_id FROM applications a JOIN candidates c ON c.id = a.candidate_id
    LEFT JOIN interview_sessions s ON s.application_id = a.id WHERE a.position_id = $1 AND lower(c.email) = $2`, [positionId, email])).rows[0];
}

// ---------------------------------------------------------------- CV metinleri
const cvVeri: Record<string, string[]> = {
  'deniz.yilmaz@example.com': ['E-posta: deniz.yilmaz@example.com | Tel: 0532 000 00 01 | Istanbul', '## Özet', 'Finansal verilerde 4 yıl deneyimli veri analisti. Python ve veri analitiği ile büyük ölçekli raporlama.',
    '## İş Deneyimi', 'Veri Analisti - Finans Teknolojileri A.S. (2022 - Günümüz)', '- Pandas ve NumPy ile günlük 15 milyon satırlık veri işleme; bellek kullanımını %60 azaltma.', '- PostgreSQL üzerinde SQL sorgu optimizasyonu ve indeks tasarımı.',
    '## Projeler', '- Hisse Senedi Anomali Tespiti: Python, scikit-learn, zaman serisi analizi.', '- Raporlama Otomasyonu: Airflow ve SQL ile günlük veritabanı raporları.',
    '## Eğitim', 'Bogazici Üniversitesi - Endüstri Mühendisligi (2018 - 2022)', '## Yetenekler', 'Python, Pandas, NumPy, SQL, PostgreSQL, Veritabanı Optimizasyonu, Problem Çözme, Vaka Analizi, Tableau'],
  'ayse.yilmaz@example.com': ['E-posta: ayse.yilmaz@example.com | Ankara', '## Özet', 'Veri ambarı ve SQL odaklı 5 yıllık deneyim. Veritabanı optimizasyonu ve modelleme uzmanı.',
    '## İş Deneyimi', 'BI Uzmanı - Perakende Grup (2021 - Günümüz)', '- SQL ve PostgreSQL ile veri ambarı tasarımı, sorgu optimizasyonu, partitioning.', '- Python ile temel veri temizleme betikleri.',
    '## Projeler', '- Satış Veri Ambarı: yıldız şema, materialized view, indeksleme.', '- Stok Tahmin Panosu: SQL ve Power BI.',
    '## Eğitim', 'ODTÜ - Bilgisayar Mühendisligi (2015 - 2020)', '## Yetenekler', 'SQL, PostgreSQL, Veritabanı Optimizasyonu, Veri Modelleme, Python, Power BI, Problem Çözme'],
  'ece.demir@example.com': ['E-posta: ece.demir@example.com | Izmir', '## Özet', 'Operasyon analitiği alanında 3 yıllık deneyim. Python ve SQL ile karar destek raporları.',
    '## İş Deneyimi', 'Operasyon Analisti - Lojistik A.S. (2023 - Günümüz)', '- Python ile rota verisi analitiği ve vaka analizi raporları.', '- SQL sorgulari ile haftalik KPI panoları.',
    '## Projeler', '- Teslimat Gecikme Analizi: Python, Pandas, kök neden analizi ve problem çözme.',
    '## Eğitim', 'Ege Üniversitesi - İstatistik (2018 - 2022)', '## Yetenekler', 'Python, Pandas, SQL, İstatistik, Vaka Analizi, Excel'],
  'burak.demir@example.com': ['E-posta: burak.demir@example.com | Bursa', '## Özet', 'Yeni mezun, veri analitiği alanında staj deneyimi.',
    '## İş Deneyimi', 'Stajyer Veri Analisti - Otomotiv A.S. (2025, 6 ay)', '- Python ile ETL ve veri temizleme.', '- SQL ile normalize tablolarda raporlama.',
    '## Projeler', '- Bitirme Projesi: Python ile üretim hattı verisi analitiği.',
    '## Eğitim', 'Uludag Üniversitesi - Bilgisayar Mühendisligi (2021 - 2025)', '## Yetenekler', 'Python, SQL, Excel, Git'],
  'selin.arslan@example.com': ['E-posta: selin.arslan@example.com | Istanbul', '## Özet', 'Pazarlama analitiği ve Python ile veri analitiği deneyimi olan analist.',
    '## İş Deneyimi', 'Pazarlama Analisti - E-ticaret (2022 - Günümüz)', '- Python ile kampanya verisi analitiği, A/B test analizleri.', '- Problem çözme ve vaka analizi atölyeleri.',
    '## Projeler', '- Müşteri Segmentasyonu: Python, K-means.',
    '## Eğitim', 'Marmara Üniversitesi - Ekonometri (2017 - 2021)', '## Yetenekler', 'Python, Pandas, Veri Görselleştirme, Problem Çözme, Vaka Analizi']
};

// ---------------------------------------------------------------- ana akış
export async function seedRichDemo() {
  await transaction(async client => {
    const org = (await client.query<{ id: string }>("SELECT id FROM organizations WHERE name = 'Atlas Teknoloji A.Ş.' LIMIT 1")).rows[0];
    if (!org) throw new Error('Önce server/seed-pdf-demo.ts çalıştırılmalı.');
    const orgId = org.id;
    const admin = (await client.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = 'admin@atlasteknoloji.com'")).rows[0].id;
    const recruiter = (await client.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = 'ik@atlasteknoloji.com'")).rows[0]?.id || admin;

    // ---------- 1) Veri Analisti: eksik transkript, puan ve CV'lerin tamamlanması
    const veri = (await client.query<{ id: string }>("SELECT id FROM positions WHERE organization_id = $1 AND title = 'Veri Analisti'", [orgId])).rows[0];
    if (!veri) throw new Error('Veri Analisti pozisyonu bulunamadı.');
    const vReqs = await requirementsOf(client, veri.id);
    const Q = {
      py: 'Özgeçmişinizdeki finansal analiz projesinde yüksek hacimli veriyi Pandas ile nasıl işlediniz? Karşılaştığınız performans darboğazlarını nasıl çözdünüz?',
      sql: 'Milyonlarca satırlık tablolarda JOIN ve GROUP BY sorgularını hızlandırmak için EXPLAIN ANALYZE çıktısını nasıl yorumlarsınız?',
      prob: 'Üretimde beklenmeyen bir aykırı değer tespit edildiğinde kök neden analizini adım adım nasıl yürütürsünüz?'
    };
    const veriTurns: Record<string, Turn[]> = {
      'ayse.yilmaz@example.com': [
        { req: 0, ai: Q.py, answer: 'Python ile genelde veri temizleme betikleri yazdım. Büyük dosyaları okurken read_csv ile parça parça okumayı kullandım ama ileri seviye vektörizasyon tecrübem sınırlı.' },
        { req: 1, ai: Q.sql, answer: 'Önce seq scan yapılan düğümleri ve tahmini/gerçek satır farkını incelerim. Satış veri ambarında tarih bazlı partitioning ve kapsayan indekslerle rapor sorgusunu 38 saniyeden 1,9 saniyeye indirdim.' },
        { req: 1, ai: 'Partitioning yaparken hangi anahtar ve stratejiyi seçtiniz, bakım maliyetini nasıl yönettiniz?', answer: 'Aylık range partitioning seçtim; eski bölümleri otomatik detach eden bir bakım işi yazdım ve materialized view yenilemesini gece penceresine aldım.', followup: true },
        { req: 2, ai: Q.prob, answer: 'Önce verinin kaynağını ve son değişiklikleri kontrol ederim, ardından aynı dönemi geçmiş verilerle karşılaştırırım. Stok panosunda bir ETL değişikliğinin çift kayıt ürettiğini bu şekilde bulduk.' },
        { req: null, ai: 'Soru-cevap bölümü tamamlandı. Şimdi uygulamalı SQL görevine geçebilirsiniz.' }
      ],
      'ece.demir@example.com': [
        { req: 0, ai: Q.py, answer: 'Rota verisinde Pandas groupby ve merge işlemlerini kullandım. Bellek sorunlarında veri tiplerini kategoriye çevirerek iyileştirme yaptım.' },
        { req: 1, ai: Q.sql, answer: 'EXPLAIN çıktısında maliyeti yüksek düğümlere bakarım. KPI panosu için müşteri ve tarih alanlarında composite index oluşturdum, sorgu belirgin şekilde hızlandı.' },
        { req: 1, ai: 'Composite index sütun sırasını neye göre belirlediniz?', answer: 'Filtrede eşitlikle kullanılan müşteri alanını başa, aralık sorgusu yapılan tarihi sona koydum.', followup: true },
        { req: 2, ai: Q.prob, answer: 'Teslimat gecikmelerinde önce veriyi segmentlere ayırdım, gecikmenin belirli bir depoda yoğunlaştığını gördüm ve vardiya değişim saatleriyle ilişkisini gösterdim.' },
        { req: null, ai: 'Soru-cevap bölümü tamamlandı. Şimdi uygulamalı SQL görevine geçebilirsiniz.' }
      ],
      'selin.arslan@example.com': [
        { req: 0, ai: Q.py, answer: 'Kampanya verisinde Pandas ve NumPy ile A/B test analizleri yaptım; tekrar eden hesapları vektörize ederek rapor süresini kısalttım.' },
        { req: 1, ai: Q.sql, answer: '' },
        { req: 2, ai: Q.prob, answer: 'Segmentasyon sonuçlarında bir aykırılık gördüğümde önce veri sözlüğüne ve toplama adımına dönerim; hatanın para birimi dönüşümünden kaynaklandığını bu yolla bulmuştum.' },
        { req: null, ai: 'Bağlantı kesintisi nedeniyle SQL bölümüne ait kayıt alınamadı. Görüşme tamamlandı olarak işaretlendi.' }
      ],
      'deniz.yilmaz@example.com': []
    };
    // Selin: SQL sorusu cevaplanmadı (bağlantı kesintisi) — boş cevap kaydedilmez.
    veriTurns['selin.arslan@example.com'][1] = { req: 1, ai: Q.sql + ' (Bağlantı kesildi — cevap alınamadı)' };

    for (const [email, turns] of Object.entries(veriTurns)) {
      const app = await appIdFor(client, veri.id, email);
      if (!app?.session_id) continue;
      const name = (await client.query<{ candidate_name: string }>('SELECT candidate_name FROM applications WHERE id = $1', [app.id])).rows[0].candidate_name;
      const byReq = turns.length ? await ensureTurns(client, app.session_id, vReqs, turns) : {};
      if (email === 'deniz.yilmaz@example.com') {
        const has3 = (await client.query<{ c: number }>("SELECT count(*)::int AS c FROM interview_turns WHERE session_id = $1 AND requirement_id = $2", [app.session_id, vReqs[2].id])).rows[0].c;
        if (!has3) {
          await client.query(`INSERT INTO interview_turns (id, session_id, turn_number, speaker, requirement_id, question_text, transcript_text, audio_timestamp_start, audio_timestamp_end)
            VALUES ($1, $2, 3, 'candidate', $3, $4, $5, 62, 91)`, [newId(), app.session_id, vReqs[2].id, vReqs[2].label,
            'Anomali uyarısı geldiğinde önce veri hattındaki son değişiklikleri ve kaynak sistem loglarını kontrol ederim. Bir keresinde kur dönüşümünün iki kez uygulandığını, günlük toplamları önceki haftayla karşılaştırarak bulduk ve otomatik doğrulama testi ekledik.']);
        }
      }
      if (email === 'ece.demir@example.com') {
        await ensureAssessments(client, orgId, app.id, app.session_id, vReqs, [
          { score: 70, rationale: 'Pandas ile veri işleme ve tip optimizasyonu doğru, ancak büyük veri ölçeğinde deneyim sınırlı.', strengths: ['Pandas groupby/merge hakimiyeti'], improvements: ['Büyük veri işleme ve vektörizasyon'] },
          { score: 75, rationale: 'Composite index sütun sıralamasını doğru gerekçelendirdi; EXPLAIN yorumu temel seviyede.', strengths: ['İndeks tasarımı gerekçesi'], improvements: ['EXPLAIN ANALYZE derinliği'] },
          { score: 70, rationale: 'Kök neden analizinde segmentasyon yaklaşımı sistematik.', strengths: ['Veriyle hipotez doğrulama'], improvements: ['Önleyici izleme önerileri'] }
        ], byReq, { strengths: ['Dengeli analitik yaklaşım'], improvements: ['Büyük veri işleme'] });
      }
      // Ayşe ve Selin için var olan puanlara transkript kanıtı bağlanır.
      if (email === 'ayse.yilmaz@example.com' || email === 'selin.arslan@example.com') {
        for (const [i, turnId] of Object.entries(byReq)) {
          const asm = (await client.query<{ id: string; score: string | null }>('SELECT id, score FROM assessments WHERE application_id = $1 AND requirement_id = $2 AND NOT is_overall', [app.id, vReqs[Number(i)].id])).rows[0];
          if (!asm || asm.score === null) continue;
          const ev = (await client.query('SELECT 1 FROM evidence_items WHERE assessment_id = $1', [asm.id])).rows[0];
          if (ev) continue;
          const turn = (await client.query<{ transcript_text: string; audio_timestamp_start: string; audio_timestamp_end: string }>('SELECT transcript_text, audio_timestamp_start, audio_timestamp_end FROM interview_turns WHERE id = $1', [turnId])).rows[0];
          await client.query(`INSERT INTO evidence_items (id, assessment_id, turn_id, video_timestamp_start, video_timestamp_end, quote, explanation) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [newId(), asm.id, turnId, turn.audio_timestamp_start, turn.audio_timestamp_end, turn.transcript_text, `${vReqs[Number(i)].label} ölçütüne doğrudan kanıt.`]);
        }
      }
      if (email === 'deniz.yilmaz@example.com') {
        const asm = (await client.query<{ id: string }>('SELECT id FROM assessments WHERE application_id = $1 AND requirement_id = $2 AND NOT is_overall', [app.id, vReqs[2].id])).rows[0];
        const turn = (await client.query<{ id: string; transcript_text: string }>('SELECT id, transcript_text FROM interview_turns WHERE session_id = $1 AND requirement_id = $2', [app.session_id, vReqs[2].id])).rows[0];
        if (asm && turn && !(await client.query('SELECT 1 FROM evidence_items WHERE assessment_id = $1', [asm.id])).rows[0]) {
          await client.query(`INSERT INTO evidence_items (id, assessment_id, turn_id, video_timestamp_start, video_timestamp_end, quote, explanation) VALUES ($1, $2, $3, 62, 91, $4, $5)`,
            [newId(), asm.id, turn.id, turn.transcript_text, 'Kök neden analizi yetkinliğine doğrudan kanıt.']);
        }
      }
      await ensureCv(client, orgId, recruiter, app.id, 'Veri Analisti', vReqs, name, cvVeri[email]);
    }
    // Ayşe ve Ece için görev teslimi (raporda uygulamalı görev bölümü dolu görünsün)
    for (const email of ['ayse.yilmaz@example.com', 'ece.demir@example.com']) {
      const app = await appIdFor(client, veri.id, email);
      if (!app?.session_id) continue;
      await client.query(`INSERT INTO task_submissions (id, session_id, application_id, task_type, code_content, explanation_text, execution_output)
        VALUES ($1, $2, $3, 'sql', $4, $5, NULL) ON CONFLICT (session_id) DO NOTHING`, [newId(), app.session_id, app.id,
        `WITH son_alti_ay AS (\n  SELECT customer_id, id, amount FROM orders\n  WHERE created_at >= now() - interval '6 months'\n)\nSELECT c.id, c.name, COUNT(o.id) AS total_orders, ROUND(AVG(o.amount), 2) AS avg_amount\nFROM customers c\nJOIN son_alti_ay o ON o.customer_id = c.id\nGROUP BY c.id, c.name\nHAVING COUNT(o.id) > 2 AND SUM(o.amount) > 1000\nORDER BY avg_amount DESC;`,
        'Son 6 ayı CTE ile ayırdım, toplam harcama koşulunu HAVING içinde SUM ile uyguladım; orders(customer_id, created_at) üzerinde bileşik indeks önerdim.']);
    }

    // ---------- 2) İkinci pozisyon: Backend Geliştirici (Node.js)
    let backend = (await client.query<{ id: string }>("SELECT id FROM positions WHERE organization_id = $1 AND title = 'Backend Geliştirici (Node.js)'", [orgId])).rows[0];
    if (!backend) {
      const id = newId();
      const desc = 'Yüksek trafikli B2B platformumuz için Node.js ve TypeScript ile ölçeklenebilir REST servisleri geliştirecek, PostgreSQL veri modelini tasarlayacak ve test kültürünü güçlendirecek backend geliştirici arıyoruz.';
      await client.query(`INSERT INTO positions (id, organization_id, title, description, status, current_version, created_by_user_id, created_at)
        VALUES ($1, $2, 'Backend Geliştirici (Node.js)', $3, 'active', 1, $4, now() - interval '9 days')`, [id, orgId, desc, admin]);
      await client.query(`INSERT INTO position_versions (position_id, organization_id, version_no, title, description, created_by_user_id, created_at)
        VALUES ($1, $2, 1, 'Backend Geliştirici (Node.js)', $3, $4, now() - interval '9 days')`, [id, orgId, desc, admin]);
      const reqs: [string, boolean, number][] = [['Node.js ve TypeScript', true, 35], ['Veritabanı Tasarımı (PostgreSQL)', true, 25], ['Sistem Tasarımı ve Ölçeklenebilirlik', true, 25], ['Test ve Kod Kalitesi', false, 15]];
      for (const [i, [label, required, weight]] of reqs.entries()) {
        await client.query(`INSERT INTO position_requirements (id, organization_id, position_id, version_no, label, required, weight, sort_order) VALUES ($1, $2, $3, 1, $4, $5, $6, $7)`,
          [newId(), orgId, id, label, required, weight, i + 1]);
      }
      backend = { id };
    }
    const bReqs = await requirementsOf(client, backend.id);
    const bq = [
      'Projelerinizden birinde Node.js ile yüksek eşzamanlı istekleri nasıl yönettiniz? Event loop’u bloklayan işleri nasıl tespit ettiniz?',
      'Çok kiracılı (multi-tenant) bir sistem için PostgreSQL şemasını nasıl tasarlarsınız? Veri izolasyonunu nasıl garanti edersiniz?',
      'Günde 10 milyon istek alan bir bildirim servisini nasıl tasarlardınız? Darboğazlar ve ölçekleme stratejiniz nedir?',
      'Kod kalitesini korumak için hangi test katmanlarını kullanıyorsunuz? Flaky testlerle nasıl başa çıktınız?'
    ];
    if (!(await client.query('SELECT 1 FROM interview_plans WHERE position_id = $1', [backend.id])).rows[0]) {
      const questions = bReqs.map((r, i) => ({ id: newId(), requirement_id: r.id, requirement_label: r.label, order: i + 1, question_text: bq[i],
        followup_template: ['Worker thread veya kuyruk tercihinizin gerekçesi neydi?', 'Row-Level Security ile uygulama katmanı filtreleme arasında nasıl seçim yaptınız?', 'Tutarlılık ve kullanılabilirlik arasındaki dengeyi nasıl kurdunuz?', 'Test kapsamını hangi metriklerle takip ettiniz?'][i] }));
      const task = { title: 'Backend Uygulamalı Kodlama Görevi', task_type: 'coding', instructions: 'Verilen görev listesini aktif olanlar ve önceliğe göre filtreleyip sıralayan, O(n log n) karmaşıklıkta bir fonksiyon yazın ve yaklaşımınızı açıklayın.',
        initial_code: 'function optimizeWorkflow(tasks) {\n  // Çözümünüzü buraya yazın\n}', sample_data: [] };
      await client.query(`INSERT INTO interview_plans (id, organization_id, position_id, position_version, rubric_version, questions, task_template, is_approved, approved_by_user_id, approved_at)
        VALUES ($1, $2, $3, 1, 1, $4, $5, true, $6, now() - interval '8 days')`, [newId(), orgId, backend.id, JSON.stringify(questions), JSON.stringify(task), admin]);
      await client.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale, created_at)
        VALUES ($1, $2, $3, 'interview_plan_approved', 'position', $4, '{"is_approved": true}', 'Backend Geliştirici mülakat planı ve kodlama görevi onaylandı.', now() - interval '8 days')`, [newId(), orgId, admin, backend.id]);
    }

    type BackendCandidate = { email: string; name: string; status: string; days: number; cv: string[]; scores?: Score[]; answers?: string[]; invited?: boolean; strengths?: string[]; improvements?: string[] };
    const backendCandidates: BackendCandidate[] = [
      { email: 'mert.kaya@example.com', name: 'Mert Kaya', status: 'completed', days: 4,
        cv: ['E-posta: mert.kaya@example.com | Istanbul', '## Özet', '6 yıllık backend geliştirici. Node.js ve TypeScript ile mikroservis ve sistem tasarımı deneyimi.', '## İş Deneyimi', 'Kıdemli Backend Geliştirici - Ödeme Sistemleri A.S. (2021 - Günümüz)', '- Node.js, TypeScript, PostgreSQL ile günde 20M istek işleyen ödeme servisi.', '- Veritabanı tasarımı, Row-Level Security ile çok kiracılı izolasyon.', '- Jest ve Testcontainers ile test ve kod kalitesi standartları.', '## Projeler', '- Bildirim Servisi: Kafka ve Redis ile ölçeklenebilirlik ve sistem tasarımı.', '## Eğitim', 'İTÜ - Bilgisayar Mühendisligi (2014 - 2019)', '## Yetenekler', 'Node.js, TypeScript, PostgreSQL, Veritabanı Tasarımı, Sistem Tasarımı, Redis, Kafka, Docker, Test, Jest'],
        answers: ['Ödeme servisinde CPU yoğun imza doğrulamalarını worker thread havuzuna taşıdık; event loop gecikmesini clinic.js ve OpenTelemetry metrikleriyle izleyerek p99 gecikmeyi 180 ms’den 40 ms’ye düşürdük.', 'Her tabloda organization_id taşıyıp birleşik yabancı anahtar kullandım, ikinci savunma hattı olarak Row-Level Security ekledim. Uygulama rolü BYPASSRLS olmadan çalışıyor.', 'İstekleri API katmanında kuyruğa yazar, tüketicileri yatay ölçeklerdim. Kafka bölümlendirmesini kullanıcı kimliğine göre yapar, Redis ile tekrar gönderimi engellerdim.', 'Birim testlerde iş kurallarını, entegrasyonda Testcontainers ile gerçek PostgreSQL’i kullanıyoruz. Flaky testleri karantina etiketiyle ayırıp kök nedenlerini haftalık çözüyoruz.'],
        scores: [
          { score: 92, rationale: 'Event loop ölçümü ve worker thread kararını somut metriklerle gerekçelendirdi.', strengths: ['Performans ölçümüne dayalı karar'], improvements: [] },
          { score: 88, rationale: 'Çok kiracılı izolasyonu hem şema hem RLS düzeyinde doğru kurguladı.', strengths: ['RLS ile savunma derinliği'], improvements: ['İndeks bakım stratejisi'] },
          { score: 84, rationale: 'Ölçekleme ve idempotency yaklaşımı güçlü; maliyet tahmini eksik.', strengths: ['Kuyruk tabanlı mimari'], improvements: ['Kapasite planlama hesapları'] },
          { score: 80, rationale: 'Test piramidini ve flaky test yönetimini net anlattı.', strengths: ['Testcontainers kullanımı'], improvements: ['Sözleşme testleri'] }
        ], strengths: ['Güçlü sistem tasarımı', 'Ölçüme dayalı performans iyileştirme'], improvements: ['Kapasite planlama'] },
      { email: 'zeynep.aksoy@example.com', name: 'Zeynep Aksoy', status: 'completed', days: 3,
        cv: ['E-posta: zeynep.aksoy@example.com | Ankara', '## Özet', '3 yıllık full-stack geliştirici; Node.js ve TypeScript ile REST API geliştirme.', '## İş Deneyimi', 'Yazılım Geliştirici - SaaS Startup (2023 - Günümüz)', '- Node.js, Express ve TypeScript ile REST servisleri.', '- PostgreSQL veritabanı tasarımı ve migration yönetimi.', '## Projeler', '- Randevu Sistemi: Node.js, PostgreSQL, React.', '## Eğitim', 'Hacettepe Üniversitesi - Bilgisayar Mühendisligi (2018 - 2022)', '## Yetenekler', 'Node.js, TypeScript, Express, PostgreSQL, React, Git'],
        answers: ['Express servisinde ağır rapor üretimini arka plan işine aldık; event loop gecikmesini ölçmedik ama zaman aşımları azaldı.', 'Her sorguya organization_id filtresi ekleyerek izolasyon sağladım. RLS kullanmadım ama ara katmanda kontrol yaptım.', 'Yük dengeleyici arkasında birden çok Node süreci çalıştırır, veritabanını okuma replikalarıyla ölçeklerdim.', 'Daha çok birim test yazıyorum; entegrasyon testlerimiz sınırlı.'],
        scores: [
          { score: 72, rationale: 'Arka plan işine taşıma kararı doğru; ölçüm ve gözlem eksik.', strengths: ['Pratik çözüm odaklılık'], improvements: ['Performans ölçümü'] },
          { score: 65, rationale: 'Uygulama katmanında filtreleme anlatıldı; tek hata noktası riski tartışılmadı.', strengths: ['Temel izolasyon farkındalığı'], improvements: ['Veritabanı düzeyinde izolasyon (RLS)'] },
          { score: 60, rationale: 'Ölçekleme yaklaşımı genel düzeyde kaldı; kuyruk ve idempotency ele alınmadı.', strengths: ['Yatay ölçekleme bilgisi'], improvements: ['Dağıtık sistem desenleri'] },
          { score: 55, rationale: 'Test stratejisi birim testle sınırlı.', strengths: ['Birim test alışkanlığı'], improvements: ['Entegrasyon ve uçtan uca test'] }
        ], strengths: ['Hızlı ürün geliştirme'], improvements: ['Sistem tasarımı derinliği', 'Test stratejisi'] },
      { email: 'emre.sahin@example.com', name: 'Emre Şahin', status: 'completed', days: 2,
        cv: ['E-posta: emre.sahin@example.com | Izmir', '## Özet', '5 yıllık backend geliştirici; Node.js, TypeScript ve PostgreSQL ile e-ticaret altyapısı.', '## İş Deneyimi', 'Backend Geliştirici - E-ticaret A.S. (2020 - Günümüz)', '- Node.js ve TypeScript ile sipariş servisi; PostgreSQL veritabanı tasarımı.', '- Sistem tasarımı: önbellek katmanı ve ölçeklenebilirlik iyileştirmeleri.', '## Projeler', '- Kampanya Motoru: Redis, PostgreSQL, test otomasyonu.', '## Eğitim', 'Dokuz Eylül Üniversitesi - Bilgisayar Mühendisligi (2015 - 2019)', '## Yetenekler', 'Node.js, TypeScript, PostgreSQL, Redis, Docker, Test, Veritabanı Tasarımı, Sistem Tasarımı'],
        answers: ['Kampanya dönemlerinde JSON serileştirmenin event loop’u bloklattığını profil çıkararak bulduk, akış tabanlı serileştirmeye geçtik.', 'Kiracı başına şema yerine paylaşımlı şema ve organization_id seçtim; kritik tablolarda RLS politikaları yazdık.', 'Yazma yolunu kuyrukla ayırır, okuma için önbellek ve replika kullanırdım. Bildirimleri öncelik kuyruklarına bölerdim.', 'Birim, entegrasyon ve kritik akışlar için uçtan uca testler kullanıyoruz; flaky testleri yeniden deneme yerine kök nedenle çözmeye çalışıyoruz.'],
        scores: [
          { score: 85, rationale: 'Profil çıkararak bloklama tespiti ve çözümü somut.', strengths: ['Profil tabanlı hata ayıklama'], improvements: [] },
          { score: 78, rationale: 'Paylaşımlı şema ve RLS seçimini gerekçelendirdi.', strengths: ['Şema stratejisi gerekçesi'], improvements: ['Kiracı bazlı yedekleme senaryosu'] },
          { score: 80, rationale: 'Okuma/yazma ayrımı ve öncelik kuyrukları doğru.', strengths: ['CQRS benzeri ayrım'], improvements: ['Gözlemlenebilirlik metrikleri'] },
          { score: 76, rationale: 'Test katmanları dengeli.', strengths: ['Kök neden odaklı test kültürü'], improvements: ['Mutasyon testi'] }
        ], strengths: ['Dengeli ve olgun backend yetkinliği'], improvements: ['Gözlemlenebilirlik'] },
      { email: 'can.ozturk@example.com', name: 'Can Öztürk', status: 'invited', days: 1, invited: true,
        cv: ['E-posta: can.ozturk@example.com | Eskisehir', '## Özet', '2 yıllık Node.js geliştirici.', '## İş Deneyimi', 'Junior Backend Geliştirici - Ajans (2024 - Günümüz)', '- Node.js ve TypeScript ile API geliştirme, PostgreSQL sorguları.', '## Eğitim', 'Anadolu Üniversitesi - Bilgisayar Mühendisligi (2019 - 2023)', '## Yetenekler', 'Node.js, TypeScript, PostgreSQL, Git'] },
      { email: 'irem.koc@example.com', name: 'İrem Koç', status: 'created', days: 0,
        cv: ['E-posta: irem.koc@example.com | Istanbul', '## Özet', 'Java ve Spring Boot ile 4 yıllık backend deneyimi; Node.js deneyimi sınırlı.', '## İş Deneyimi', 'Backend Geliştirici - Banka (2021 - Günümüz)', '- Java, Spring Boot, Oracle veritabanı.', '## Eğitim', 'Yıldız Teknik Üniversitesi - Bilgisayar Mühendisligi (2016 - 2021)', '## Yetenekler', 'Java, Spring Boot, Oracle, Kafka'] }
    ];

    for (const c of backendCandidates) {
      const candId = await ensureCandidate(client, c.email, c.name);
      let app = await appIdFor(client, backend.id, c.email);
      if (!app) {
        const appId = newId();
        await client.query(`INSERT INTO applications (id, organization_id, position_id, position_version, candidate_id, candidate_name, status, created_at)
          VALUES ($1, $2, $3, 1, $4, $5, $6, now() - ($7 || ' days')::interval - interval '2 days')`, [appId, orgId, backend.id, candId, c.name, c.status, String(c.days)]);
        app = { id: appId, session_id: null };
      }
      await ensureCv(client, orgId, recruiter, app.id, 'Backend Geliştirici (Node.js)', bReqs, c.name, c.cv);
      if (c.invited && !(await client.query('SELECT 1 FROM invitations WHERE application_id = $1', [app.id])).rows[0]) {
        const invId = newId();
        await client.query(`INSERT INTO invitations (id, organization_id, application_id, position_id, position_version, token_hash, estimated_minutes, expires_at, created_by_user_id, status, delivery_status)
          VALUES ($1, $2, $3, $4, 1, $5, 45, now() + interval '6 days', $6, 'prepared', 'not_sent')`, [invId, orgId, app.id, backend.id, invitationHash(invId), recruiter]);
      }
      if (c.scores && c.answers) {
        let sessionId = app.session_id;
        if (!sessionId) {
          sessionId = newId();
          await client.query(`INSERT INTO interview_sessions (id, organization_id, application_id, candidate_id, status, current_step, started_at, completed_at, duration_seconds, current_question_index)
            VALUES ($1, $2, $3, $4, 'completed', 'completed', now() - ($5 || ' days')::interval, now() - ($5 || ' days')::interval + interval '42 minutes', $6, 4)`,
            [sessionId, orgId, app.id, candId, String(c.days), 2280 + c.days * 90]);
        }
        const turns: Turn[] = bReqs.map((_, i) => ({ req: i, ai: bq[i], answer: c.answers![i] }));
        turns.push({ req: null, ai: 'Soru-cevap bölümü tamamlandı. Şimdi uygulamalı kodlama görevine geçebilirsiniz.' });
        const byReq = await ensureTurns(client, sessionId, bReqs, turns);
        await ensureAssessments(client, orgId, app.id, sessionId, bReqs, c.scores, byReq, { strengths: c.strengths || [], improvements: c.improvements || [] });
        await client.query(`INSERT INTO task_submissions (id, session_id, application_id, task_type, code_content, explanation_text, execution_output)
          VALUES ($1, $2, $3, 'coding', $4, $5, NULL) ON CONFLICT (session_id) DO NOTHING`, [newId(), sessionId, app.id,
          'function optimizeWorkflow(tasks) {\n  return tasks\n    .filter(t => t.active)\n    .sort((a, b) => b.priority - a.priority || a.id - b.id);\n}',
          'Önce aktif görevleri filtreledim (O(n)), ardından önceliğe göre kararlı sıralama yaptım (O(n log n)); eşit öncelikte kimliğe göre sıralayarak deterministik sonuç elde ettim.']);
      }
    }

    // ---------- 3) Taslak pozisyon (pozisyon yaşam döngüsünü göstermek için)
    if (!(await client.query("SELECT 1 FROM positions WHERE organization_id = $1 AND title = 'Ürün Yöneticisi (B2B SaaS)'", [orgId])).rows[0]) {
      const id = newId();
      const desc = 'B2B SaaS ürünümüzün yol haritasını müşteri verisiyle yönetecek, mühendislik ve tasarım ekipleriyle birlikte çalışacak ürün yöneticisi.';
      await client.query(`INSERT INTO positions (id, organization_id, title, description, status, current_version, created_by_user_id, created_at) VALUES ($1, $2, 'Ürün Yöneticisi (B2B SaaS)', $3, 'draft', 1, $4, now() - interval '1 day')`, [id, orgId, desc, admin]);
      await client.query(`INSERT INTO position_versions (position_id, organization_id, version_no, title, description, created_by_user_id) VALUES ($1, $2, 1, 'Ürün Yöneticisi (B2B SaaS)', $3, $4)`, [id, orgId, desc, admin]);
      for (const [i, [label, required, weight]] of ([['Ürün Stratejisi ve Yol Haritası', true, 40], ['Veriyle Karar Verme', true, 35], ['Paydaş İletişimi', false, 25]] as [string, boolean, number][]).entries()) {
        await client.query(`INSERT INTO position_requirements (id, organization_id, position_id, version_no, label, required, weight, sort_order) VALUES ($1, $2, $3, 1, $4, $5, $6, $7)`, [newId(), orgId, id, label, required, weight, i + 1]);
      }
    }

    // ---------- 4) Denetim izi örnekleri
    if (!(await client.query("SELECT 1 FROM audit_logs WHERE organization_id = $1 AND action = 'cv_batch_analyzed'", [orgId])).rows[0]) {
      await client.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, new_values, rationale, created_at) VALUES
        ($1, $2, $3, 'cv_batch_analyzed', 'position', $4, '{"count": 5}', 'Backend Geliştirici adaylarının CV ön elemesi tamamlandı.', now() - interval '3 days'),
        ($5, $2, $3, 'invitation_prepared', 'invitation', $4, '{"candidate": "Can Öztürk"}', 'Can Öztürk için mülakat daveti hazırlandı.', now() - interval '20 hours')`,
        [newId(), orgId, recruiter, backend.id, newId()]);
    }

    // ---------- 5) Davet tarihleri: davet, mülakattan önce oluşturulmuş olmalı (analitikte "davetten mülakata" süresi)
    await client.query(`UPDATE invitations i SET created_at = s.started_at - interval '26 hours'
      FROM interview_sessions s WHERE s.application_id = i.application_id AND i.organization_id = $1
        AND s.started_at IS NOT NULL AND i.created_at > s.started_at`, [orgId]);

    // Oturum zamanları tutarlı olsun: bitiş = başlangıç + süre; tur kayıt zamanları oturum süresine yayılır.
    await client.query(`UPDATE interview_sessions SET completed_at = started_at + make_interval(secs => duration_seconds)
      WHERE organization_id = $1 AND started_at IS NOT NULL AND completed_at IS NOT NULL AND duration_seconds > 0
        AND completed_at <> started_at + make_interval(secs => duration_seconds)`, [orgId]);
    await client.query(`UPDATE applications a SET created_at = s.started_at - interval '2 days'
      FROM interview_sessions s WHERE s.application_id = a.id AND a.organization_id = $1 AND s.started_at IS NOT NULL AND a.created_at > s.started_at - interval '1 day'`, [orgId]);
    await client.query(`UPDATE invitations i SET created_at = s.started_at - interval '26 hours'
      FROM interview_sessions s WHERE s.application_id = i.application_id AND i.organization_id = $1
        AND s.started_at IS NOT NULL AND i.created_at > s.started_at`, [orgId]);
    await client.query(`UPDATE interview_turns t SET created_at = s.started_at
        + make_interval(secs => (t.turn_number - 1) * GREATEST(s.duration_seconds, 600)::numeric / GREATEST(c.n, 1) + CASE WHEN t.speaker = 'ai' THEN 0 ELSE 25 END)
      FROM interview_sessions s, LATERAL (SELECT count(*)::int AS n FROM interview_turns WHERE session_id = s.id) c
      WHERE t.session_id = s.id AND s.organization_id = $1 AND s.started_at IS NOT NULL`, [orgId]);

    // Mülakata girmiş her adayın bir daveti olmalı (davet → mülakat akışı).
    const noInvite = (await client.query<{ application_id: string; position_id: string; position_version: number; started_at: Date }>(`
      SELECT a.id AS application_id, a.position_id, a.position_version, s.started_at FROM applications a
      JOIN interview_sessions s ON s.application_id = a.id
      WHERE a.organization_id = $1 AND s.started_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM invitations i WHERE i.application_id = a.id)`, [orgId])).rows;
    for (const r of noInvite) {
      const invId = newId();
      await client.query(`INSERT INTO invitations (id, organization_id, application_id, position_id, position_version, token_hash, estimated_minutes, expires_at, created_by_user_id, status, delivery_status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, 45, $7::timestamptz + interval '6 days', $8, 'prepared', 'accepted', $7::timestamptz - interval '26 hours')`,
        [invId, orgId, r.application_id, r.position_id, r.position_version, invitationHash(invId), r.started_at, recruiter]);
    }

    // Tüm CV analizleri, saklanan PDF'ten güncel analiz motoruyla yeniden üretilir (elle yazılmış sonuç yok).
    const cvs = (await client.query<{ application_id: string; position_id: string; position_version: number; title: string; content: Buffer; uploaded_at: Date }>(`
      SELECT a.id AS application_id, a.position_id, a.position_version, pv.title, cv.content, cv.uploaded_at FROM cv_documents cv
      JOIN applications a ON a.id = cv.application_id
      JOIN position_versions pv ON pv.position_id = a.position_id AND pv.version_no = a.position_version
      WHERE a.organization_id = $1`, [orgId])).rows;
    for (const cv of cvs) {
      const reqs = (await client.query<Req>(`SELECT id, label, required, weight FROM position_requirements WHERE position_id = $1 AND version_no = $2 ORDER BY sort_order`, [cv.position_id, cv.position_version])).rows;
      const { text } = await extractTextFromPdf(cv.content);
      const analysis = await analyzeCvContent(text, reqs, cv.title);
      await client.query(`UPDATE cv_analyses SET match_status = $2, summary = $3, criteria_matches = $4, extracted_projects = $5, extracted_skills = $6, limitations = $7,
          analyzed_at = $8::timestamptz + interval '4 minutes' WHERE application_id = $1`,
        [cv.application_id, analysis.match_status, analysis.summary, JSON.stringify(analysis.criteria_matches), JSON.stringify(analysis.extracted_projects), JSON.stringify(analysis.extracted_skills), analysis.limitations, cv.uploaded_at]);
    }

    // ---------- 6) İnsan revizyonu örneği (APP-05): değerlendirici, Zeynep Aksoy'un en düşük yetkinlik puanını gerekçesiyle düzeltir
    const reviewer = (await client.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = 'degerlendirici@atlasteknoloji.com'")).rows[0]?.id || admin;
    const zeynep = (await client.query<{ id: string }>(`SELECT a.id FROM applications a WHERE a.organization_id = $1 AND a.candidate_name = 'Zeynep Aksoy' LIMIT 1`, [orgId])).rows[0];
    if (zeynep && !(await client.query("SELECT 1 FROM assessments WHERE application_id = $1 AND status = 'revised_by_human'", [zeynep.id])).rows[0]) {
      const target = (await client.query<{ id: string; score: string }>(`SELECT id, score FROM assessments WHERE application_id = $1 AND NOT is_overall AND score IS NOT NULL ORDER BY score ASC LIMIT 1`, [zeynep.id])).rows[0];
      if (target) {
        const oldScore = Number(target.score), newScore = Math.min(100, oldScore + 8);
        const note = 'Uygulamalı görevde eşit öncelikler için deterministik sıralama ve kenar durum açıklaması test bilincini gösteriyor; kural motoru bu kanıtı kaçırmış. Puan görev çıktısına dayanarak yükseltildi.';
        await client.query(`UPDATE assessments SET score = $1, status = 'revised_by_human', revised_by_user_id = $2, revised_at = now() - interval '5 hours', revision_note = $3 WHERE id = $4`, [newScore, reviewer, note, target.id]);
        await client.query(`INSERT INTO audit_logs (id, organization_id, user_id, action, entity_type, entity_id, old_values, new_values, rationale, created_at)
          VALUES ($1, $2, $3, 'assessment_revision', 'assessment', $4, $5, $6, $7, now() - interval '5 hours')`,
          [newId(), orgId, reviewer, target.id, JSON.stringify({ score: oldScore }), JSON.stringify({ score: newScore }), note]);
        const parts = (await client.query<{ score: string | null; weight: string }>('SELECT score, weight FROM assessments WHERE application_id = $1 AND NOT is_overall', [zeynep.id])).rows;
        if (parts.every(x => x.score !== null)) {
          const overall = Math.round(parts.reduce((t, x) => t + Number(x.score) * Number(x.weight) / 100, 0) * 10) / 10;
          await client.query(`UPDATE assessments SET score = $1, status = 'revised_by_human', revised_at = now() - interval '5 hours' WHERE application_id = $2 AND is_overall`, [overall, zeynep.id]);
        }
      }
    }

    // ---------- 7) Uygulamalı görevler (#2, #37): SQL planlarına beklenen çözüm; teslimler gerçek çıktıyla
    const seededRef = `SELECT c.id, c.name, COUNT(*) AS total_orders, ROUND(AVG(o.amount), 2) AS avg_amount
FROM customers c JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= now() - interval '6 months'
GROUP BY c.id, c.name
HAVING COUNT(*) > 2 AND SUM(o.amount) > 1000;`;
    await client.query(`UPDATE interview_plans SET task_template = task_template || jsonb_build_object('reference_sql', CASE WHEN task_template->>'instructions' LIKE '%1000 TL%' THEN $1::text ELSE $2::text END)
      WHERE organization_id = $3 AND task_template->>'task_type' = 'sql' AND NOT (task_template ? 'reference_sql')`, [seededRef, DEFAULT_SQL_REFERENCE, orgId]);
    const subs = (await client.query<{ id: string; task_type: string; code_content: string; ref: string | null }>(`
      SELECT ts.id, ts.task_type, ts.code_content, (SELECT ip.task_template->>'reference_sql' FROM interview_plans ip
        WHERE ip.position_id = a.position_id AND ip.position_version = a.position_version ORDER BY ip.created_at DESC LIMIT 1) AS ref
      FROM task_submissions ts JOIN applications a ON a.id = ts.application_id WHERE a.organization_id = $1`, [orgId])).rows;
    for (const sub of subs) {
      const output: string | null = sub.task_type === 'sql'
        ? sqlOutcomeText(await runSqlTask(sub.code_content, sub.ref), { showCheck: true })
        : null;
      await client.query('UPDATE task_submissions SET execution_output = $1 WHERE id = $2', [output, sub.id]);
    }

    // ---------- 8) KVKK rızası, gönüllü eşitlik beyanı, yayımlanmış geri bildirim ve örnek veri talebi (#42, #43, #72)
    await client.query(`UPDATE candidates c SET consent_version = '2026-12', consent_at = a.created_at + interval '5 minutes'
      FROM applications a WHERE a.candidate_id = c.id AND a.organization_id = $1 AND c.consent_version IS NULL`, [orgId]);
    // Kurgusal demo beyanları (aday adlarından türetilmez; sabit sıra ile dağıtılır).
    const genders = ['female', 'male', 'female', 'male', 'unspecified', 'female', 'male', 'male', 'female', 'other'];
    const ages = ['25-34', '25-34', '18-24', '35-44', '25-34', '25-34', '35-44', '18-24', '25-34', 'unspecified'];
    const cands = (await client.query<{ id: string }>(`SELECT DISTINCT c.id, c.email FROM candidates c JOIN applications a ON a.candidate_id = c.id
      WHERE a.organization_id = $1 ORDER BY c.email`, [orgId])).rows;
    for (const [i, c] of cands.entries()) {
      await client.query(`INSERT INTO candidate_demographics (candidate_id, gender, age_band) VALUES ($1, $2, $3) ON CONFLICT (candidate_id) DO NOTHING`,
        [c.id, genders[i % genders.length], ages[i % ages.length]]);
    }
    const ayse = (await client.query<{ id: string }>(`SELECT a.id FROM applications a JOIN candidates c ON c.id = a.candidate_id
      WHERE a.organization_id = $1 AND lower(c.email) = 'ayse.yilmaz@example.com' LIMIT 1`, [orgId])).rows[0];
    if (ayse) {
      await client.query(`UPDATE applications SET feedback_published_at = now() - interval '20 hours', feedback_published_by = $1,
        feedback_note = 'Görüşmedeki yapılandırılmış ve açık anlatımınız için teşekkür ederiz. Sonraki aşama hakkında bu hafta içinde bilgilendirileceksiniz.'
        WHERE id = $2 AND feedback_published_at IS NULL`, [recruiter, ayse.id]);
    }
    const mert = (await client.query<{ id: string }>(`SELECT c.id FROM candidates c JOIN applications a ON a.candidate_id = c.id
      WHERE a.organization_id = $1 AND a.candidate_name = 'Mert Kaya' LIMIT 1`, [orgId])).rows[0];
    if (mert && !(await client.query('SELECT 1 FROM data_requests WHERE candidate_id = $1', [mert.id])).rows[0]) {
      await client.query(`INSERT INTO data_requests (id, organization_id, candidate_id, request_type, candidate_note, created_at)
        VALUES ($1, $2, $3, 'erasure', 'Başka bir şirkette işe başladım; başvuru verilerimin silinmesini rica ederim.', now() - interval '2 days')`, [newId(), orgId, mert.id]);
    }
  });
  console.log('✓ Demo verisi tamamlandı: 3 pozisyon, 10 aday, transkriptler, kanıtlar, CV analizleri.');
}

if (process.argv[1]?.endsWith('seed-demo-zengin.ts')) {
  seedRichDemo().then(() => pool.end(), async e => { console.error(e); await pool.end(); process.exitCode = 1; });
}
