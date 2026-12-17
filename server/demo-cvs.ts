// Toplu CV yükleme (#69) demosu için örnek PDF'ler üretir: `npm run demo:cvs` → docs/demo-cv/
// Kişiler kurgusaldır; e-posta adresleri ayrılmış example.com alan adındadır.
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildPdf } from './simple-pdf.ts';

const CVS: Record<string, [string, string[]]> = {
  'Nazli_Ercan_CV.pdf': ['Nazlı Ercan', ['E-posta: nazli.ercan@example.com | Istanbul', '## Özet', 'E-ticaret analitiğinde 4 yıllık deneyimli veri analisti.',
    '## İş Deneyimi', 'Kıdemli Veri Analisti - Pazaryeri A.S. (2022 - Günümüz)', '- SQL ve PostgreSQL ile sorgu optimizasyonu; EXPLAIN ile indeks tasarımı, rapor süresini %70 kısalttım.', '- Python ve Pandas ile kampanya etki analizleri.',
    '## Projeler', '- Sepet Terk Analizi: Python, kök neden analizi ve problem çözme; dönüşüm %8 arttı.',
    '## Eğitim', 'Istanbul Teknik Üniversitesi - Endüstri Mühendisligi (2016 - 2020)', '## Yetenekler', 'SQL, PostgreSQL, Python, Pandas, Veritabanı Optimizasyonu, Problem Çözme, Vaka Analizi']],
  'Kerem_Aslan_CV.pdf': ['Kerem Aslan', ['E-posta: kerem.aslan@example.com | Ankara', '## Özet', 'Raporlama ve panolar üzerine 2 yıllık deneyim.',
    '## İş Deneyimi', 'Raporlama Uzmanı - Enerji A.S. (2024 - Günümüz)', '- Excel ve Power BI ile aylık yönetim raporları.', '- Temel SQL sorguları ile veri çekme.',
    '## Eğitim', 'Hacettepe Üniversitesi - İstatistik (2019 - 2023)', '## Yetenekler', 'Excel, Power BI, SQL, Raporlama']],
  'Derya_Tunc_CV.pdf': ['Derya Tunç', ['E-posta: derya.tunc@example.com | Izmir', '## Özet', 'Operasyon verisiyle karar destek çalışmaları yapan analist.',
    '## İş Deneyimi', 'Veri Analisti - Lojistik A.S. (2023 - Günümüz)', '- Python ile rota ve teslimat verisi analizi.', '- Gecikme vakalarında vaka analizi ve problem çözme oturumları yürüttüm.',
    '## Eğitim', 'Dokuz Eylül Üniversitesi - Matematik (2018 - 2022)', '## Yetenekler', 'Python, Pandas, Vaka Analizi, Problem Çözme, Tableau']],
  'Eposta_Olmayan_CV.pdf': ['Ozan Kılıç', ['Tel: 0555 000 00 00 | Bursa', '## Özet', 'Veri analitiği alanında yeni mezun.',
    '## İş Deneyimi', 'Stajyer - Tekstil A.S. (2025, 4 ay)', '- Python ile veri temizleme.', '## Eğitim', 'Uludağ Üniversitesi - Bilgisayar Mühendisligi (2021 - 2025)', '## Yetenekler', 'Python, SQL']],
  'Fatura_Ornegi.pdf': ['FATURA', ['Fatura No: 2026-00042', 'Tarih: 01.12.2026', 'Ürün: Danışmanlık hizmeti', 'Tutar: 12.000 TL', 'KDV: 2.400 TL', 'Genel Toplam: 14.400 TL', 'Ödeme vadesi: 30 gün']]
};

const dir = 'docs/demo-cv';
mkdirSync(dir, { recursive: true });
for (const [file, [title, lines]] of Object.entries(CVS)) writeFileSync(`${dir}/${file}`, buildPdf(title, lines));
console.log(`✓ ${Object.keys(CVS).length} örnek PDF üretildi: ${dir}/`);
