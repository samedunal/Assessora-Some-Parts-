// Güven ve uyum ekranları: KVKK aydınlatma/rıza ve veri hakları (#43), adaya geri bildirim (#72),
// adil değerlendirme denetimi (#42).
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from './api.ts';

const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const GROUP_LABELS: Record<string, string> = {
  female: 'Kadın', male: 'Erkek', other: 'Diğer', unspecified: 'Belirtilmemiş',
  '18-24': '18–24', '25-34': '25–34', '35-44': '35–44', '45+': '45 ve üzeri'
};
const BAND_CLASS: Record<string, string> = { strong: 'band-strong', solid: 'band-solid', developing: 'band-developing', insufficient: 'band-insufficient' };

// =========================================================================
// KVKK AYDINLATMA METNİ (herkese açık)
// =========================================================================
export function PrivacyNotice() {
  return (
    <div className="legal-page">
      <div className="card">
        <p className="muted"><Link to="/">Assessora</Link> / KVKK Aydınlatma Metni</p>
        <h1>Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni</h1>
        <p className="muted">Sürüm 2026-12 · 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) md. 10 kapsamında</p>

        <h2>1. Veri sorumlusu</h2>
        <p>Başvurduğunuz şirket, işe alım süreciniz için veri sorumlusudur. Assessora, şirket adına veri işleyen olarak hizmet verir. Her şirketin verisi diğerlerinden ayrı tutulur.</p>

        <h2>2. İşlenen kişisel veriler</h2>
        <ul>
          <li><strong>Kimlik ve iletişim:</strong> ad soyad, e-posta adresi.</li>
          <li><strong>Mesleki bilgiler:</strong> CV belgesi ve CV’den çıkarılan beceri, deneyim ve proje bilgileri.</li>
          <li><strong>Mülakat verileri:</strong> sorulara verdiğiniz cevapların metin dökümü, uygulamalı görev çözümünüz ve açıklamanız; canlı mülakat modülü etkinse ses/görüntü kaydı.</li>
          <li><strong>Değerlendirme verileri:</strong> yetkinlik puanları, gerekçeler, kanıt alıntıları, itiraz ve karar kayıtları.</li>
          <li><strong>İsteğe bağlı:</strong> gönüllü eşitlik izleme beyanı (cinsiyet, yaş grubu). Bu bilgi başvurunuzdan ayrı tutulur ve değerlendiricilere gösterilmez.</li>
        </ul>

        <h2>3. İşleme amaçları ve hukuki sebep</h2>
        <p>Verileriniz; başvurunuzun değerlendirilmesi, mülakatın yürütülmesi, sonuçların size bildirilmesi ve itirazlarınızın incelenmesi amacıyla, KVKK md. 5/2-c (sözleşmenin kurulması) ve md. 5/2-f (meşru menfaat) ile yapay zekâ destekli değerlendirme bakımından <strong>açık rızanız</strong> (md. 5/1) kapsamında işlenir.</p>

        <h2>4. Yapay zekâ destekli değerlendirme</h2>
        <ul>
          <li>Cevaplarınız, pozisyonun yetkinliklerine göre kural tabanlı ve açıklanabilir bir rubrikle puanlanır. Her puanın gerekçesi ve dayandığı cevap alıntısı kaydedilir.</li>
          <li><strong>Hakkınızdaki nihai karar her zaman bir insan değerlendirici tarafından verilir.</strong> Sistem otomatik ret kararı vermez.</li>
          <li>Değerlendirmeye itiraz edebilirsiniz; itirazınız yetkili bir insan tarafından incelenir ve sonucu size bildirilir.</li>
          <li>Şirket, değerlendiricilerin aday kimliğini görmeden puanlama yapmasını sağlayan kör değerlendirme modunu kullanabilir.</li>
        </ul>

        <h2>5. Aktarım</h2>
        <p>Verileriniz yalnız başvurduğunuz şirketin yetkili işe alım ekibiyle paylaşılır. Yurt dışına aktarım yapılmaz; e-posta bildirimleri şirketin belirlediği e-posta sağlayıcısı üzerinden gönderilir.</p>

        <h2>6. Saklama süresi</h2>
        <p>Mülakat kayıtları şirketin belirlediği süre boyunca (varsayılan 90 gün) saklanır; itiraz süresi şirket ayarlarında tanımlıdır. Süre sonunda veya silme talebiniz onaylandığında veriler silinir ya da anonim hâle getirilir.</p>

        <h2>7. Haklarınız (KVKK md. 11)</h2>
        <p>Verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltilmesini veya silinmesini isteme ve otomatik sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme haklarına sahipsiniz. Aday panelindeki <strong>Verilerim ve Gizlilik</strong> bölümünden verilerinizi indirebilir ve silme talebi oluşturabilirsiniz. Şirket talebinizi en geç 30 gün içinde sonuçlandırır (md. 13).</p>
      </div>
    </div>
  );
}

