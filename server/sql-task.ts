// SQL görevi (C08 / TASK-01…05) için ortak veri seti ve sonuç karşılaştırması.
// Saf modül: Node'a özgü bağımlılık yoktur; sunucu, testler ve istemci aynı kodu kullanır.

/** Görev şablonundaki şemaya uyan, sınır durumları içeren deterministik örnek veri. */
export const SQL_TASK_SEED = `
CREATE TABLE customers (id integer PRIMARY KEY, name text NOT NULL, city text);
CREATE TABLE orders (id integer PRIMARY KEY, customer_id integer NOT NULL REFERENCES customers(id), amount numeric(10,2) NOT NULL, created_at timestamptz NOT NULL);
INSERT INTO customers (id, name, city) VALUES
 (1,'Ahmet Yılmaz','İstanbul'),(2,'Zeynep Kaya','Ankara'),(3,'Burak Demir','İzmir'),(4,'Elif Şahin','Bursa'),
 (5,'Mehmet Öz','İstanbul'),(6,'Ayşe Çelik','Antalya'),(7,'Can Aydın','Ankara'),(8,'Deniz Koç',NULL),
 (9,'Selin Arslan','İzmir'),(10,'Emre Kurt','Eskişehir');
INSERT INTO orders (id, customer_id, amount, created_at) VALUES
 (1,1,1200.00,now()-interval '10 days'),(2,1,1850.50,now()-interval '40 days'),(3,1,950.00,now()-interval '75 days'),(4,1,2100.00,now()-interval '120 days'),(5,1,1400.00,now()-interval '400 days'),
 (6,2,2300.00,now()-interval '5 days'),(7,2,2600.00,now()-interval '33 days'),(8,2,2150.00,now()-interval '90 days'),(9,2,1980.00,now()-interval '150 days'),(10,2,2450.00,now()-interval '170 days'),
 (11,3,450.00,now()-interval '12 days'),(12,3,380.00,now()-interval '60 days'),(13,3,520.00,now()-interval '100 days'),
 (14,4,3200.00,now()-interval '20 days'),(15,4,2800.00,now()-interval '210 days'),(16,4,3100.00,now()-interval '30 days'),
 (17,5,150.00,now()-interval '8 days'),(18,5,220.00,now()-interval '18 days'),(19,5,90.00,now()-interval '44 days'),(20,5,310.00,now()-interval '95 days'),(21,5,175.00,now()-interval '140 days'),
 (22,6,5200.00,now()-interval '3 days'),(23,6,4800.00,now()-interval '62 days'),(24,6,5100.00,now()-interval '120 days'),
 (25,7,800.00,now()-interval '200 days'),(26,7,900.00,now()-interval '260 days'),(27,7,1000.00,now()-interval '300 days'),
 (28,8,640.00,now()-interval '25 days'),(29,8,720.00,now()-interval '55 days'),(30,8,810.00,now()-interval '85 days'),(31,8,590.00,now()-interval '115 days'),
 (32,9,1500.00,now()-interval '15 days');
`;

export const SQL_TASK_SCHEMA_NOTE = 'customers(id, name, city) — 10 müşteri · orders(id, customer_id, amount, created_at) — 32 sipariş. Veri; 6 aydan eski siparişler, 2 siparişli müşteri, toplamı 1000 TL altında kalan müşteri ve siparişi olmayan müşteri gibi sınır durumlarını içerir.';

/** Katalogdaki varsayılan SQL görevinin beklenen çözümü (yalnız şirket tarafında tutulur). */
export const DEFAULT_SQL_REFERENCE = `SELECT c.id, c.name, COUNT(*) AS siparis_sayisi, SUM(o.amount) AS toplam_tutar, ROUND(AVG(o.amount), 2) AS ortalama_tutar
FROM customers c JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= now() - interval '6 months'
GROUP BY c.id, c.name
HAVING COUNT(*) >= 3
ORDER BY ortalama_tutar DESC;`;

export type SqlResult = { fields: string[]; rows: unknown[][] };
export type SqlCheck = { label: string; ok: boolean; detail: string };

