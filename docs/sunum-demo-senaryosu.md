# Sunum Demo Senaryosu

Bu senaryo yaklaşık 15 dakikalık canlı gösterim içindir. Her adımda neyin gösterileceği, hangi gereksinimi karşıladığı ve vurgulanacak cümle yazılıdır. Canlı mülakat odası proje ekibinin diğer üyeleri tarafından ayrı geliştirildiği için bu senaryoda yer almaz; o bölüm onların sunumuna bırakılır.

## Hazırlık (sunumdan 10 dakika önce)

```bash
npm run migrate        # 001–012 migration'ları
npm run seed:demo      # tutarlı demo verisi (tekrar çalıştırılabilir)
npm run demo:cvs       # docs/demo-cv/ altına toplu yükleme için örnek PDF'ler
npm run dev            # http://127.0.0.1:5173
```

Kontrol listesi:

- [ ] `.env`: `NODE_ENV=development`, `MAIL_MODE=test` (aday giriş kodu ekranda görünür).
- [ ] Ayarlar → Politika → **Kör değerlendirme: Kapalı** (demo sonunda açılacak).
- [ ] Tarayıcıda iki pencere: biri şirket (yönetici), biri gizli pencerede aday.
- [ ] Toplu CV adımında aynı dosyalar ikinci kez yüklenirse "zaten başvurusu var" diye atlanır; bu da gösterilebilir.

Hesaplar: `admin@atlasteknoloji.com` (yönetici), `ik@atlasteknoloji.com` (işe alım), `degerlendirici@atlasteknoloji.com` (değerlendirici). Şifre `server/seed-pdf-demo.ts` içindedir. Aday: `ayse.yilmaz@example.com` (kod ekranda görünür).

---

## Akış

### 1. Genel bakış ve analitik (B02) — 1,5 dk

**Göster:** Genel bakış → KPI şeridi, işe alım hunisi, puan dağılımı, yetkinlik ortalamaları, pozisyon filtresi, CSV indirme.

**Söyle:** "Panodaki her sayı veritabanındaki gerçek kayıtlardan hesaplanıyor; sabit değer yok."

### 2. Pozisyon oluşturma (B03, JOB-01…04, #68) — 2 dk

**Göster:** Pozisyonlar → Yeni pozisyon →

1. Rol şablonu seç (ör. Veri Analisti) ya da iş tanımını yapıştır.
2. **"İş tanımından yetkinlik öner"** → yetkinlikler, ağırlıklar (toplam %100), "tercihen" geçenlerin *tercih edilen* olarak işaretlenmesi, her önerinin yanında **ilandaki dayanak cümlesi**.

**Söyle:** "Sistem öneriyor, insan onaylıyor. Her öneri ilandaki cümleye dayanıyor; açıklanabilir."

### 3. Mülakat planı ve gerçek SQL görevi (B04, TASK-01…05, #5, #37) — 2 dk

**Göster:** Veri Analisti → Mülakat Planı →

- Her yetkinliğe **farklı** soru ve takip sorusu.
- Görev şablonunda **Beklenen Çözüm** (adaya gösterilmez).
- **"Görevi dene"** alanında sorguyu değiştir (ör. `HAVING` koşulunu sil) → **Çalıştır ve kontrol et** → satır sayısı / doğru kayıtlar / değerler denetiminin kırmızıya döndüğünü göster.

**Söyle:** "Aday SQL'i uygulama veritabanında değil; her seferinde sıfırdan kurulan, bellek içi, izole bir PostgreSQL'de (PGlite/WASM) ayrı iş parçacığında ve 5 saniye sınırıyla çalışıyor."

### 4. Toplu CV yükleme ve ön eleme (B05, CV-01…05, #69) — 2 dk

**Göster:** Pozisyon detay → **Toplu CV yükle** → `docs/demo-cv/` içindeki 5 PDF'i sürükle → Yükle ve analiz et.

- 3 CV sıralandı (eksik zorunlu yetkinlik → ağırlıklı uyum).
- `Eposta_Olmayan_CV.pdf` **atlandı**: "bilgi uydurulmaz".
- `Fatura_Ornegi.pdf` **reddedildi**: çok katmanlı PDF doğrulaması.

Ardından CV Değerlendirme ekranında bir adayın eşleşme matrisini ve **CV'den alıntılarını** göster.

### 5. Mülakat raporu (B08, REP-01…06, #1, #2) — 2,5 dk

**Göster:** Adaylar → Deniz Yılmaz → Mülakat Raporu →

