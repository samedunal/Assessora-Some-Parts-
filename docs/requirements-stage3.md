# AI Mülakat ve Aday Değerlendirme Platformu — Aşama 3 ve Eksiksiz Kapsam Durumu

Kaynak: `AI_Mulakat_Platformu_Proje_Gereksinimleri_v1.pdf` (33 sayfa).

Bu belge, PDF şartnamesinde tanımlanan ekran envanteri (B01–B10, C01–C12), gereksinim kodları (AUTH, JOB, CV, INT, TASK, REP, APP, NFR) ve temel kabul senaryolarının (AC-01 – AC-15) projedeki güncel durumunu belgeler.

**Durum ölçeği:** **Gerçek** (uçtan uca çalışır, veritabanına dayanır) · **Kısmi** (çalışır, eksik parçası belirtilmiştir) · **Demo** (arayüz akışı var, arkasındaki motor simülasyondur) · **Ayrı modül** (canlı mülakat modülü proje ekibinin diğer üyeleri tarafından ayrı geliştirilir; bu depodaki mülakat odası simülasyondur).

---

## 1. Ekran Envanteri Durumu

### Şirket Ekranları (B01–B10)
| Kod | Ekran Adı | PDF Açıklaması | Durum | Uygulama Karşılığı |
|---|---|---|---|---|
| **B01** | Şirket Girişi | Kurumsal hesap, rol bazlı oturum | Gerçek | `client/main.tsx` (`Login`), `server/index.ts` |
| **B02** | Genel Bakış | Pozisyonlar, adaylar, mülakatlar, sayaçlar | Gerçek (analitik pano: huni, dağılım, yetkinlik, süre/kalite metrikleri, CSV) | `client/main.tsx` (`CompanyHome`) |
| **B03** | Pozisyon Oluştur / Düzenle | İş tanımı, zorunlu/tercih gereksinimler, %100 ağırlık | Gerçek (rol şablonları, iş tanımından dayanaklı yetkinlik önerisi) | `client/main.tsx` (`NewPosition`, `EditPosition`, `PositionDetail`) |
| **B04** | Mülakat Planı | Soru/görev planı, kapsam eşleştirmesi, onay | Kısmi (her yetkinliğe katalogdan özgü soru ve takip sorusu; CV'ye özel LLM soruları #32) | `client/main.tsx` (`CompanyInterviewPlanView`), `server/stage3.ts` (`/api/company/positions/:id/plan`) |
| **B05** | CV Değerlendirme & Kriter Eşleştirme | CV analizi, uygunluk gerekçesi, insan incelemesi | Kısmi (kural tabanlı eşleştirme motoru, toplu CV yükleme ve sıralama; LLM yok) | `client/main.tsx` (`CompanyApplicationDetail`), `server/stage3.ts` (`/analyze-cv`) |
| **B06** | Davet ve Planlama | Alıcı, süre, son tarih, test/SMTP gönderimi | Gerçek | `client/main.tsx` (`CompanyInvitationPreview`), `server/stage2.ts` |
| **B07** | Aday Karşılaştırma | Artılar, eksiler, yetkinlik yüzdeleri, genel uyum | Gerçek (yetkinlik profili grafiği, veriye dayalı öneri) | `client/main.tsx` (`CompanyComparisonView`), `server/stage3.ts` (`/comparison`) |
| **B08** | Mülakat Raporu & Kayıt | Ses/video simülasyonu, tam transkript, kanıtlı puanlar | Kısmi (transkript, kanıt–tur bağlantısı, revizyon, PDF gerçek; ses/video kaydı canlı mülakat modülünden gelecek) | `client/main.tsx` (`CompanyReportView`), `server/stage3.ts` (`/report`) |
| **B09** | İtiraz İnceleme | İtiraz kuyruğu, kanıt inceleme, insan kararı, revizyon | Gerçek | `client/main.tsx` (`CompanyAppealsView`), `server/stage3.ts` (`/appeals/:id/decide`) |
| **B10** | Ekip ve Ayarlar | Roller, yetkiler, geri bildirim, kayıt saklama politikası | Gerçek (ekip daveti tek kullanımlık bağlantıyla) | `client/main.tsx` (`CompanySettingsView`), `server/stage3.ts` (`/team`, `/settings`, `/audit-logs`) |

### Aday Ekranları (C01–C12)
| Kod | Ekran Adı | PDF Açıklaması | Durum | Uygulama Karşılığı |
|---|---|---|---|---|
| **C01** | E-posta ile Giriş | Şifresiz aday girişi | Gerçek | `client/main.tsx` (`Login kind="candidate"`) |
| **C02** | Kod Doğrulama | 6 haneli tek kullanımlık kod | Gerçek | `client/main.tsx` (`CandidateVerify`), `server/index.ts` |
| **C03** | Davet Kabul | Pozisyon, şirket, süre, son tarih | Gerçek | `client/main.tsx` (`CandidateInvitationView`), `server/stage2.ts` |
| **C04** | Davet Doğrulama | Davet e-postası doğrulama | Gerçek | Ortak `CandidateVerify` bileşeni |
| **C05** | Bilgilendirme Onayı | AI görüşmesi, kayıt ve teknik ilkeler | Ayrı modül (bu depoda simülasyon) | `CandidateInterviewRoom` (`step='briefing'`) |
| **C06** | Cihaz Kontrolü | Canlı kamera, mikrofon seviye ölçeri, hoparlör testi | Ayrı modül (bu depoda simülasyon) | `CandidateInterviewRoom` (`step='device_check'`) |
| **C07** | AI Mülakat Odası | Konferans sahnesi, sesli soru/cevap, transkript, takip soruları | Ayrı modül (bu depoda simülasyon) | `CandidateInterviewRoom` (`step='interview'`) |
| **C08** | Uygulamalı Görev | Pozisyona göre SQL / Kodlama, konsol çıktısı | Kısmi (SQL izole PGlite'ta gerçekten çalışır ve beklenen çözümle karşılaştırılır; JavaScript çalıştırılmaz, #38) | `CandidateInterviewRoom` (`step='task'`) |
| **C09** | Tamamlanma | Teslim onayı ve sonraki adımlar | Ayrı modül (bu depoda simülasyon) | `CandidateInterviewRoom` (`step='completed'`) |
| **C10** | Başvuru Durumu | Başvuru listesi ve aşama takibi | Gerçek (insan onaylı geri bildirim raporu; KVKK veri dışa aktarma ve silme talebi) | `client/main.tsx` (`CandidateHome`, `CandidateApplicationDetail`) |
| **C11** | İtiraz Başvurusu | Gerekçeli itiraz, zaman referansı | Gerçek | `client/main.tsx` (`CandidateApplicationDetail` itiraz formu) |
| **C12** | Görüşmeye Devam | Kesinti sonrası son adımdan devam etme | Ayrı modül (bu depoda simülasyon) | `server/stage3.ts` oturum kurtarma, `CandidateInterviewRoom` |

---

## 2. Gereksinim Karşılama Matrisi

- **AUTH-01 – AUTH-07**: 6 haneli tek kullanımlık kod, 10 dk süre sonu, tek kullanım, 5 yanlış deneme sınırı, hesap varlığını açığa çıkarmama, rol bazlı şirket yetkilendirmesi (`admin`, `recruiter`, `reviewer`).
- **JOB-01 – JOB-04**: Başlık, iş tanımı, zorunlu/tercih edilen kriter ayrımı, toplam %100 ağırlık doğrulaması (`server/validation.ts`), sürümlü plan ve rubrik modeli (`interview_plans`).
- **CV-01 – CV-05**: PDF metin çıkarımı (`server/cv-analysis.ts`), gereksinim eşleştirme matrisi (Tam / Kısmi / Eksik), somut CV bölüm/sayfa alıntıları, bozuk veya kısa CV için `needs_review` toleransı (CV-04), CV uygunluğu ile mülakat puanının ayrı tutulması (CV-05).
- **INT-01 – INT-08** *(Ayrı modül; bu depoda simülasyon)*: Türkçe sesli mülakat (Web Speech API TTS/STT), CV projelerine özel soru üretimi (AC-04), dinamik takip soruları ("Adayı terletme" mimari derinleştirme), soruyu tekrar dinleme ve açıklama isteme butonları (INT-05), canlı kalan süre sayacı (INT-07), kesinti sonrası kaydedilen adımdan devam (INT-08).
- **TASK-01 – TASK-05** *(Kısmi)*: Pozisyona göre SQL sorgulama, kodlama veya vaka görevi. SQL, ayrı iş parçacığında ve bellek içi izole PostgreSQL'de (PGlite) 5 sn sınırla çalıştırılır; sonuç şirketin beklenen çözümüyle satır, kayıt, değer ve sıralama açısından karşılaştırılır ve teslim kaydına yazılır (`server/sql-runner.ts`). Beklenen çözüm adaya gönderilmez. JavaScript görevleri henüz çalıştırılmaz (#38).
- **REP-01 – REP-06** *(Kısmi)*: Tam soru-cevap transkripti, tur bazında kanıt referansları (`evidence_items` → transkript turu), veriden türetilen eksik kanıt uyarısı (AC-07), PDF çıktısı. Ses/video kaydı ve zaman damgaları canlı mülakat modülünden gelecek (#3, #4); model/istem sürüm kaydı yol haritasında (#28).
- **APP-01 – APP-07**: Adayın gerekçeli itirazı, yetkili insan ekibine atanması, gerekçeli puan revizyonu (`/revise`), eski/yeni değerlerin ve yapan kişinin `audit_logs` tablosunda saklanması.
- **NFR-01 – NFR-10**: Sade ve profesyonel arayüz (lacivert/slate/mavi), kontrast ve klavye uyumu, sunucu taraflı şirket izolasyonu (`organization_id`), süreli tokenler, model çıktılarında prompt injection izolasyonu, veri saklama politikası yapılandırması (B10), KVKK açık rıza ve ilgili kişi talepleri, sunucu tarafı kör değerlendirme, 4/5 kuralı ile adil değerlendirme denetimi.

---

## 3. Doğrulama ve Test Sonuçları

- `npm test`: 25 birim testi başarılı (SQL yürütme ve karşılaştırma, kör değerlendirme maskelemesi, 4/5 kuralı, geri bildirim, toplu CV kimlik çıkarımı dahil). Testler üretim kodunu doğrudan çağırır (`server/scoring.ts`, `server/competency-catalog.ts`, `server/cv-analysis.ts`): CV PDF doğrulama, CV eşleştirme (CV-01/CV-04), genel puan formülü ve eksik kanıt politikası (AC-11, AC-07), revizyon (AC-12), eşzamanlı düzenleme çakışması (APP-07), davet erişimi (AC-02, AC-14), görev teslim doğrulaması (AC-08), içerik tabanlı puanlama (#1), yetkinliğe özgü soru planı (#5), iş tanımından yetkinlik önerisi (#68), SMTP tanılama.
- `npm run test:integration` (4/4 başarılı; toplu CV, SQL görevi, kör değerlendirme, geri bildirim ve KVKK silme akışı dahil) ve `npm run test:browser`: gerçek PostgreSQL üzerinde geçici veritabanıyla şirket/aday izolasyonu, rol, kod, davet, ekip daveti ve e-posta akışları.
- `npm run build`: TypeScript tip denetimi ve Vite üretim derlemesi.
