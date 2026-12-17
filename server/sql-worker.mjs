// Aday SQL'ini izole, bellek içi bir PostgreSQL'de (PGlite, WASM) çalıştırır.
// Her çağrı kendi iş parçacığında, sıfırdan kurulan bir veritabanında çalışır; ana süreç zaman aşımında
// iş parçacığını sonlandırır. Uygulama veritabanına, dosya sistemine veya ağa erişim yoktur.
import { parentPort, workerData } from 'node:worker_threads';
import { PGlite } from '@electric-sql/pglite';

const { seed, sql, referenceSql, maxRows } = workerData;

function pickResult(results) {
  // Çok ifadeli girdide satır döndüren son sonuç gösterilir.
  const withFields = results.filter(r => r.fields && r.fields.length);
  return withFields.length ? withFields[withFields.length - 1] : results[results.length - 1] || { fields: [], rows: [] };
}

function toPlain(result) {
  const fields = (result.fields || []).map(f => f.name);
  const rows = (result.rows || []).slice(0, maxRows).map(row => fields.map(name => {
    const v = row[name];
    return v instanceof Date ? v.toISOString() : typeof v === 'bigint' ? Number(v) : v;
  }));
  return { fields, rows, totalRows: (result.rows || []).length, affectedRows: result.affectedRows ?? 0 };
}

async function main() {
  const db = new PGlite();
  await db.exec(seed);
  const started = performance.now();
  let candidate;
  try {
    candidate = toPlain(pickResult(await db.exec(sql, { rowMode: 'object' })));
  } catch (e) {
    parentPort.postMessage({ ok: false, error: String(e?.message || e).slice(0, 500), ms: Math.round(performance.now() - started) });
    await db.close();
    return;
  }
  const ms = Math.round(performance.now() - started);
  let reference = null;
  if (referenceSql) {
    // Beklenen çözüm, aday sorgusunun bıraktığı durumdan etkilenmesin diye temiz veritabanında çalışır.
    const ref = new PGlite();
    await ref.exec(seed);
    try { reference = toPlain(pickResult(await ref.exec(referenceSql, { rowMode: 'object' }))); }
    catch (e) { reference = { error: String(e?.message || e).slice(0, 300) }; }
    await ref.close();
  }
  await db.close();
  parentPort.postMessage({ ok: true, candidate, reference, ms });
}

main().catch(e => parentPort.postMessage({ ok: false, error: String(e?.message || e).slice(0, 500), ms: 0 }));
