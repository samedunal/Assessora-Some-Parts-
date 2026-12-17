import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSqlResults, DEFAULT_SQL_REFERENCE } from './sql-task.ts';
import { runSqlTask, sqlOutcomeText } from './sql-runner.ts';
import { maskCandidateData, pseudonym, blindAppliesTo } from './blind-review.ts';
import { computeAdverseImpact } from './fairness.ts';
import { buildCandidateFeedback, bandFor } from './feedback.ts';
import { extractIdentity, cvFitScore } from './bulk-cv.ts';

test('#37 SQL: sütun adı ve sırası serbest; doğru sonuç eşleşir, eksik filtre yakalanır', () => {
  const ref = { fields: ['id', 'name', 'n', 'avg'], rows: [[6, 'Ayşe Çelik', 3, '5033.33'], [2, 'Zeynep Kaya', 5, '2296.00']] };
  const ok = compareSqlResults({ fields: ['name', 'id', 'a', 'cnt'], rows: [['Ayşe Çelik', 6, '5033.3333', 3], ['Zeynep Kaya', 2, '2296', 5]] }, ref, 'SELECT … ORDER BY avg DESC');
  assert.equal(ok.passed, true);
  const wrongOrder = compareSqlResults({ fields: ['id'], rows: [[2, 'Zeynep Kaya', 5, 2296], [6, 'Ayşe Çelik', 3, 5033.33]] }, ref, 'ORDER BY avg');
  assert.equal(wrongOrder.checks.find(c => c.label === 'Sıralama')?.ok, false);
  const extra = compareSqlResults({ fields: ['id'], rows: [[6, 'x', 3, 5033.33], [2, 'y', 5, 2296], [9, 'z', 1, 1500]] }, ref, 'SELECT 1');
  assert.equal(extra.passed, false);
  assert.equal(extra.checks.find(c => c.label === 'Sıralama'), undefined, 'ORDER BY yoksa sıralama denetlenmez');
});

test('#2 & #37: Aday SQL’i izole PGlite’ta çalışır; hata, süre sınırı ve dosya erişimi güvenle ele alınır', async () => {
  const good = await runSqlTask(DEFAULT_SQL_REFERENCE.replace('ORDER BY ortalama_tutar DESC;', 'ORDER BY 5 DESC;'), DEFAULT_SQL_REFERENCE);
  assert.equal(good.ok, true);
  assert.equal(good.check?.passed, true);
  assert.equal(good.totalRows, 6);
  const broken = await runSqlTask('SELEC 1');
  assert.equal(broken.ok, false);
  assert.match(broken.error || '', /syntax error/);
  const file = await runSqlTask("SELECT pg_read_file('/etc/passwd')");
  assert.equal(file.ok, false);
  const loop = await runSqlTask('SELECT count(*) FROM generate_series(1, 100000000000)');
  assert.equal(loop.ok, false);
  assert.match(loop.error || '', /süre sınırını aştı/);
  assert.match(sqlOutcomeText(good, { showCheck: true }), /EŞLEŞİYOR/);
  assert.doesNotMatch(sqlOutcomeText(good, { showCheck: false }), /karşılaştırma/, 'adaya beklenen çözüm sonucu gösterilmez');
});

test('#42 Kör değerlendirme: ad, e-posta, telefon ve dosya adı maskelenir; metindeki ad geçişleri de değişir', () => {
  const body = {
    application: { candidate_name: 'Ece Demir', candidate_email: 'ece@example.com', cv_filename: 'Ece_Demir_CV.pdf' },
    applications: [{ candidate_name: 'Ece Demir', email: 'ece@example.com' }],
    turns: [{ transcript_text: 'Ben Ece, telefonum 0532 111 22 33, e-postam ece@example.com.' }],
    team: [{ email: 'ik@sirket.com', role: 'admin' }]
  };
  const out = maskCandidateData(body, 'org-1');
  const alias = pseudonym('Ece Demir', 'org-1');
  assert.match(alias, /^Aday [0-9A-F]{4}$/);
  assert.equal(out.application.candidate_name, alias);
  assert.equal(out.applications[0].candidate_name, alias, 'aynı aday her ekranda aynı takma adı alır');
  assert.notEqual(out.applications[0].email, 'ece@example.com');
  assert.equal(out.application.cv_filename, 'CV.pdf');
  assert.doesNotMatch(JSON.stringify(out), /Ece|0532|ece@example/);
  assert.equal(pseudonym('Ece Demir', 'org-2') === alias, false, 'takma ad şirketler arasında ilişkilendirilemez');
  assert.equal(blindAppliesTo('reviewers', 'reviewer'), true);
  assert.equal(blindAppliesTo('reviewers', 'admin'), false);
  assert.equal(blindAppliesTo('all', 'admin'), true);
});

