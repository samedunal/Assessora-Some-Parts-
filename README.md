# Assessora — Kanıta Dayalı Yapay Zeka Destekli Mülakat ve Aday Değerlendirme Platformu

Assessora, şirketlerin pozisyona özel yetkinlikleri tanımladığı, adayları CV'den mülakata kadar **kanıta dayalı** değerlendirdiği ve son kararı **insanın verdiği** bir işe alım platformudur. Bilişim Sistemleri Mühendisliği bitirme projesidir.

Temel ilkeler:

- **Kanıt:** Her yetkinlik puanı transkriptteki bir alıntıya ve tura bağlanır. Kanıt yoksa puan uydurulmaz; zorunlu yetkinlikte kanıt eksikse genel puan hesaplanmaz (AC-07).
- **İnsan gözetimi:** Yapay zeka çıktısı karar desteğidir. Değerlendirici puanı gerekçesiyle düzeltebilir, aday itiraz edebilir ve her değişiklik denetim kaydına yazılır.
- **Biyometrik çıkarım yok:** Görünüş, ses tonu veya duygu üzerinden kişilik ya da yetkinlik çıkarımı yapılmaz.
- **Şirket izolasyonu:** Her kayıt şirket kimliğiyle kapsamlanır. Birleşik yabancı anahtarlar çapraz şirket ilişkisini veritabanı seviyesinde reddeder.

## Özellik durumu

Durum ölçeği: **Gerçek** (uçtan uca çalışır, veritabanına dayanır) · **Kısmi** (çalışır, eksik parçası belirtilmiştir) · **Demo** (arayüz akışı var, arkasındaki motor simülasyondur) · **Ayrı modül** (proje ekibinin diğer üyeleri tarafından ayrı geliştirilir).