- Yetkinlik puanlarının **gerekçesi** (ilgililik/somutluk/sahiplik/gerekçe/sonuç puanları) ve **tura bağlı kanıt alıntısı**; alıntıya tıklayınca transkriptteki tura gider.
- Uygulamalı görev: **Sorguyu çalıştır ve beklenen sonuçla karşılaştır** → Deniz'in sorgusu tarih filtresini unuttuğu için *beklenenden farklı* çıkar; Ayşe'nin raporunda aynı denetim *eşleşiyor* der.
- Kayıt yoksa dürüst "kayıt bulunmuyor" kartı (canlı modül doldurduğunda oynatıcı otomatik açılır).

**Söyle:** "Puanı veren her kural görünür; kanıt yoksa puan uydurulmuyor, *eksik kanıt* olarak işaretleniyor (AC-07)."

### 6. Adaya geri bildirim (#72) — 1,5 dk

**Göster:** Raporun sağ üstünde **Adaya Geri Bildirim** → *Aday gözünden önizle* → kişisel not → **Onayla ve adaya yayımla**.

Aday penceresinde (`ayse.yilmaz@example.com`) başvuru detayında yetkinlik seviyeleri, güçlü yönler, gelişim alanları ve öneriler görünür.

**Söyle:** "Aday yalnız insan onayından sonra görür. Rakiplerin çoğu adaya hiçbir geri bildirim vermiyor; şeffaflık bizim farkımız."

### 7. İtiraz ve insan revizyonu (B09, C11, APP-01…07) — 1,5 dk

**Göster:** İtiraz İnceleme → Ece Demir → itirazın ilgili olduğu yetkinlik ve **yalnız o yetkinliğe ait konuşma turları** → puanı gerekçeyle revize et → denetim kaydında eski/yeni puan.

**Söyle:** "Eşzamanlı iki değerlendirici aynı puanı değiştirirse ikincisi çakışma uyarısı alır (APP-07)."

### 8. Etik, KVKK ve adil değerlendirme (#42, #43) — 2 dk

1. **Ayarlar → Politika → Kör değerlendirme: Değerlendirici rolü için açık** → değerlendirici hesabıyla giriş → adlar "Aday 7F3A" gibi takma adla, e-posta ve CV belgesi gizli. *Maskeleme sunucuda yapılır; istemci gerçek kimliği hiç almaz.*
2. **Genel bakış → Adil Değerlendirme Denetimi (4/5 kuralı)**: gönüllü beyana dayalı, ≥3 kişilik gruplarda seçilme oranları ve etki oranı.
3. Aday penceresinde **Verilerim ve Gizlilik**: aydınlatma metni (`/kvkk`), JSON veri indirme, silme talebi.
4. **Ayarlar → KVKK Talepleri**: Mert Kaya'nın silme talebi, 30 günlük yasal süre sayacı; *Sil / anonimleştir* işlemi (gösterimde onaylamadan bırakılabilir).

**Söyle:** "İşe alımda yapay zekâ AB Yapay Zekâ Yasası'nda yüksek riskli sınıfta. Bu yüzden insan gözetimi, itiraz hakkı, şeffaflık ve yanlılık denetimini en baştan tasarladık."

Gösterim sonunda kör değerlendirmeyi tekrar **Kapalı** yapın.

---

## Olası sorular ve kısa cevaplar

| Soru | Cevap |
|---|---|
| Puanlamada LLM var mı? | Şu an kural tabanlı ve açıklanabilir rubrik motoru var; her puanın gerekçesi görünüyor. LLM katmanı (yapılandırılmış çıktı, tura atıf, çoklu örnekleme) yol haritasında (#27, #34). Kural motoru, LLM için karşılaştırma tabanı olarak kalacak. |
| Kod gerçekten çalışıyor mu? | SQL görevleri evet: izole PGlite'ta çalışıp beklenen çözümle karşılaştırılıyor. JavaScript kodlama görevleri güvenlik nedeniyle henüz çalıştırılmıyor; izole yürütme ortamı #38'de. |
| Ses/video nerede? | Canlı mülakat modülü proje ekibinin diğer üyeleri tarafından geliştiriliyor. Rapor, kayıt URL'si geldiğinde oynatıcıyı otomatik gösterecek şekilde hazır. |
| Veri güvenliği? | Şirket izolasyonu her sorguda `organization_id` ile ve veritabanında birleşik yabancı anahtarlarla; CSRF, çerez oturumu, rol bazlı yetki, denetim kaydı. RLS ikinci savunma katmanı olarak planlandı (#47). |
| Test? | 19+ birim testi üretim kodunu doğrudan çağırıyor; entegrasyon testleri geçici PostgreSQL üzerinde çalışıyor. |
| Yanlılık nasıl ölçülüyor? | Gönüllü ve ayrı tutulan beyanla, 4/5 (yüzde 80) kuralı. Küçük gruplar raporlanmıyor; araç bir uyarı mekanizması, tek başına ayrımcılık tespiti değil. |

Mimari diyagramlar: [docs/mimari-diyagramlar.md](mimari-diyagramlar.md).
