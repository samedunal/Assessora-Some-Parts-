import { Worker } from 'node:worker_threads';
import { SQL_TASK_SEED, compareSqlResults, formatSqlTable, type SqlCheck } from './sql-task.ts';

export type SqlRunOutcome = {
  ok: boolean;
  error?: string;
  fields: string[];
  rows: unknown[][];
  totalRows: number;
  ms: number;
  check: { passed: boolean; checks: SqlCheck[] } | null;
};

const TIMEOUT_MS = 5000;
const MAX_CONCURRENT = 3;
const MAX_SQL_LENGTH = 20000;
let running = 0;

/** Aday SQL'ini ayrı iş parçacığında, bellek ve süre sınırıyla çalıştırır; beklenen çözüm verilirse karşılaştırır. */
export async function runSqlTask(sql: string, referenceSql?: string | null): Promise<SqlRunOutcome> {
  const empty = { fields: [], rows: [], totalRows: 0, ms: 0, check: null };
  const code = String(sql || '').trim();
  if (!code) return { ok: false, error: 'Çalıştırılacak sorgu yok.', ...empty };
  if (code.length > MAX_SQL_LENGTH) return { ok: false, error: 'Sorgu çok uzun.', ...empty };
  if (running >= MAX_CONCURRENT) return { ok: false, error: 'Sorgu çalıştırma kuyruğu dolu; birkaç saniye sonra tekrar deneyin.', ...empty };
  running++;
  try {
    const msg: any = await new Promise((resolve) => {
      const worker = new Worker(new URL('./sql-worker.mjs', import.meta.url), {
        workerData: { seed: SQL_TASK_SEED, sql: code, referenceSql: referenceSql || null, maxRows: 200 },
        resourceLimits: { maxOldGenerationSizeMb: 256 }
      });
      const timer = setTimeout(() => { void worker.terminate(); resolve({ ok: false, error: `Sorgu ${TIMEOUT_MS / 1000} saniyelik süre sınırını aştı ve durduruldu.`, ms: TIMEOUT_MS }); }, TIMEOUT_MS);
      worker.once('message', m => { clearTimeout(timer); void worker.terminate(); resolve(m); });
      worker.once('error', e => { clearTimeout(timer); resolve({ ok: false, error: `Yürütme ortamı hatası: ${e.message}`, ms: 0 }); });
    });
    if (!msg.ok) return { ok: false, error: msg.error, ...empty, ms: msg.ms || 0 };
    const cand = msg.candidate;
    let check = null;
    if (referenceSql && msg.reference && !msg.reference.error) {
      check = compareSqlResults({ fields: cand.fields, rows: cand.rows }, { fields: msg.reference.fields, rows: msg.reference.rows }, referenceSql);
    }
    return { ok: true, fields: cand.fields, rows: cand.rows, totalRows: cand.totalRows, ms: msg.ms, check };
  } finally {
    running--;
  }
}

/** Konsolda ve teslim kaydında gösterilecek metin çıktı. */
export function sqlOutcomeText(o: SqlRunOutcome, { showCheck }: { showCheck: boolean }): string {
  if (!o.ok) return `✕ Sorgu çalıştırılamadı (izole PostgreSQL / PGlite):\n${o.error}`;
  const lines = [`✓ Sorgu izole PostgreSQL ortamında (PGlite) çalıştırıldı · ${o.totalRows} satır · ${o.ms} ms`, '', formatSqlTable({ fields: o.fields, rows: o.rows })];
  if (showCheck && o.check) {
    lines.push('', `Beklenen sonuçla karşılaştırma: ${o.check.passed ? 'EŞLEŞİYOR' : 'FARKLI'}`);
    for (const c of o.check.checks) lines.push(`${c.ok ? '[✓]' : '[✕]'} ${c.label}: ${c.detail}`);
  }
  return lines.join('\n');
}
