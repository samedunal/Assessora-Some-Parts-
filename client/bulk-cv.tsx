// Toplu CV yükleme ve otomatik ön eleme sıralaması (#69).
import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { request } from './api.ts';

const MAX_FILES = 20;
const statusText: Record<string, string> = { suitable: '✓ Uygun', needs_review: '⚠ İnsan incelemesi', unsuitable: '✕ Kriterleri karşılamıyor' };
const statusClass: Record<string, string> = { suitable: 'active', needs_review: 'warning', unsuitable: 'rejected' };

export function BulkCvUpload({ csrf }: { csrf: string }) {
  const { id } = useParams();
  const [position, setPosition] = useState<any>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { request<any>(`/api/company/positions/${id}`).then(setPosition).catch(e => setError(e.message)); }, [id]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const pdfs = [...list].filter(f => f.name.toLowerCase().endsWith('.pdf'));
    setFiles(prev => [...prev, ...pdfs.filter(f => !prev.some(p => p.name === f.name && p.size === f.size))].slice(0, MAX_FILES));
    if (pdfs.length < list.length) setError('Yalnız PDF dosyaları eklendi; diğer dosyalar atlandı.'); else setError('');
  };

  const upload = async () => {
    setBusy(true); setError(''); setResult(null);
    try {
      const body = new FormData();
      files.forEach(f => body.append('files', f));
      const response = await fetch(`/api/company/positions/${id}/bulk-cv`, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf }, body });
      const data = await response.json().catch(() => ({ error: 'Sunucu yanıtı okunamadı.' }));
      if (!response.ok) throw new Error(data.error || 'Yükleme başarısız.');
      setResult(data); setFiles([]);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const pos = position?.position || position;
  return (
    <>
      <p className="muted"><Link to="/sirket/pozisyonlar">Pozisyonlar</Link> / {pos ? <Link to={`/sirket/pozisyonlar/${id}`}>{pos.title}</Link> : '…'} / Toplu CV</p>
      <div className="heading">
        <div>
          <h1>Toplu CV Yükleme ve Ön Eleme</h1>
          <p className="muted">En fazla {MAX_FILES} PDF CV yükleyin. Her CV doğrulanır, ad ve e-posta CV’den okunur, başvuru oluşturulur ve pozisyon yetkinliklerine göre analiz edilip sıralanır.</p>
        </div>
      </div>
      {error && <div className="error" role="alert">{error}</div>}

      <div className="card">
        <div
          className={`dropzone ${drag ? 'drag' : ''}`}
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
          role="button" tabIndex={0}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
          aria-label="PDF CV dosyalarını seçin veya sürükleyin"
        >
          <strong>📂 PDF CV’leri buraya sürükleyin ya da seçmek için tıklayın</strong>
          <span className="muted small">Dosya başına en fazla 5 MB · {files.length}/{MAX_FILES} dosya seçildi</span>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
        </div>
        {files.length > 0 && (
          <ul className="file-list">
            {files.map(f => (
              <li key={f.name + f.size}>
                <span>📄 {f.name} <span className="muted small">({Math.round(f.size / 1024)} KB)</span></span>
                <button type="button" className="req-remove" aria-label={`${f.name} dosyasını çıkar`} onClick={() => setFiles(files.filter(x => x !== f))}>×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="actions">
          <button className="button" disabled={!files.length || busy} onClick={upload}>{busy ? `${files.length} CV analiz ediliyor…` : `Yükle ve analiz et (${files.length})`}</button>
        </div>
        <p className="muted small">CV’de e-posta bulunamazsa aday otomatik oluşturulmaz; bilgi uydurulmaz. Aynı pozisyona daha önce başvurmuş aday atlanır. Sonuçlar ön elemedir; davet kararı insan değerlendiriciye aittir.</p>
      </div>

      {result && (
        <div className="card section">
          <h2>Ön Eleme Sıralaması — {result.position.title}</h2>
          <p className="muted small">{result.total} dosyadan {result.ranked.length} başvuru oluşturuldu. Sıralama: önce eksik zorunlu yetkinlik sayısı (az olan önde), sonra ağırlıklı CV uyumu (tam eşleşme 1, kısmi 0,5).</p>
          {result.ranked.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Aday</th><th>CV uyumu</th><th>Eşleşme</th><th>Eksik zorunlu</th><th>Sonuç</th><th></th></tr></thead>
                <tbody>
                  {result.ranked.map((r: any, i: number) => (
                    <tr key={r.application_id}>
                      <td><strong>{i + 1}</strong></td>
                      <td><strong>{r.candidate_name}</strong><br /><small className="muted">{r.email} · {r.file}</small></td>
                      <td><span className="fit-cell"><span className="fit-bar"><span style={{ width: `${r.fit.score}%` }} /></span>%{r.fit.score}</span></td>
                      <td className="small">{r.fit.full} tam · {r.fit.partial} kısmi</td>
                      <td>{r.fit.missingRequired ? <span className="badge warning">{r.fit.missingRequired}</span> : <span className="badge active">0</span>}</td>
                      <td><span className={`badge ${statusClass[r.match_status] || ''}`}>{statusText[r.match_status] || r.match_status}</span></td>
                      <td><Link className="button secondary" style={{ padding: '6px 10px', fontSize: '12px' }} to={`/sirket/basvurular/${r.application_id}`}>İncele</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">Yeni başvuru oluşturulmadı.</p>}
          {result.others.length > 0 && (
            <>
              <h3 style={{ fontSize: '15px', marginTop: '20px' }}>İşlenmeyen dosyalar ({result.others.length})</h3>
              <ul className="request-list">
                {result.others.map((o: any) => <li key={o.file}><span className={`badge ${o.status === 'rejected' ? 'rejected' : 'warning'}`}>{o.status === 'rejected' ? 'Reddedildi' : 'Atlandı'}</span> <strong>{o.file}</strong>{o.candidate_name ? ` (${o.candidate_name})` : ''} — {o.reason}</li>)}
              </ul>
            </>
          )}
          <div className="actions">
            <Link className="button" to="/sirket/cv-degerlendirme">CV Değerlendirme ekranına git</Link>
            <Link className="button secondary" to="/sirket/davet-planlama">Davet planlamaya geç</Link>
          </div>
        </div>
      )}
    </>
  );
}