const norm = (v: unknown) => (v === null || v === undefined ? 'NULL' : String(v).trim().toLocaleLowerCase('tr-TR'));
const asNum = (v: unknown) => (v !== null && v !== '' && !Number.isNaN(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/**
 * Aday sonucunu beklenen sonuçla karşılaştırır. Sütun adları ve sırası serbesttir:
 * satırlar ilk sütun (kimlik) ile eşleştirilir, sayısal değerler 0.01 hassasiyetle aranır.
 * Sıralama yalnız beklenen sorgu ORDER BY içeriyorsa denetlenir.
 */
export function compareSqlResults(candidate: SqlResult, reference: SqlResult, referenceSql: string): { passed: boolean; checks: SqlCheck[] } {
  const checks: SqlCheck[] = [];
  // Satırlar kimlik (ilk sütun) ya da ad (ikinci metin sütunu) ile eşleştirilir; aday sütunları serbestçe seçebilir.
  const refIds: [string, string | null][] = reference.rows.map(r => [norm(r[0]), typeof r[1] === 'string' ? norm(r[1]) : null]);
  const rowKey = (row: unknown[]) => {
    const vals = row.map(norm);
    const i = refIds.findIndex(([id, name]) => vals.includes(id) || (name !== null && vals.includes(name)));
    return i >= 0 ? i : null;
  };
  const candKeys = candidate.rows.map(rowKey);

  checks.push({ label: 'Satır sayısı', ok: candidate.rows.length === reference.rows.length, detail: `beklenen ${reference.rows.length}, dönen ${candidate.rows.length}` });

  const missing = reference.rows.map((_, i) => i).filter(i => !candKeys.includes(i));
  const extra = candKeys.filter(k => k === null).length;
  checks.push({ label: 'Doğru kayıtlar', ok: missing.length === 0 && extra === 0, detail: missing.length || extra ? `${missing.length} eksik, ${extra} fazla kayıt` : 'tüm beklenen kayıtlar var' });

  let valueMismatch = 0, compared = 0;
  reference.rows.forEach((ref, i) => {
    const cand = candidate.rows[candKeys.indexOf(i)];
    if (!cand) return;
    const candNums = cand.map(asNum).filter((n): n is number => n !== null);
    for (const v of ref.slice(1)) {
      const n = asNum(v);
      if (n === null) continue;
      compared++;
      if (!candNums.some(c => Math.abs(c - n) <= 0.01)) valueMismatch++;
    }
  });
  const valuesOk = valueMismatch === 0 && missing.length === 0;
  checks.push({ label: 'Hesaplanan değerler', ok: valuesOk, detail: valuesOk ? 'toplam/ortalama/sayı değerleri eşleşiyor' : compared === 0 ? 'karşılaştırılacak eşleşen satır yok' : `${valueMismatch} / ${compared} değer beklenenden farklı` + (missing.length ? ', eksik kayıtlar var' : '') });

  if (/order\s+by/i.test(referenceSql)) {
    const ordered = candKeys.filter((k): k is number => k !== null);
    const sorted = [...ordered].sort((a, b) => a - b);
    const ok = ordered.length > 0 && ordered.join('|') === sorted.join('|');
    checks.push({ label: 'Sıralama', ok, detail: ordered.length === 0 ? 'eşleşen kayıt olmadığı için denetlenemedi' : ok ? 'istenen sırada' : 'sıralama beklenenden farklı' });
  }
  return { passed: checks.every(c => c.ok), checks };
}

/** Sonucu sabit genişlikli metin tabloya çevirir (konsol çıktısı ve teslim kaydı için). */
export function formatSqlTable(result: SqlResult, maxRows = 20): string {
  if (!result.fields.length) return '(Sorgu satır döndürmedi.)';
  const cell = (v: unknown) => v === null || v === undefined ? 'NULL' : v instanceof Date ? v.toISOString().slice(0, 10)
    : typeof v === 'string' && /^-?\d+\.\d{3,}$/.test(v) ? Number(v).toFixed(2) : String(v);
  const rows = result.rows.slice(0, maxRows).map(r => r.map(cell));
  const widths = result.fields.map((f, i) => Math.min(28, Math.max(f.length, ...rows.map(r => r[i]?.length ?? 0))));
  const line = (cells: string[]) => cells.map((c, i) => c.slice(0, 28).padEnd(widths[i])).join(' | ');
  const out = [line(result.fields), widths.map(w => '-'.repeat(w)).join('-+-'), ...rows.map(line)];
  if (result.rows.length > maxRows) out.push(`… ${result.rows.length - maxRows} satır daha`);
  return out.join('\n');
}
