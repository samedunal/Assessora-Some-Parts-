# E-posta modu ve SMTP kurulumu

Üç mod vardır: `MAIL_MODE=disabled` tüm gönderimi kapatır; `MAIL_MODE=test` yalnız `NODE_ENV=development` ile çalışır, gerçek e-posta göndermez ve aday kodunu yerel doğrulama ekranında gösterir; `MAIL_MODE=smtp` gerçek SMTP aktarımını kullanır. Test modu üretimde açılamaz. Gerçek modda kod API yanıtında, ekranda veya loglarda bulunmaz. Her iki gönderim türünde de iş durumu PostgreSQL `email_jobs` tablosuna kaydedilir.

Gerçek gönderimi kurmak için kendi seçtiğiniz SMTP sağlayıcısında hesap açın, sağlayıcının istediği uygulama parolasını veya SMTP kimlik bilgilerini oluşturun ve gönderen adresini/alan adını doğrulayın. Sağlayıcının gerektirdiği DNS kayıtlarını (ör. SPF/DKIM) yapılandırın. Parolayı sohbete veya git'e yazmayın. Yalnız git tarafından dışlanan yerel `.env` dosyasında şu değerleri ayarlayın:

```dotenv
MAIL_MODE=smtp
SMTP_HOST=smtp.saglayici.example
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-app-password
MAIL_FROM=dogrulanmis-gonderici@example.com
APP_PUBLIC_URL=https://yayindaki-uygulama.example
CODE_SIGNING_KEY=en-az-32-karakterlik-kalici-rastgele-gizli-anahtar
```

Port `465` doğrudan TLS, diğer portlar zorunlu STARTTLS kullanır. `CODE_SIGNING_KEY` değiştirilirse bekleyen kodlar doğrulanamaz; gizli ve kalıcı tutun. `INVITATION_SIGNING_KEY` de davet bağlantılarının sürekliliği için kalıcı olmalıdır. `APP_PUBLIC_URL` davet e-postasındaki bağlantının taban adresidir. SMTP modunda davet göndermek için dışarıdan erişilebilir **HTTPS** adresi gerekir; `localhost` başka cihazlarda çalışmaz. Şu anki yerel uygulama yalnız `127.0.0.1` üzerinde dinler. Gerçek dış erişim için HTTPS ters vekil, alan adı ve dağıtım ayrıca kurulmalıdır; bu kurulum yapılmadı.

`.env` değişiminden sonra uygulamayı yeniden başlatın. `npm run mail:check` yalnız yerel `.env` dosyasını yükleyip kaynak eşleşmesini, port/TLS seçimini, SMTP bağlantısını ve kimlik doğrulamasını sınar. Başarısızlıkta güvenli hata kodu, SMTP yanıt kodu ve aşamayı gösterir; parola veya sunucunun ham hata metnini yazdırmaz. Komut **e-posta göndermez** ve gönderen yetkisini veya gelen kutusuna teslimi doğrulamaz. Ardından sizin seçeceğiniz bir test adresini şirket panelinden aday olarak ekleyin, kod isteyin ve gelen kutusunda kodu görüp giriş yapın. Aynı adrese yalnız sizin başlattığınız bir daveti göndererek önizleme, sağlayıcı kabulü ve gelen kutusunu ayrı ayrı kontrol edin. Mevcut adaylara toplu gönderim yapmayın.

Kod 10 dakika geçerli ve tek kullanımlıktır. Doğrulama ekranındaki **Kodu yeniden iste** işlemi önceki kodları geçersiz kılar. Aynı e-posta için 10 dakikada en fazla üç, aynı IP için saatte en fazla yirmi istek; kod başına en fazla beş yanlış deneme vardır. Kayıtlı ve kayıtsız adresler gerçek modda aynı genel yanıtı alır. Test modunda görünen kod yalnız yerel geliştirme kolaylığıdır.

Davet **Hazırlandı** durumunda başlar. Yetkili şirket çalışanı önizlemede alıcı, şirket, pozisyon, son katılım ve bağlantıyı gördükten sonra **E-posta ile gönder** düğmesine basar. Gönderim durumları: bekliyor, gönderiliyor, sağlayıcı kabul etti, başarısız ve belirsiz. **Sağlayıcı kabulü gelen kutusuna teslim kanıtı değildir.** Başarısız iş elle tekrar başlatılabilir; sonucu belirsiz iş kontrolsüz otomatik tekrarlanmaz. Aynı davet için tek kalıcı iş kullanılır. İptal edilmiş veya süresi dolmuş davet gönderilemez. İptal işlemi daha önce kabul edilmiş e-postayı geri alamaz, fakat bağlantıyı geçersiz kılar.

## Yerel demo: gerçek e-posta + ekranda kod

Demo adaylarının adresleri (`@example.com`) gerçek değildir; SMTP modunda bu adaylara kod ulaşmaz. Yerel sunumda hem gerçek adreslere e-posta göndermek hem de demo adaylarıyla giriş yapabilmek için `.env` içinde:

```dotenv
NODE_ENV=development
MAIL_MODE=smtp
MAIL_SHOW_CODE_IN_DEV=true
```

Bu durumda kod girilen adrese SMTP ile gönderilir **ve** doğrulama ekranında da gösterilir. Ayar yalnız `NODE_ENV=development` iken etkilidir; üretimde kod hiçbir yanıtta yer almaz.

Gmail ile: Google hesabında 2 adımlı doğrulamayı açın, **Uygulama şifreleri** sayfasından 16 karakterlik bir şifre oluşturun ve `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER` ve `MAIL_FROM` olarak Gmail adresinizi, `SMTP_PASSWORD` olarak bu uygulama şifresini (boşluksuz) yazın.