// =========================================================================
// AÇIK RIZA KAPISI (aday paneli)
// =========================================================================
export function ConsentGate({ csrf, children }: { csrf: string; children: React.ReactNode }) {
  const [state, setState] = useState<{ consented: boolean; version: string } | null>(null);
  const [readNotice, setReadNotice] = useState(false), [aiConsent, setAiConsent] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { request<{ consented: boolean; version: string }>('/api/candidate/consent').then(setState).catch(e => setError(e.message)); }, []);

  if (error && !state) return <div className="error" role="alert">{error}</div>;
  if (!state) return <p>Yükleniyor…</p>;
  if (state.consented) return <>{children}</>;

  const accept = async () => {
    setBusy(true); setError('');
    try { await request('/api/candidate/consent', csrf, { accept: true }); setState({ ...state, consented: true }); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="consent-card card" role="region" aria-labelledby="consent-title">
      <h1 id="consent-title">Kişisel verileriniz hakkında</h1>
      <p className="muted">Devam etmeden önce verilerinizin nasıl işlendiğini okumanızı ve onaylamanızı istiyoruz (KVKK, sürüm {state.version}).</p>
      <ul className="consent-points">
        <li>📄 CV’niz ve mülakat cevaplarınız yalnız başvurduğunuz şirketin işe alım ekibiyle paylaşılır.</li>
        <li>🤖 Cevaplarınız açıklanabilir bir rubrikle puanlanır; <strong>nihai kararı her zaman bir insan verir</strong>.</li>
        <li>⚖️ Değerlendirmeye itiraz edebilir, verilerinizi indirebilir ve silinmesini isteyebilirsiniz.</li>
      </ul>
      <p><Link to="/kvkk" target="_blank" rel="noopener">Aydınlatma metninin tamamını okuyun ↗</Link></p>
      <label className="consent-check"><input type="checkbox" checked={readNotice} onChange={e => setReadNotice(e.target.checked)} /> Aydınlatma metnini okudum ve anladım.</label>
      <label className="consent-check"><input type="checkbox" checked={aiConsent} onChange={e => setAiConsent(e.target.checked)} /> Mülakat cevaplarımın yapay zekâ destekli, insan denetimli değerlendirmede işlenmesine açık rıza veriyorum.</label>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions"><button className="button" disabled={!readNotice || !aiConsent || busy} onClick={accept}>Onaylıyorum ve devam et</button></div>
      <p className="muted small">Onay vermek istemiyorsanız çıkış yapabilirsiniz; bu durumda şirket başvurunuzu yapay zekâ desteği olmadan değerlendirmek için sizinle iletişime geçebilir.</p>
    </div>
  );
}