test('#42 4/5 kuralı: etki oranı < 0.8 işaretlenir; küçük ve belirtilmemiş gruplar karşılaştırılmaz', () => {
  const rows = [
    ...Array(10).fill(0).map((_, i) => ({ group: 'female', selected: i < 3 })), // %30
    ...Array(10).fill(0).map((_, i) => ({ group: 'male', selected: i < 6 })),   // %60
    { group: 'other', selected: true }, { group: 'other', selected: false },
    ...Array(5).fill(0).map(() => ({ group: 'unspecified', selected: true }))
  ];
  const r = computeAdverseImpact(rows);
  const g = Object.fromEntries(r.groups.map(x => [x.group, x]));
  assert.equal(g.male.status, 'reference');
  assert.equal(g.female.status, 'adverse');
  assert.equal(Math.round((g.female.impactRatio || 0) * 100), 50);
  assert.equal(g.other.status, 'insufficient');
  assert.equal(g.unspecified.status, 'insufficient');
  assert.equal(r.flagged, true);
  assert.equal(computeAdverseImpact(rows.filter(x => x.group !== 'female')).flagged, false);
});

test('#72 Adaya geri bildirim: seviye bantları, mod ayarı ve gelişim önerileri', () => {
  assert.equal(bandFor(85), 'strong'); assert.equal(bandFor(60), 'solid'); assert.equal(bandFor(59.9), 'developing'); assert.equal(bandFor(null), 'insufficient');
  const rows = [
    { label: 'SQL ve Veritabanı Optimizasyonu', score: 88, strengths: ['İndeks tasarımı'], improvements: ['Partitioning'], status: 'completed' },
    { label: 'Problem Çözme ve Vaka Analizi', score: null, strengths: [], improvements: [], status: 'incomplete_evidence' }
  ];
  const bands = buildCandidateFeedback(rows, 'bands', ' Teşekkürler ');
  assert.ok(bands);
  assert.equal(bands.competencies[0].score, null, 'bands modunda sayısal puan gösterilmez');
  assert.equal(bands.competencies[1].band_label, 'Yeterli kanıt toplanamadı');
  assert.ok(bands.competencies[0].tips.length >= 1 && /EXPLAIN|indeks|Pencere/i.test(bands.competencies[0].tips[0]));
  assert.equal(bands.note, 'Teşekkürler');
  assert.match(bands.summary, /SQL ve Veritabanı Optimizasyonu/);
  assert.equal(buildCandidateFeedback(rows, 'scores', null)?.competencies[0].score, 88);
  assert.equal(buildCandidateFeedback(rows, 'off', null), null);
});

test('#69 Toplu CV: kimlik CV’den okunur, uydurulmaz; uyum puanı ağırlıklıdır', () => {
  assert.deepEqual(extractIdentity('Nazli Ercan\nE-posta: Nazli.Ercan@Example.com | Istanbul\n## Özet'), { fullName: 'Nazli Ercan', email: 'nazli.ercan@example.com' });
  assert.deepEqual(extractIdentity('ÖZGEÇMİŞ\nAYŞE KARA\nayse@ornek.com'), { fullName: 'Ayşe Kara', email: 'ayse@ornek.com' });
  assert.equal(extractIdentity('Ozan Kılıç\nTel: 0555 000 00 00').email, null, 'e-posta yoksa null; aday oluşturulmaz');
  assert.equal(extractIdentity('ayse@ornek.com\nDeneyim', 'Mehmet_Can_Ozturk_CV.pdf').fullName, 'Mehmet Can Ozturk');
  const reqs = [{ id: 'a', weight: 50 }, { id: 'b', weight: 30 }, { id: 'c', weight: 20 }];
  const fit = cvFitScore([
    { requirement_id: 'a', match_level: 'full', required: true },
    { requirement_id: 'b', match_level: 'partial', required: true },
    { requirement_id: 'c', match_level: 'missing', required: true }
  ], reqs);
  assert.deepEqual(fit, { score: 65, missingRequired: 1, full: 1, partial: 1 });
});
