# Windows geliştirme makinesi kurulum notları

> Bu notlar ekipteki bir Windows geliştirme makinesine özeldir ve tarihsel kayıt olarak saklanır. Genel kurulum için [README](../README.md) dosyasına bakın.

### Bu makinedeki durum

- Windows 11 Pro; PostgreSQL 18.3 kurulu. Docker kurulu değil, WSL Ubuntu duruyor. Docker kurulumu gerekmedi.
- Kullanıcıya ait yerel PostgreSQL kümesi `data/postgres18` altında oluşturuldu. Yalnız `127.0.0.1:5432` üzerinde dinler; Windows servisi olarak kayıtlı değildir. Yeniden başlatmadan sonra aşağıdaki `pg_ctl start` komutu gerekir.
- `.env` içinde yerel bağlantı ayarları var ve git dışında tutuluyor. Parola README'ye yazılmadı.
- `assessora` veritabanına migration ve **yalnız bir kez** SQLite aktarımı uygulandı. Kaynak `data/assessora.db` ve tutarlı yedek `data/backups/assessora-before-postgres-2026-10-25.db` korunuyor.
- İlk SQLite aktarımındaki kalıcı kayıtlar: şirket 1, kullanıcı 1, üyelik 1. Sonradan oluşturulan aday/pozisyon/başvurular korunur; sayıları değişebilir. Eski oturumlar ve kısa ömürlü kodlar taşınmadı.
- İkinci aşama öncesi PostgreSQL yedeği `data/backups/assessora-before-stage2-2026-10-25.dump` dosyasında korunur. `002_application_invitation.sql` eklemeli migration olarak uygulandı; aktarılan hesap ve kayıtlar sıfırlanmadı.
- Aktarılan geliştirme şirket hesabıyla gerçek API girişi ve paneli doğrulandı; şifresi değiştirilmedi. PostgreSQL `pg_ctl restart` sonrası API bağlantısının geri geldiği kontrol edildi.
- E-posta aşaması öncesi yedek `data/backups/assessora-before-email-2026-10-25.dump` alındı. `003_email_delivery.sql` eklemeli migration uygulandı. Bu kontrol sırasında gerçek veritabanında şirket 1, kullanıcı 1, üyelik 1, aday 1, pozisyon 1, başvuru 1, davet 0 ve migration 3 vardı; mevcut kayıtlar sıfırlanmadı.

### Bu makinede başlatma (PowerShell)

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D 'C:\Users\Azra\Assessora\data\postgres18' status
# Sunucu durmuşsa:
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D 'C:\Users\Azra\Assessora\data\postgres18' -l 'C:\Users\Azra\Assessora\data\postgres18.log' -o '-h 127.0.0.1 -p 5432' start
& 'C:\Program Files\PostgreSQL\18\bin\pg_isready.exe' -h 127.0.0.1 -p 5432
npm run dev
```

Tarayıcıda `http://127.0.0.1:5173` adresini açın. Vite 5173, API 3001 kullanır. **`.env` değiştirildiğinde çalışan `npm run dev` sürecini tamamen durdurup yeniden başlatın.** Vite arayüzü kendi kendine yenilense de API eski SMTP ayarlarıyla çalışmaya devam edebilir. Aktarılan geliştirme şirket hesabının kimlik bilgileri değişmedi; yeni varsayılan hesap oluşturulmadı. Otomatik tarayıcı testi ayrı geçici veritabanında yapılır.

### Aktarımı başka bir boş veritabanında yineleme

Mevcut `assessora` veritabanına aşağıdaki aktarımı **tekrar uygulamayın**. Yalnız yeni ve boş bir hedef veritabanında, o veritabanına işaret eden `.env` ile:

```powershell
npm run migrate
npm run import:sqlite -- data/backups/assessora-before-postgres-2026-10-25.db
```

İçe aktarma, hedefte herhangi bir kalıcı kayıt varsa işlem yapmadan durur. Veri tek veritabanı işleminde aktarılır ve tablo sayıları karşılaştırılır. Kaynak SQLite dosyası silinmez. Seed komutları aktarım sırasında çalıştırılmaz.

### Tarayıcıda ikinci aşamayı deneme

1. `/sirket/giris` ekranında mevcut geliştirme şirket hesabınızla giriş yapın. Şifreyi bilmiyorsanız hesabı sıfırlamayın; ayrı test veritabanında `npm run test:browser` akışı doğrular.
2. **Yeni pozisyon** oluşturun. Yetkinlik ağırlıklarını toplam `%100` yapın; **Zorunlu** işaretiyle zorunlu ve tercih edilenleri ayırın.
3. Pozisyon detayında **Düzenle** ile durumu **Aktif** yapın. İçerik veya yetkinlik değişikliği değerlendirme planının yeni sürümünü oluşturur.
4. **Aday ekle** ile ad, e-posta ve pozisyon seçip başvuru oluşturun. Aynı e-posta aynı pozisyona yeniden eklenirse açık hata gösterilir. Başka şirketteki adayın başvuruya özel adı görünmez.
5. Başvuru detayından en fazla 5 MB PDF CV yükleyin. **Yüklendi · İnceleme bekliyor** durumunu ve yetkili PDF açma bağlantısını kontrol edin. CV herkese açık dizinde değildir; yüklenen dosya bu sürümde değiştirilemez.
6. **Davet hazırla** ile tahmini süre ve son katılım tarihini girin. Önizlemede alıcıyı, şirketi, pozisyonu, saat dilimli son katılım tarihini ve bağlantıyı kontrol edin. Yerel test modundaysanız **E-posta ile gönder** düğmesi yalnız sahte taşıyıcıyı çalıştırır; gerçek e-posta gitmez. Gerçek SMTP modu ve dış HTTPS adresi kurulmadan gerçek davet göndermeyin.
7. Yerel test bağlantısını özel tarayıcı penceresinde açın. Şirket panelinde başvuruya eklediğiniz adayın e-posta adresini girip **Kod iste** deyin. Test modunda kod sonraki ekranda görünür; gerçek SMTP modunda kodu gelen kutusunda arayın. Kodu girip **Doğrula** deyin. Daveti, başvuru detayını ve **Başvurularım** panelindeki açık daveti görün. Yalnız bağlantı, giriş olmadan daveti açmaz.
8. Şirket ekranından daveti iptal ettiğinizde aday bağlantısı kapanır. Pozisyon kapatılırsa açık davetler de iptal edilir. Bu ekranda mülakat başlatılmaz.

Gerçek veritabanında deneme yaparsanız oluşan aday ve CV kayıtları kalıcıdır. Otomatik tarayıcı ve entegrasyon testleri ayrı geçici PostgreSQL veritabanları kullanır.

Bu makinede SMTP hesabı henüz yapılandırılmadığından hiçbir adrese gerçek kod veya davet gönderilmez. Test modunda kodu görmeden sayfayı yenilerseniz giriş ekranına dönüp yeniden kod isteyin; istek sınırına dikkat edin.