| Alan | Durum | Açıklama |
|---|---|---|
| Şirket girişi, roller (yönetici / işe alım uzmanı / değerlendirici), CSRF, oturum | Gerçek | Rol bazlı yetkilendirme sunucu tarafında uygulanır |
| Şifre sıfırlama ve ekip daveti | Gerçek | Tek kullanımlık, süreli bağlantılar; sabit veya varsayılan şifre yoktur |
| Pozisyon, ağırlıklı yetkinlikler (%100), sürümleme | Gerçek | Başvuru ve davet, oluşturuldukları plan sürümüne bağlıdır. Rol şablonları ve iş tanımından kural tabanlı yetkinlik önerisi (dayanak cümlesiyle) |
| Aday ve başvuru yönetimi, PDF CV yükleme | Gerçek | Çok katmanlı PDF doğrulaması; CV'ler herkese açık dizinde tutulmaz |
| Toplu CV yükleme ve ön eleme sıralaması | Gerçek | 20 PDF'e kadar; ad ve e-posta CV'den okunur (bulunamazsa uydurulmaz), analiz edilip eksik zorunlu yetkinlik ve ağırlıklı uyuma göre sıralanır |
| CV ön değerlendirme (B05) | Kısmi | Kural tabanlı eşleştirme motoru: alıntılı Tam / Kısmi / Eksik matrisi. LLM katmanı yol haritasında (#27) |
| Davet hazırlama ve e-posta gönderimi (B06) | Gerçek | Kalıcı e-posta iş kuyruğu, durum takibi, SMTP veya test modu |
| Aday e-posta koduyla giriş (C01–C04) | Gerçek | 6 haneli tek kullanımlık kod, süre ve deneme sınırları |
| İşe alım analitiği (B02) | Gerçek | Huni, puan dağılımı, yetkinlik ortalamaları, süre ve kalite metrikleri, pozisyon filtresi, CSV dışa aktarma |
| Aday karşılaştırma (B07) | Gerçek | Yetkinlik profili grafiği, puan farkları ve veriye dayalı öneri |
| Mülakat raporu (B08) | Kısmi | Transkript, kanıt–tur bağlantısı, insan revizyonu ve PDF çıktısı gerçek. Ses/video kaydı canlı mülakat modülünden gelecek |
| İtiraz ve insan incelemesi (B09, C11) | Gerçek | Gerekçeli karar, puan revizyonu, denetim kaydı |
| Ekip, ayarlar, denetim kayıtları (B10) | Gerçek | |
| Adaya geri bildirim raporu | Gerçek | İnsan onayıyla yayımlanır; yetkinlik seviyesi (veya puan), güçlü yönler, gelişim alanları, öneriler |
| KVKK: aydınlatma, açık rıza, veri hakları | Gerçek | Sürümlü rıza, `/kvkk` aydınlatma metni, JSON veri dışa aktarma, silme talebi → onaylı anonimleştirme, denetim kaydı |
| Kör değerlendirme | Gerçek | Politika ile (değerlendiriciler / tüm ekip) aday kimliği **sunucu tarafında** takma adla değiştirilir; CV belgesi açılamaz |
| Adil değerlendirme denetimi (4/5 kuralı) | Gerçek | Gönüllü ve ayrı tutulan beyana dayalı; en az 3 kişilik gruplarda CV ve mülakat aşaması etki oranları |
| Canlı mülakat odası (C05–C09, C12) | Ayrı modül | Bu depodaki mülakat odası bir **simülasyondur**. Gerçek sesli/görüntülü mülakat modülü ayrı geliştirilir ve entegre edilecektir |
| Mülakat planı ve soru üretimi (B04) | Kısmi | Yetkinlik kataloğundan her gereksinime özgü soru ve takip sorusu; görev türü ağırlıklı yetkinliklere göre seçilir. CV'ye özel LLM soruları yol haritasında (#32) |
| Mülakat puanlama motoru | Kısmi | Kural tabanlı, cevap içeriğine dayanır: ilgililik, somutluk, sahiplik, gerekçe ve sonuç sinyalleri; kanıt yoksa puan uydurulmaz. LLM değerlendirmesi yol haritasında (#34) |
| Uygulamalı görev çalıştırma (C08) | Kısmi | **SQL gerçek**: ayrı iş parçacığında, bellek içi izole PostgreSQL'de (PGlite/WASM) 5 sn sınırla çalışır ve şirketin beklenen çözümüyle karşılaştırılır. JavaScript kodlama görevleri henüz çalıştırılmıyor (#38) |

Ayrıntılı gereksinim karşılama tablosu: [docs/requirements-stage3.md](docs/requirements-stage3.md).

## Mimari

```
React 19 + Vite 7 (client/)  ──HTTP/JSON + CSRF──▶  Express 5 + TypeScript (server/)  ──pg──▶  PostgreSQL 18
                                                         │
                                                         ├─ e-posta iş kuyruğu (email_jobs) → SMTP / test taşıyıcısı
                                                         ├─ CV analizi (pdfjs-dist metin çıkarımı + kural motoru)
                                                         └─ denetim kaydı (audit_logs)
```

| Katman | Teknoloji |
|---|---|
| İstemci | React 19, React Router 7, TypeScript 5.9, Vite 7; bağımlılıksız SVG grafikler (`client/charts.tsx`) |
| Sunucu | Node.js, Express 5, TypeScript (tsx), parametreli SQL (`pg`) |
| Veritabanı | PostgreSQL 18, sürümlü SQL migration'ları (`pg-migrations/`) |
| E-posta | nodemailer; `disabled` / `test` / `smtp` modları ([docs/eposta-kurulumu.md](docs/eposta-kurulumu.md)) |
| Dağıtım | Dockerfile, `compose.yaml`, Caddy (otomatik HTTPS ters vekil) |
| Test | `node:test` birim testleri, gerçek PostgreSQL ile entegrasyon testleri, playwright-core ile tarayıcı testi |

Klasör yapısı:

```
client/          React arayüzü (main.tsx, charts.tsx, styles.css)
server/          API rotaları (index.ts, stage2.ts, stage3.ts), CV analizi, e-posta, güvenlik, demo verisi
pg-migrations/   Sürümlü veritabanı şeması
integration/     Entegrasyon ve tarayıcı testleri (geçici veritabanı kullanır)
docs/            Mimari, gereksinimler, kurulum notları
```

## Kurulum

Gereksinimler: Node.js 22 veya üzeri ve PostgreSQL 16 veya üzeri. Docker isteğe bağlıdır.

```bash
npm install
cp .env.example .env          # DATABASE_URL, gizli anahtarlar ve MAIL_MODE değerlerini düzenleyin
# PostgreSQL'i Docker ile çalıştırmak isterseniz:
docker compose up -d postgres
npm run migrate               # tekrar çalıştırılabilir
npm run dev                   # arayüz http://127.0.0.1:5173, API 3001
```

Yerel geliştirmede `.env` içinde `NODE_ENV=development` ve `MAIL_MODE=test` önerilir. Bu modda gerçek e-posta gönderilmez; aday kodu ve şifre belirleme bağlantıları ekranda gösterilir. `.env` değiştiğinde `npm run dev` sürecini yeniden başlatın.

### Demo verisi

```bash
npm run seed:demo
npm run demo:cvs     # toplu CV yükleme demosu için docs/demo-cv/ altına örnek PDF'ler
```

Bu komut yalnız **yerel geliştirme veritabanı** içindir: veritabanındaki ilk şirketi "Atlas Teknoloji A.Ş." adıyla demo şirketine dönüştürür. Ardından 3 pozisyon, 10 aday, gerçek PDF CV'ler ve analizleri, transkriptler, kanıtlı puanlar, bir itiraz ve bir insan revizyonu oluşturur. Tekrar çalıştırılabilir; kayıtları çoğaltmaz. Demo hesaplarının şifresi `server/seed-pdf-demo.ts` içinde tanımlıdır. Üretim koruması ve ayrı demo veritabanı #66'da planlanmıştır.

| Hesap | Rol |
|---|---|
| `admin@atlasteknoloji.com` | Yönetici |
| `ik@atlasteknoloji.com` | İşe alım uzmanı |
| `degerlendirici@atlasteknoloji.com` | Değerlendirici |

## Testler

```bash
npm test                  # birim testleri
npm run test:integration  # geçici PostgreSQL veritabanında entegrasyon testleri
npm run test:browser      # başsız tarayıcıyla uçtan uca akış (3001 ve 5173 portları boş olmalı)
npm run build             # tip denetimi + üretim derlemesi
```

Entegrasyon ve tarayıcı testleri kendi geçici veritabanlarını oluşturup sonunda siler; geliştirme veritabanına dokunmaz.

## Bilinen sınırlamalar

- Mülakat odası bu depoda simülasyondur. Ses/video kaydı, gerçek zamanlı ses ve zaman damgalı transkript, ayrı geliştirilen canlı mülakat modülüyle gelecektir (#3, #4, #30, #31, #39, #40).
- Mülakat puanları ve soru üretimi kural tabanlıdır (cevap içeriğine ve yetkinlik kataloğuna dayanır); LLM tabanlı değerlendirme henüz bağlanmadı (#27, #32, #34).
- Uygulamalı görevde SQL çalıştırılır; JavaScript kodlama görevleri güvenlik nedeniyle henüz çalıştırılmaz (#38).
- Kör değerlendirme maskelemesi ad, e-posta, telefon ve dosya adını kapsar; CV metninde kimliği dolaylı ele veren bilgiler (okul, şehir) gizlenmez.

Tüm iyileştirme planı ve yol haritası GitHub Issues'ta ana takip issue'su #63 altında toplanmıştır.

## Belgeler

- [docs/sunum-demo-senaryosu.md](docs/sunum-demo-senaryosu.md): adım adım sunum demosu ve olası sorular
- [docs/mimari-diyagramlar.md](docs/mimari-diyagramlar.md): C4, ERD, durum makineleri, süreç ve akış diyagramları
- [docs/architecture.md](docs/architecture.md): kapsam, açık kararlar, alan sınırları
- [docs/requirements-stage3.md](docs/requirements-stage3.md): ekran ve gereksinim karşılama durumu
- [docs/requirements-stage1.md](docs/requirements-stage1.md): ilk aşama gereksinim eşlemesi
- [docs/eposta-kurulumu.md](docs/eposta-kurulumu.md): e-posta modları ve SMTP kurulumu
- [docs/windows-kurulum-notlari.md](docs/windows-kurulum-notlari.md): Windows geliştirme makinesi notları ve SQLite aktarımı