// =========================================================================
// ADAY: VERİLERİM VE GİZLİLİK (#43, #42)
// =========================================================================
export function CandidatePrivacyCenter({ csrf }: { csrf: string }) {
  const [consent, setConsent] = useState<any>(null);
  const [reqs, setReqs] = useState<{ requests: any[]; organizations: { id: string; name: string }[] } | null>(null);
  const [demo, setDemo] = useState<{ gender: string; age_band: string } | null>(null);
  const [form, setForm] = useState({ organizationId: '', type: 'erasure', note: '' });
  const [gender, setGender] = useState('unspecified'), [ageBand, setAgeBand] = useState('unspecified');
  const [message, setMessage] = useState(''), [error, setError] = useState('');

  const load = async () => {
    const [c, r, d] = await Promise.all([
      request<any>('/api/candidate/consent'),
      request<{ requests: any[]; organizations: { id: string; name: string }[] }>('/api/candidate/data-requests'),
      request<{ demographics: any }>('/api/candidate/demographics')
    ]);
    setConsent(c); setReqs(r); setDemo(d.demographics);
    if (d.demographics) { setGender(d.demographics.gender); setAgeBand(d.demographics.age_band); }
    if (r.organizations[0]) setForm(f => ({ ...f, organizationId: f.organizationId || r.organizations[0].id }));
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError(''); setMessage('');
    try { await fn(); setMessage(ok); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <div className="card section privacy-center">
      <h2>Verilerim ve Gizlilik (KVKK)</h2>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="privacy-grid">
        <div>
          <h3>Onay ve verilerim</h3>
          <p className="muted small">Aydınlatma metni sürüm {consent?.version || '—'} · onay: {fmt(consent?.consent_at)} · <Link to="/kvkk">Metni oku</Link></p>
          <a className="button secondary" href="/api/candidate/data-export" download>⬇ Verilerimi indir (JSON)</a>
          <p className="muted small">Profiliniz, başvurularınız, CV analizi, mülakat dökümü, puanlar ve itirazlarınız tek dosyada.</p>
        </div>
        <div>
          <h3>Talep oluştur (KVKK md. 11)</h3>
          {reqs?.organizations.length ? (
            <form className="stack" onSubmit={e => { e.preventDefault(); void act(() => request('/api/candidate/data-requests', csrf, form), 'Talebiniz şirkete iletildi.'); }}>
              <label>Şirket
                <select value={form.organizationId} onChange={e => setForm({ ...form, organizationId: e.target.value })}>
                  {reqs.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              <label>Talep türü
                <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                  <option value="erasure">Verilerimin silinmesi</option>
                  <option value="access">Verilerim hakkında bilgi</option>
                </select>
              </label>
              <label>Açıklama (isteğe bağlı)<textarea rows={2} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
              <button className="button">Talebi gönder</button>
            </form>
          ) : <p className="muted">Başvurunuz olan bir şirket bulunmuyor.</p>}
          {reqs?.requests.length ? (
            <ul className="request-list">
              {reqs.requests.map(r => (
                <li key={r.id}>
                  <strong>{r.request_type === 'erasure' ? 'Silme' : 'Bilgi'}</strong> · {r.organization_name} · <span className="badge">{({ open: 'Açık', completed: 'Tamamlandı', rejected: 'Reddedildi' } as any)[r.status]}</span>
                  <span className="muted small"> {fmt(r.created_at)}</span>
                  {r.resolution_note && <div className="muted small">Şirket notu: {r.resolution_note}</div>}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <details className="voluntary">
        <summary>Gönüllü eşitlik izleme formu (isteğe bağlı)</summary>
        <p className="muted small">Bu bilgi başvurunuzdan ayrı saklanır, değerlendiricilere <strong>gösterilmez</strong> ve puanınızı etkilemez. Yalnız en az 3 kişilik gruplar hâlinde, işe alım sürecinin farklı gruplara adil davranıp davranmadığını denetlemek için kullanılır. Doldurmamak hiçbir sonuç doğurmaz.</p>
        <div className="inline-fields">
          <label>Cinsiyet
            <select value={gender} onChange={e => setGender(e.target.value)}>
              <option value="unspecified">Belirtmek istemiyorum</option><option value="female">Kadın</option><option value="male">Erkek</option><option value="other">Diğer</option>
            </select>
          </label>
          <label>Yaş grubu
            <select value={ageBand} onChange={e => setAgeBand(e.target.value)}>
              <option value="unspecified">Belirtmek istemiyorum</option><option value="18-24">18–24</option><option value="25-34">25–34</option><option value="35-44">35–44</option><option value="45+">45 ve üzeri</option>
            </select>
          </label>
        </div>
        <div className="actions">
          <button className="button secondary" onClick={() => act(() => request('/api/candidate/demographics', csrf, { gender, ageBand }, 'PUT'), 'Beyanınız kaydedildi.')}>Kaydet</button>
          {demo && <button className="button secondary" onClick={() => act(() => request('/api/candidate/demographics', csrf, undefined, 'DELETE'), 'Beyanınız silindi.')}>Beyanımı sil</button>}
        </div>
      </details>
    </div>
  );
}

// =========================================================================
// ADAY: GERİ BİLDİRİM RAPORU (#72)
// =========================================================================
function FeedbackBody({ fb }: { fb: any }) {
  return (
    <>
      {fb.summary && <p className="feedback-summary">{fb.summary}</p>}
      <div className="feedback-list">
        {fb.competencies.map((c: any) => (
          <div className="feedback-item" key={c.label}>
            <div className="feedback-head">
              <strong>{c.label}</strong>
              <span className={`band ${BAND_CLASS[c.band]}`}>{c.band_label}{c.score !== null ? ` · ${c.score}/100` : ''}</span>
            </div>
            {c.strengths.length > 0 && <p><span className="fb-label">Güçlü yön:</span> {c.strengths.join(' · ')}</p>}
            {c.improvements.length > 0 && <p><span className="fb-label">Gelişim alanı:</span> {c.improvements.join(' · ')}</p>}
            {c.tips.length > 0 && <ul className="fb-tips">{c.tips.map((t: string) => <li key={t}>💡 {t}</li>)}</ul>}
            {c.human_reviewed && <p className="muted small">Bu yetkinlik bir insan değerlendirici tarafından yeniden incelendi.</p>}
          </div>
        ))}
      </div>
      {fb.note && <div className="feedback-note"><strong>İşe alım ekibinin notu:</strong> {fb.note}</div>}
    </>
  );
}

export function CandidateFeedbackCard({ applicationId }: { applicationId: string }) {
  const [data, setData] = useState<any>(null);
  useEffect(() => { request<any>(`/api/candidate/applications/${applicationId}/feedback`).then(setData).catch(() => setData({ published: false })); }, [applicationId]);
  if (!data) return null;
  return (
    <div className="card section feedback-card">
      <h2>Mülakat Geri Bildiriminiz</h2>
      {data.published ? (
        <>
          <p className="muted small">Yayımlanma: {fmt(data.published_at)} · Şirketin işe alım ekibi tarafından incelenip onaylandı.</p>
          <FeedbackBody fb={data.feedback} />
          <details className="how-evaluated">
            <summary>Bu değerlendirme nasıl yapıldı?</summary>
            <ul>
              <li>Cevaplarınız, pozisyon için önceden tanımlanmış yetkinliklere göre açıklanabilir bir rubrikle değerlendirildi: cevabın yetkinlikle ilgisi, somut örnek ve ölçüler, kendi katkınız, gerekçe ve sonuç.</li>
              <li>Yetkinlikler ve ağırlıkları: {data.feedback.competencies.map((c: any) => `${c.label}${c.weight !== null ? ` (%${c.weight}${c.required ? ', zorunlu' : ''})` : ''}`).join(' · ')}.</li>
              <li>Görünüşünüz, ses tonunuz veya duygu ifadeleriniz <strong>değerlendirilmez</strong>.</li>
              <li>Sonuçlar işe alım ekibindeki bir insan tarafından incelendi; nihai kararı insanlar verir.</li>
              <li>Katılmadığınız bir değerlendirme için sayfanın üstündeki <strong>Değerlendirmeye İtiraz Et</strong> düğmesiyle gerekçeli itiraz edebilirsiniz; itirazınız yetkili bir insan tarafından incelenir.</li>
            </ul>
          </details>
          <p className="muted small fb-footer">Bu geri bildirim, cevaplarınızın açıklanabilir bir rubrikle değerlendirilmesine ve insan incelemesine dayanır. Nihai karar işe alım ekibine aittir. Katılmadığınız bir değerlendirme varsa itiraz edebilirsiniz.</p>
        </>
      ) : <p className="muted">Değerlendirme tamamlanıp işe alım ekibi onayladığında, yetkinlik bazında geri bildiriminiz burada görünecek.</p>}
    </div>
  );
}

// =========================================================================
// ŞİRKET: GERİ BİLDİRİMİ YAYIMLA (#72)
// =========================================================================
export function CompanyFeedbackPanel({ applicationId, csrf }: { applicationId: string; csrf: string }) {
  const [data, setData] = useState<any>(null), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [showPreview, setShowPreview] = useState(false);
  const load = () => request<any>(`/api/company/applications/${applicationId}/feedback`).then(d => { setData(d); setNote(d.note || ''); });
  useEffect(() => { load().catch(e => setError(e.message)); }, [applicationId]);
  const post = async (path: string, body: unknown) => {
    setBusy(true); setError('');
    try { await request(path, csrf, body); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!data) return error ? <div className="error" role="alert">{error}</div> : null;
  return (
    <div className="card feedback-admin" style={{ marginBottom: '16px' }}>
      <h3 style={{ margin: '0 0 6px' }}>💬 Adaya Geri Bildirim</h3>
      {data.mode === 'off' ? <p className="muted small">Şirket ayarlarında adaya geri bildirim kapalı (<Link to="/sirket/ayarlar">Ayarlar → Politika</Link>).</p>
        : !data.has_assessments ? <p className="muted small">Değerlendirme tamamlanınca geri bildirim hazırlanabilir.</p>
        : (
          <>
            <p className="small" style={{ margin: '0 0 8px' }}>
              {data.published_at
                ? <><span className="badge active">Yayında</span> {fmt(data.published_at)} · {data.published_by_email}</>
                : <><span className="badge">Yayımlanmadı</span> Aday yalnız siz onayladıktan sonra görür.</>}
            </p>
            <p className="muted small">Gösterim: {data.mode === 'scores' ? 'seviye + sayısal puan' : 'yalnız seviye (Güçlü / Yeterli / Gelişime açık)'}; güçlü yönler, gelişim alanları ve öneriler.</p>
            <button type="button" className="link-button" onClick={() => setShowPreview(v => !v)}>{showPreview ? 'Önizlemeyi gizle' : 'Aday gözünden önizle'}</button>
            {showPreview && data.preview && <div className="feedback-preview"><FeedbackBody fb={{ ...data.preview, note: note.trim() || null }} /></div>}
            {data.can_publish && <><label htmlFor="fb-note" className="small" style={{ display: 'block', marginTop: '8px', fontWeight: 600 }}>Adaya kişisel not (isteğe bağlı)</label>
            <textarea id="fb-note" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Örn. Görüşmedeki açık iletişiminiz için teşekkür ederiz…" /></>}
            {error && <div className="error" role="alert">{error}</div>}
            {!data.can_publish ? <p className="muted small">Yayımlama yetkisi yönetici ve işe alım rollerindedir.</p> : <div className="actions">
              <button className="button" disabled={busy} onClick={() => post(`/api/company/applications/${applicationId}/feedback/publish`, { note })}>{data.published_at ? 'Güncelle' : 'Onayla ve adaya yayımla'}</button>
              {data.published_at && <button className="button secondary" disabled={busy} onClick={() => post(`/api/company/applications/${applicationId}/feedback/unpublish`, {})}>Yayından kaldır</button>}
            </div>}
          </>
        )}
    </div>
  );
}

// =========================================================================
// ŞİRKET: KVKK VERİ TALEPLERİ (#43)
// =========================================================================
export function DataRequestsAdmin({ csrf }: { csrf: string }) {
  const [rows, setRows] = useState<any[] | null>(null), [error, setError] = useState(''), [message, setMessage] = useState(''), [notes, setNotes] = useState<Record<string, string>>({});
  const load = () => request<{ requests: any[] }>('/api/company/data-requests').then(r => setRows(r.requests));
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const resolve = async (r: any, action: 'complete' | 'reject') => {
    if (action === 'complete' && r.request_type === 'erasure' && !window.confirm(`${r.candidate_name} adayının bu şirketteki CV, mülakat dökümü, görev çözümü ve kimlik bilgileri kalıcı olarak silinecek veya anonimleştirilecek. Devam edilsin mi?`)) return;
    setError(''); setMessage('');
    try {
      const res = await request<{ affected: Record<string, number> }>(`/api/company/data-requests/${r.id}/resolve`, csrf, { action, note: notes[r.id] || '' });
      const parts = Object.entries(res.affected || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
      setMessage(action === 'complete' ? `Talep tamamlandı.${parts ? ` Etkilenen kayıtlar — ${parts}.` : ''}` : 'Talep gerekçesiyle reddedildi.');
      await load();
    } catch (e) { setError((e as Error).message); }
  };
  if (!rows) return error ? <div className="error" role="alert">{error}</div> : <p>Yükleniyor…</p>;
  return (
    <div>
      <p className="muted">Adayların KVKK md. 11 kapsamındaki talepleri. Yasal yanıt süresi talep tarihinden itibaren 30 gündür (md. 13). Tüm işlemler denetim kaydına yazılır.</p>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <div className="error" role="alert">{error}</div>}
      {rows.length ? (
        <table>
          <thead><tr><th>Aday</th><th>Talep</th><th>Durum</th><th>Tarih / Süre</th><th>İşlem</th></tr></thead>
          <tbody>
            {rows.map(r => {
              const daysLeft = 30 - Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86400000);
              return (
                <tr key={r.id}>
                  <td><strong>{r.candidate_name}</strong><br /><small className="muted">{r.candidate_email} · {r.application_count} başvuru</small></td>
                  <td>{r.request_type === 'erasure' ? 'Silme' : 'Bilgi edinme'}{r.candidate_note && <div className="muted small">“{r.candidate_note}”</div>}</td>
                  <td><span className={`badge ${r.status === 'open' ? 'warning' : ''}`}>{({ open: 'Açık', completed: 'Tamamlandı', rejected: 'Reddedildi' } as any)[r.status]}</span></td>
                  <td>{fmt(r.created_at)}{r.status === 'open' ? <div className={`small ${daysLeft <= 7 ? 'text-danger' : 'muted'}`}>{daysLeft} gün kaldı</div> : <div className="muted small">{fmt(r.resolved_at)} · {r.resolved_by_email}</div>}</td>
                  <td>
                    {r.status === 'open' ? (
                      <div className="stack">
                        <input aria-label="Karar notu" placeholder="Karar notu (ret için zorunlu)" value={notes[r.id] || ''} onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} />
                        <div className="actions">
                          <button className="button" onClick={() => resolve(r, 'complete')}>{r.request_type === 'erasure' ? 'Sil / anonimleştir' : 'Bilgi verildi'}</button>
                          <button className="button secondary" onClick={() => resolve(r, 'reject')}>Reddet</button>
                        </div>
                      </div>
                    ) : <span className="muted small">{r.resolution_note || '—'}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="empty">Açık veya geçmiş talep yok.</p>}
    </div>
  );
}

// =========================================================================
// ŞİRKET: ADİL DEĞERLENDİRME DENETİMİ — 4/5 KURALI (#42)
// =========================================================================
export function FairnessCard({ positionId }: { positionId?: string }) {
  const [data, setData] = useState<any>(null), [dim, setDim] = useState<'gender' | 'age_band'>('gender'), [hidden, setHidden] = useState(false);
  useEffect(() => {
    request<any>(`/api/company/fairness${positionId ? `?positionId=${positionId}` : ''}`).then(setData).catch(() => setHidden(true));
  }, [positionId]);
  if (hidden || !data) return null;
  const pct = (v: number | null) => (v === null ? '—' : `%${Math.round(v * 100)}`);
  const statusText: Record<string, string> = { reference: 'Referans grup', ok: '✓ Eşik üzerinde', adverse: '⚠ Olası olumsuz etki', insufficient: 'Yetersiz örnek' };
  return (
    <div className="card section fairness-card">
      <div className="fairness-head">
        <div>
          <h2>Adil Değerlendirme Denetimi (4/5 kuralı)</h2>
          <p className="muted small">Her grubun seçilme oranı en yüksek oranlı gruba bölünür; etki oranı %80’in altındaysa süreç insan incelemesine alınmalıdır. Veri gönüllü beyana dayanır, yalnız toplu gösterilir; {data.min_group_size} kişiden küçük gruplar ve “belirtilmemiş” beyanlar karşılaştırmaya alınmaz.</p>
        </div>
        <div className="segmented" role="tablist" aria-label="Boyut">
          <button role="tab" aria-selected={dim === 'gender'} className={dim === 'gender' ? 'active' : ''} onClick={() => setDim('gender')}>Cinsiyet</button>
          <button role="tab" aria-selected={dim === 'age_band'} className={dim === 'age_band' ? 'active' : ''} onClick={() => setDim('age_band')}>Yaş grubu</button>
        </div>
      </div>
      <p className="small">Gönüllü beyan oranı: <strong>{data.total ? Math.round((data.declared / data.total) * 100) : 0}%</strong> ({data.declared}/{data.total} başvuru)</p>
      <div className="fairness-grid">
        {data.stages.map((st: any) => {
          const r = st[dim];
          return (
            <div key={st.key} className="fairness-stage">
              <h3>{st.label} {r.flagged ? <span className="badge warning">⚠ İnceleme önerilir</span> : r.comparable >= 2 ? <span className="badge active">✓ Eşik üzerinde</span> : <span className="badge">Karşılaştırma için yetersiz veri</span>}</h3>
              <table className="compact">
                <thead><tr><th scope="col">Grup</th><th scope="col">n</th><th scope="col">Seçilen</th><th scope="col">Oran</th><th scope="col">Etki oranı</th><th scope="col">Durum</th></tr></thead>
                <tbody>
                  {r.groups.length ? r.groups.map((g: any) => (
                    <tr key={g.group} className={g.status === 'adverse' ? 'row-warn' : ''}>
                      <td>{GROUP_LABELS[g.group] || g.group}</td><td>{g.n}</td><td>{g.status === 'insufficient' ? '—' : g.selected}</td>
                      <td>{pct(g.rate)}</td>
                      <td>{g.impactRatio === null ? '—' : <span className="ratio"><span className="ratio-bar" style={{ width: `${Math.min(100, g.impactRatio * 100)}%` }} aria-hidden="true" />{pct(g.impactRatio)}</span>}</td>
                      <td className="small">{statusText[g.status]}</td>
                    </tr>
                  )) : <tr><td colSpan={6} className="muted">Bu aşamada veri yok.</td></tr>}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <p className="muted small">Bu analiz istatistiksel bir uyarı aracıdır; ayrımcılık tespiti değildir. Küçük örneklemlerde sonuçlar dikkatle yorumlanmalıdır.</p>
    </div>
  );
}
