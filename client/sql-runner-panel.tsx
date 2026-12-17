import React, { useState } from 'react';

export type SqlOutcome = {
  ok: boolean;
  error?: string;
  fields: string[];
  rows: unknown[][];
  totalRows: number;
  ms: number;
  check: { passed: boolean; checks: { label: string; ok: boolean; detail: string }[] } | null;
  schema_note?: string;
  has_reference?: boolean;
};

const cell = (v: unknown) => v === null || v === undefined ? 'NULL'
  : typeof v === 'string' && /^-?\d+\.\d{3,}$/.test(v) ? Number(v).toFixed(2)
  : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 10) : String(v);

/**
 * SQL görevini sunucudaki izole PostgreSQL (PGlite) ortamında çalıştırır ve sonucu gösterir.
 * Beklenen çözüm varsa karşılaştırma denetimlerini listeler. Şirket ekranlarında kullanılır.
 */
export function SqlRunnerPanel({ initialSql, editable, onRun, title = 'Sorguyu güvenli ortamda çalıştır', note }: {
  initialSql: string;
  editable: boolean;
  onRun: (sql: string) => Promise<SqlOutcome>;
  title?: string;
  note?: string | null;
}) {
  const [sql, setSql] = useState(initialSql);
  const [result, setResult] = useState<SqlOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true); setError('');
    try { setResult(await onRun(sql)); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="sql-runner">
      {editable
        ? <textarea className="code-area" aria-label="SQL sorgusu" value={sql} onChange={e => setSql(e.target.value)} rows={8} spellCheck={false} />
        : <div className="editor-pane"><pre>{sql}</pre></div>}
      <div className="sql-runner-bar">
        <button type="button" className="button" disabled={busy || !sql.trim()} onClick={run}>{busy ? 'Çalıştırılıyor…' : `▶ ${title}`}</button>
        <span className="muted">İzole, bellek içi PostgreSQL (PGlite) · 5 sn süre sınırı · uygulama verisine erişimi yok</span>
      </div>
      {note && <p className="muted sql-runner-note">Örnek veri: {note}</p>}
      {error && <div className="error" role="alert">{error}</div>}
      {result && !result.ok && <div className="sql-console error-console" role="status"><strong>Sorgu çalıştırılamadı:</strong> {result.error}</div>}
      {result && result.ok && (
        <div className="sql-result" role="status">
          <p className="muted">{result.totalRows} satır · {result.ms} ms{result.totalRows > result.rows.length ? ` · ilk ${result.rows.length} satır gösteriliyor` : ''}</p>
          {result.fields.length > 0 ? (
            <div className="table-scroll">
              <table className="sql-table">
                <thead><tr>{result.fields.map(f => <th key={f} scope="col">{f}</th>)}</tr></thead>
                <tbody>{result.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{cell(v)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : <p className="muted">Sorgu satır döndürmedi.</p>}
          {result.check ? (
            <div className={`sql-check ${result.check.passed ? 'pass' : 'fail'}`}>
              <strong>{result.check.passed ? '✓ Beklenen sonuçla eşleşiyor' : '✕ Beklenen sonuçtan farklı'}</strong>
              <ul>{result.check.checks.map(c => <li key={c.label}><span aria-hidden="true">{c.ok ? '✓' : '✕'}</span> <strong>{c.label}:</strong> {c.detail}</li>)}</ul>
            </div>
          ) : result.has_reference === false && <p className="muted">Planda beklenen çözüm tanımlı olmadığı için otomatik karşılaştırma yapılmadı.</p>}
        </div>
      )}
    </div>
  );
}
