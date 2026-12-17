import { DEFAULT_SQL_REFERENCE } from './sql-task.ts';
// Yetkinlik kataloğu: rol şablonları, yetkinliğe özel soru bankası, iş ilanından yetkinlik önerisi
// ve pozisyona uygun uygulamalı görev şablonu. Kural tabanlıdır ve deterministiktir; LLM katmanı
// geldiğinde (#27, #32) aynı çıktı şemasını üreten bir adaptörle değiştirilebilir.

export type CompetencyEntry = {
  key: string;
  label: string;
  /** Küçük harfli, aksan duyarlı anahtar ifadeler (Türkçe ve İngilizce). */
  keywords: string[];
  questions: string[];
  followups: string[];
  domain: 'sql' | 'coding' | 'case_study';
};

export const CATALOG: CompetencyEntry[] = [
  {
    key: 'sql', label: 'SQL ve Veritabanı Optimizasyonu', domain: 'sql',
    keywords: ['sql', 'postgres', 'postgresql', 'mysql', 'oracle', 'mssql', 'veritabanı', 'database', 'sorgu', 'query', 'indeks', 'index', 'join', 'explain', 'partition', 'normalizasyon', 'transaction'],
    questions: [
      'Yavaş çalışan bir sorguyu hızlandırdığınız bir örneği anlatır mısınız? Sorunu nasıl teşhis ettiniz, hangi değişikliği yaptınız ve iyileşmeyi nasıl ölçtünüz?',
      'Büyüyen bir tablo için indeks stratejinizi nasıl belirlersiniz? Yanlış seçilmiş bir indeksin bedelini gördüğünüz bir durum oldu mu?'
    ],
    followups: ['EXPLAIN ANALYZE çıktısında hangi satır sizi asıl darboğaza götürdü?', 'Bu iyileştirmenin yazma performansına etkisini nasıl doğruladınız?']
  },
  {
    key: 'python-data', label: 'Python ile Veri Analizi', domain: 'sql',
    keywords: ['python', 'pandas', 'numpy', 'jupyter', 'veri analizi', 'veri analitiği', 'data analysis', 'analitik'],
    questions: [
      'Dağınık bir veri kümesini analize hazır hale getirdiğiniz bir projeyi anlatır mısınız? Eksik ve hatalı verileri nasıl ele aldınız?',
      'Pandas ile çalışırken bellek veya hız sorunu yaşadığınız bir durumu ve çözümünüzü açıklar mısınız?'
    ],
    followups: ['Bu analizin sonucunu hangi karara bağladınız ve etkisini nasıl ölçtünüz?', 'Aynı işi bugün yapsaydınız neyi farklı yapardınız?']
  },
  {
    key: 'bi', label: 'Raporlama ve Veri Görselleştirme', domain: 'sql',
    keywords: ['power bi', 'tableau', 'looker', 'dashboard', 'gösterge', 'raporlama', 'görselleştirme', 'visualization', 'kpi', 'metabase'],
    questions: [
      'Yöneticilerin gerçekten kullandığı bir gösterge panosu tasarladığınız bir örneği anlatır mısınız? Hangi metrikleri neden seçtiniz?',
      'Bir paydaşın yanlış yorumladığı bir grafiği nasıl düzelttiniz?'
    ],
    followups: ['Panonun kullanımını veya etkisini nasıl takip ettiniz?', 'Metrik tanımlarında ekipler arası uyumsuzluğu nasıl çözdünüz?']
  },
  {
    key: 'ml', label: 'Makine Öğrenmesi ve Modelleme', domain: 'coding',
    keywords: ['makine öğrenmesi', 'machine learning', 'ml', 'scikit', 'sklearn', 'tensorflow', 'pytorch', 'model eğitimi', 'derin öğrenme', 'deep learning', 'yapay zeka', 'nlp', 'llm'],
    questions: [
      'Üretime aldığınız bir modelin problem tanımından dağıtımına kadar yaşam döngüsünü anlatır mısınız?',
      'Modelinizin canlı ortamda performansının düştüğünü nasıl fark ettiniz ve ne yaptınız?'
    ],
    followups: ['Başarı metriğini iş hedefiyle nasıl ilişkilendirdiniz?', 'Veri sızıntısını (data leakage) önlemek için hangi önlemleri aldınız?']
  },
  {
    key: 'node', label: 'Node.js ve TypeScript', domain: 'coding',
    keywords: ['node', 'node.js', 'nodejs', 'typescript', 'express', 'nestjs', 'javascript', 'fastify'],
    questions: [
      'Node.js servisinizde event loop’u bloklayan bir işi nasıl tespit edip çözdünüz?',
      'TypeScript tip sisteminin bir hatayı üretime çıkmadan yakaladığı ya da yakalayamadığı bir örneği anlatır mısınız?'
    ],
    followups: ['Gecikmeyi (latency) hangi metrikle izlediniz ve hedef değeriniz neydi?', 'Worker thread, kuyruk veya ayrı servis arasında nasıl seçim yaptınız?']
  },
  {
    key: 'java', label: 'Java ve Spring Boot', domain: 'coding',
    keywords: ['java', 'spring', 'spring boot', 'kotlin', 'jvm', 'hibernate'],
    questions: [
      'Spring Boot ile geliştirdiğiniz bir servisin katman yapısını ve işlem (transaction) yönetimini anlatır mısınız?',
      'JVM tarafında bellek veya GC kaynaklı bir performans sorununu nasıl çözdünüz?'
    ],
    followups: ['N+1 sorgu problemini nasıl tespit ettiniz?', 'Bu servisin entegrasyon testlerini nasıl kurguladınız?']
  },
  {
    key: 'dotnet', label: '.NET ve C#', domain: 'coding',
    keywords: ['.net', 'c#', 'asp.net', 'dotnet', 'entity framework'],
    questions: [
      'ASP.NET Core ile geliştirdiğiniz bir API’de bağımlılık enjeksiyonunu ve katmanları nasıl kurguladınız?',
      'Entity Framework kullanırken karşılaştığınız bir performans sorununu anlatır mısınız?'
    ],
    followups: ['async/await kullanımında yaşadığınız bir kilitlenme veya beklenmedik davranış oldu mu?', 'Bu kararı hangi ölçümle doğruladınız?']
  },
  {
    key: 'frontend', label: 'Frontend Geliştirme (React)', domain: 'coding',
    keywords: ['react', 'frontend', 'front-end', 'vue', 'angular', 'next.js', 'nextjs', 'css', 'html', 'arayüz geliştirme'],
    questions: [
      'Karmaşık bir ekranda durum (state) yönetimini nasıl tasarladınız? Hangi verinin nerede tutulacağına nasıl karar verdiniz?',
      'Yavaş açılan bir sayfanın performansını iyileştirdiğiniz bir örneği anlatır mısınız?'
    ],
    followups: ['İyileşmeyi hangi metrikle (ör. LCP, INP) ölçtünüz?', 'Erişilebilirliği (klavye, ekran okuyucu) nasıl test ettiniz?']
  },
  {
    key: 'mobile', label: 'Mobil Uygulama Geliştirme', domain: 'coding',
    keywords: ['mobil', 'mobile', 'ios', 'android', 'swift', 'flutter', 'react native', 'kotlin multiplatform'],
    questions: [
      'Yayındaki bir mobil uygulamada çökme oranını düşürdüğünüz bir örneği anlatır mısınız?',
      'Çevrimdışı çalışma veya zayıf bağlantı senaryolarını nasıl ele aldınız?'
    ],
    followups: ['Mağaza sürüm sürecinde geri alma (rollback) stratejiniz neydi?', 'Pil ve veri kullanımını nasıl ölçtünüz?']
  },
  {
    key: 'system-design', label: 'Sistem Tasarımı ve Ölçeklenebilirlik', domain: 'coding',
    keywords: ['sistem tasarımı', 'system design', 'ölçeklenebilir', 'scalab', 'mikroservis', 'microservice', 'dağıtık', 'distributed', 'mimari', 'architecture', 'kafka', 'rabbitmq', 'redis', 'cache', 'önbellek'],
    questions: [
      'Trafiği beklenmedik şekilde artan bir sistemi ölçeklendirdiğiniz bir örneği anlatır mısınız? Darboğaz neredeydi?',
      'Tutarlılık ile erişilebilirlik arasında bilinçli bir ödünleşim yaptığınız bir tasarım kararını açıklar mısınız?'
    ],
    followups: ['Bu tasarımda tek hata noktası var mıydı, nasıl giderdiniz?', 'Kapasite planlamasını hangi verilere dayandırdınız?']
  },
  {
    key: 'devops', label: 'DevOps, Bulut ve CI/CD', domain: 'case_study',
    keywords: ['devops', 'ci/cd', 'docker', 'kubernetes', 'k8s', 'aws', 'azure', 'gcp', 'bulut', 'cloud', 'terraform', 'github actions', 'jenkins', 'gözlemlenebilirlik', 'monitoring'],
    questions: [
      'Kurduğunuz veya iyileştirdiğiniz bir dağıtım hattını (CI/CD) anlatır mısınız? Dağıtım süresi ve hata oranı nasıl değişti?',
      'Üretimde yaşanan bir kesintiyi nasıl tespit edip çözdünüz? Olay sonrası analizde ne öğrendiniz?'
    ],
    followups: ['Geri alma (rollback) süreniz neydi ve nasıl kısalttınız?', 'Hangi alarmları kaldırdınız veya eklediniz, neden?']
  },
  {
    key: 'security', label: 'Uygulama Güvenliği', domain: 'case_study',
    keywords: ['güvenlik', 'security', 'owasp', 'kimlik doğrulama', 'authentication', 'yetkilendirme', 'authorization', 'şifreleme', 'encryption', 'kvkk', 'gdpr'],
    questions: [
      'Bir güvenlik açığını tespit edip kapattığınız bir örneği anlatır mısınız? Etkisini nasıl sınırladınız?',
      'Kişisel verileri işleyen bir özellikte KVKK/GDPR gereksinimlerini tasarıma nasıl yansıttınız?'
    ],
    followups: ['Aynı açığın tekrarlanmaması için süreçte ne değiştirdiniz?', 'Gizli anahtarları nasıl yönettiniz?']
  },
  {
    key: 'testing', label: 'Test ve Kod Kalitesi', domain: 'coding',
    keywords: ['test', 'unit test', 'birim test', 'entegrasyon testi', 'tdd', 'jest', 'vitest', 'pytest', 'junit', 'kod kalitesi', 'code review', 'kod inceleme', 'qa'],
    questions: [
      'Kod kalitesini korumak için hangi test katmanlarını kullanıyorsunuz? Kararsız (flaky) testlerle nasıl başa çıktınız?',
      'Bir kod incelemesinde yakaladığınız ya da kaçırdığınız önemli bir hatayı anlatır mısınız?'
    ],
    followups: ['Test kapsamını hangi metrikle izlediniz ve bu metriğin sınırı neydi?', 'Hangi testi yazmamayı bilinçli olarak seçtiniz?']
  },
  {
    key: 'problem-solving', label: 'Problem Çözme ve Analitik Düşünme', domain: 'case_study',
    keywords: ['problem çözme', 'problem solving', 'analitik düşünme', 'kök neden', 'root cause', 'vaka', 'algoritma', 'algorithm'],
    questions: [
      'Kök nedeni ilk bakışta belli olmayan bir sorunu adım adım nasıl çözdüğünüzü anlatır mısınız?',
      'Belirsiz bir problemi, ölçülebilir alt problemlere nasıl böldünüz?'
    ],
    followups: ['Yanlış çıkan ilk hipoteziniz neydi?', 'Çözümün işe yaradığını nasıl kanıtladınız?']
  },
  {
    key: 'product', label: 'Ürün Stratejisi ve Yol Haritası', domain: 'case_study',
    keywords: ['ürün yönetimi', 'product management', 'yol haritası', 'roadmap', 'ürün stratejisi', 'product strategy', 'önceliklendirme', 'prioritization', 'backlog', 'mvp'],
    questions: [
      'Kısıtlı kaynakla birden çok talep arasında önceliklendirme yaptığınız bir örneği anlatır mısınız? Hangi çerçeveyi kullandınız?',
      'Yol haritasından bilinçli olarak çıkardığınız bir özelliği ve gerekçesini açıklar mısınız?'
    ],
    followups: ['Bu kararın başarısını hangi metrikle ölçtünüz?', 'Karara itiraz eden paydaşla nasıl uzlaştınız?']
  },
  {
    key: 'data-driven', label: 'Veriyle Karar Verme', domain: 'case_study',
    keywords: ['veriyle karar', 'data-driven', 'veri odaklı', 'a/b test', 'ab test', 'deney', 'experiment', 'metrik', 'metric', 'analytics'],
    questions: [
      'Sonucu sezgilerinizle çelişen bir A/B testi veya analiz yaşadınız mı? Nasıl karar verdiniz?',
      'Bir ürün kararını desteklemek için hangi veriyi topladınız ve nasıl yorumladınız?'
    ],
    followups: ['İstatistiksel anlamlılığı ve örneklem büyüklüğünü nasıl değerlendirdiniz?', 'Yanıltıcı olabilecek bir metriği nasıl fark ettiniz?']
  },
  {
    key: 'communication', label: 'İletişim ve Paydaş Yönetimi', domain: 'case_study',
    keywords: ['iletişim', 'communication', 'paydaş', 'stakeholder', 'sunum', 'presentation', 'müşteri ilişkileri', 'ekip içi iletişim'],
    questions: [
      'Teknik olmayan bir paydaşa karmaşık bir konuyu anlattığınız bir örneği paylaşır mısınız?',
      'Ekipler arasında yaşanan bir anlaşmazlığı nasıl çözdünüz?'
    ],
    followups: ['Mesajın doğru anlaşıldığını nasıl teyit ettiniz?', 'Bu deneyimden sonra iletişim biçiminizde neyi değiştirdiniz?']
  },
  {
    key: 'agile', label: 'Proje Yönetimi ve Çevik Yöntemler', domain: 'case_study',
    keywords: ['proje yönetimi', 'project management', 'agile', 'çevik', 'scrum', 'kanban', 'jira', 'sprint'],
    questions: [
      'Takvimin gerisinde kalan bir projeyi nasıl toparladınız?',
      'Sprint süreçlerinde işe yaramayan bir pratiği nasıl değiştirdiniz?'
    ],
    followups: ['Riskleri ne zaman ve kime nasıl bildirdiniz?', 'Kapsamı daraltma kararını hangi kriterle verdiniz?']
  },
  {
    key: 'leadership', label: 'Liderlik ve Ekip Gelişimi', domain: 'case_study',
    keywords: ['liderlik', 'leadership', 'mentorluk', 'mentoring', 'ekip yönetimi', 'team lead', 'takım lideri', 'koçluk'],
    questions: [
      'Bir ekip arkadaşınızın gelişimine doğrudan katkı sağladığınız bir örneği anlatır mısınız?',
      'Ekibinizin aldığı ve sizin katılmadığınız bir kararı nasıl yönettiniz?'
    ],
    followups: ['Gelişimi hangi somut gözlemle doğruladınız?', 'Zor bir geri bildirimi nasıl verdiniz?']
  },
  {
    key: 'sales', label: 'Satış ve Müşteri Yönetimi', domain: 'case_study',
    keywords: ['satış', 'sales', 'müşteri yönetimi', 'crm', 'b2b', 'teklif', 'müzakere', 'negotiation', 'hesap yönetimi'],
    questions: [
      'Kaybetmek üzere olduğunuz bir müşteriyi nasıl geri kazandınız?',
      'Zorlu bir müzakerede hangi stratejiyi izlediniz ve sonuç ne oldu?'
    ],
    followups: ['Müşterinin asıl ihtiyacını nasıl ortaya çıkardınız?', 'Hedefinize göre sonucu nasıl değerlendiriyorsunuz?']
  }
];

const GENERIC_QUESTIONS = [
  (label: string) => `${label} alanında en çok sorumluluk aldığınız işi anlatır mısınız? Sizin katkınız neydi ve sonucu nasıl ölçtünüz?`,
  (label: string) => `${label} konusunda yaptığınız bir hatayı ve bundan sonra çalışma biçiminizde neyi değiştirdiğinizi paylaşır mısınız?`,
  (label: string) => `${label} becerinizi zorlayan en karmaşık durumu ve izlediğiniz yaklaşımı örnekle açıklar mısınız?`
];
const GENERIC_FOLLOWUPS = [
  (label: string) => `${label} kapsamında aldığınız kararın alternatiflerini nasıl değerlendirdiniz?`,
  (label: string) => `Bu deneyimde ${label} açısından başarıyı neye göre tanımladınız?`,
  (label: string) => `Aynı ${label} problemiyle bugün karşılaşsanız neyi farklı yapardınız?`
];

const norm = (s: string) => s.toLocaleLowerCase('tr-TR');

function hits(text: string, entry: CompetencyEntry): number {
  const t = ` ${norm(text)} `;
  let n = 0;
  for (const k of entry.keywords) {
    // Kısa anahtarlar (ör. "ml", "qa") yalnız kelime olarak sayılır.
    if (k.length <= 3) { if (new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}([^\\p{L}]|$)`, 'u').test(t)) n++; }
    else if (t.includes(k)) n++;
  }
  return n;
}

/** Bir yetkinlik etiketine en uygun katalog girdisi (yoksa null). */
export function matchCompetency(label: string): CompetencyEntry | null {
  let best: CompetencyEntry | null = null, bestHits = 0;
  for (const e of CATALOG) {
    const h = hits(label, e) + (norm(label) === norm(e.label) ? 5 : 0);
    if (h > bestHits) { best = e; bestHits = h; }
  }
  return best;
}

export type PlanQuestion = { requirement_label: string; question_text: string; followup_template: string; source: 'catalog' | 'generic' };

/** Her yetkinliğe kendi sorusu; aynı katalog girdisi tekrar ederse farklı soru seçilir. */
export function planQuestionsFor(requirements: { label: string }[]): PlanQuestion[] {
  const used = new Map<string, number>();
  return requirements.map((r, i) => {
    const e = matchCompetency(r.label);
    if (e) {
      const n = used.get(e.key) || 0; used.set(e.key, n + 1);
      return { requirement_label: r.label, question_text: e.questions[n % e.questions.length], followup_template: e.followups[n % e.followups.length], source: 'catalog' };
    }
    return { requirement_label: r.label, question_text: GENERIC_QUESTIONS[i % GENERIC_QUESTIONS.length](r.label), followup_template: GENERIC_FOLLOWUPS[i % GENERIC_FOLLOWUPS.length](r.label), source: 'generic' };
  });
}

export type TaskTemplate = { title: string; task_type: 'sql' | 'coding' | 'case_study'; instructions: string; initial_code: string; sample_data: unknown[]; reference_sql?: string };

/** Pozisyonun ağırlıklı yetkinlik dağılımına göre görev türü ve başlangıç şablonu (çözüm içermez). */
export function taskTemplateFor(title: string, requirements: { label: string; weight: number }[]): TaskTemplate {
  const score: Record<string, number> = { sql: 0, coding: 0, case_study: 0 };
  for (const r of requirements) { const e = matchCompetency(r.label); if (e) score[e.domain] += r.weight || 1; }
  const titleEntry = matchCompetency(title); if (titleEntry) score[titleEntry.domain] += 10;
  const type = (Object.entries(score).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(score).sort((a, b) => b[1] - a[1])[0][0] : 'case_study') as TaskTemplate['task_type'];
  if (type === 'sql') return {
    title: `${title} — SQL Analiz Görevi`, task_type: 'sql',
    instructions: 'customers ve orders tablolarını kullanarak son 6 ayda en az 3 sipariş veren müşterilerin toplam ve ortalama sipariş tutarını, ortalamaya göre azalan sırada listeleyen sorguyu yazın. Ardından sorgunun büyük veride hızlı çalışması için hangi indeksleri önereceğinizi açıklayın.',
    initial_code: '-- customers(id, name, city)\n-- orders(id, customer_id, amount, created_at)\nSELECT\n  -- sorgunuzu yazın\n;',
    reference_sql: DEFAULT_SQL_REFERENCE,
    sample_data: [
      { id: 1, name: 'Müşteri A', city: 'İstanbul' },
      { id: 2, name: 'Müşteri B', city: 'Ankara' },
      { id: 3, name: 'Müşteri C', city: 'İzmir' }
    ]
  };
  if (type === 'coding') return {
    title: `${title} — Kodlama Görevi`, task_type: 'coding',
    instructions: 'Görev listesini alan bir fonksiyon yazın: yalnız aktif görevleri döndürsün, önceliğe göre azalan sıralasın, eşit öncelikte kimliğe göre artan sıralayarak deterministik sonuç versin. Zaman karmaşıklığını ve ele aldığınız kenar durumları açıklayın.',
    initial_code: '// tasks: { id: number, priority: number, active: boolean }[]\nfunction prioritizeTasks(tasks) {\n  // çözümünüzü yazın\n}\n',
    sample_data: [
      { id: 1, priority: 2, active: true },
      { id: 2, priority: 5, active: false },
      { id: 3, priority: 2, active: true }
    ]
  };
  return {
    title: `${title} — Vaka Analizi`, task_type: 'case_study',
    instructions: 'Senaryo: Ürününüzün haftalık aktif kullanıcı sayısı son bir ayda %15 düştü. Olası nedenleri nasıl araştıracağınızı, hangi veriye bakacağınızı, ilk iki hafta içinde atacağınız adımları ve başarıyı nasıl ölçeceğinizi yapılandırılmış biçimde yazın.',
    initial_code: '1. Hipotezler:\n2. İncelenecek veriler:\n3. İlk iki hafta planı:\n4. Başarı ölçütleri:\n',
    sample_data: []
  };
}

export type RequirementSuggestion = { label: string; weight: number; required: boolean; evidence: string };

const PREFERRED_MARKERS = /(tercih|tercihen|artı|avantaj|bonus|nice to have|plus|olması iyi|bilgisi olan)/i;

/** İş ilanı metninden yetkinlik ve ağırlık önerisi (insan onayına sunulur). */
export function suggestRequirements(title: string, description: string, max = 5): RequirementSuggestion[] {
  const text = `${title}\n${description}`;
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const scored = CATALOG.map(e => {
    const h = hits(text, e) + hits(title, e) * 2; // başlıkta geçen yetkinlik daha önemlidir
    const evidence = sentences.find(s => hits(s, e) > 0) || '';
    return { e, h, evidence };
  }).filter(x => x.h > 0).sort((a, b) => b.h - a.h).slice(0, max);
  if (!scored.length) return [];
  const total = scored.reduce((t, x) => t + x.h, 0);
  // 5'in katlarına yuvarla, en az %10; toplamı tam 100'e tamamla.
  const weights = scored.map(x => Math.max(10, Math.round((x.h / total) * 100 / 5) * 5));
  let diff = 100 - weights.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && i < 100; i++) {
    const idx = diff > 0 ? i % weights.length : weights.length - 1 - (i % weights.length);
    const step = diff > 0 ? 5 : -5;
    if (weights[idx] + step >= 10) { weights[idx] += step; diff -= step; }
  }
  if (diff !== 0) weights[0] += diff;
  return scored.map((x, i) => ({
    label: x.e.label,
    weight: weights[i],
    required: !(x.evidence && PREFERRED_MARKERS.test(x.evidence)) && i < 3,
    evidence: x.evidence.slice(0, 220)
  }));
}

export type PositionTemplate = { key: string; title: string; description: string; requirements: { label: string; weight: number; required: boolean }[] };

export const POSITION_TEMPLATES: PositionTemplate[] = [
  {
    key: 'backend', title: 'Backend Geliştirici (Node.js)',
    description: 'Ölçeklenebilir REST API’ler ve arka plan servisleri geliştirecek; PostgreSQL veri modellemesi, test otomasyonu ve kod incelemesi süreçlerinde aktif rol alacak backend geliştirici.',
    requirements: [
      { label: 'Node.js ve TypeScript', weight: 35, required: true },
      { label: 'SQL ve Veritabanı Optimizasyonu', weight: 25, required: true },
      { label: 'Sistem Tasarımı ve Ölçeklenebilirlik', weight: 25, required: true },
      { label: 'Test ve Kod Kalitesi', weight: 15, required: false }
    ]
  },
  {
    key: 'frontend', title: 'Frontend Geliştirici (React)',
    description: 'React ve TypeScript ile erişilebilir, hızlı ve test edilebilir kullanıcı arayüzleri geliştirecek; tasarım ekibiyle yakın çalışacak frontend geliştirici.',
    requirements: [
      { label: 'Frontend Geliştirme (React)', weight: 40, required: true },
      { label: 'Node.js ve TypeScript', weight: 20, required: true },
      { label: 'Test ve Kod Kalitesi', weight: 20, required: true },
      { label: 'İletişim ve Paydaş Yönetimi', weight: 20, required: false }
    ]
  },
  {
    key: 'data-analyst', title: 'Veri Analisti',
    description: 'İş birimlerinin karar süreçlerini veriyle destekleyecek; SQL ve Python ile analiz yapacak, gösterge panoları hazırlayacak veri analisti.',
    requirements: [
      { label: 'SQL ve Veritabanı Optimizasyonu', weight: 35, required: true },
      { label: 'Python ile Veri Analizi', weight: 30, required: true },
      { label: 'Raporlama ve Veri Görselleştirme', weight: 20, required: true },
      { label: 'İletişim ve Paydaş Yönetimi', weight: 15, required: false }
    ]
  },
  {
    key: 'data-scientist', title: 'Veri Bilimci',
    description: 'Tahminleme ve sınıflandırma modelleri geliştirip üretime alacak, deney tasarımı ve model izleme süreçlerini yürütecek veri bilimci.',
    requirements: [
      { label: 'Makine Öğrenmesi ve Modelleme', weight: 40, required: true },
      { label: 'Python ile Veri Analizi', weight: 30, required: true },
      { label: 'Veriyle Karar Verme', weight: 15, required: true },
      { label: 'SQL ve Veritabanı Optimizasyonu', weight: 15, required: false }
    ]
  },
  {
    key: 'devops', title: 'DevOps Mühendisi',
    description: 'Bulut altyapısını kod olarak yönetecek, CI/CD hatlarını ve gözlemlenebilirlik altyapısını kuracak, üretim güvenilirliğinden sorumlu DevOps mühendisi.',
    requirements: [
      { label: 'DevOps, Bulut ve CI/CD', weight: 45, required: true },
      { label: 'Sistem Tasarımı ve Ölçeklenebilirlik', weight: 25, required: true },
      { label: 'Uygulama Güvenliği', weight: 20, required: true },
      { label: 'Problem Çözme ve Analitik Düşünme', weight: 10, required: false }
    ]
  },
  {
    key: 'product', title: 'Ürün Yöneticisi',
    description: 'Ürün yol haritasını müşteri ve kullanım verisiyle yönetecek; mühendislik ve tasarım ekipleriyle birlikte önceliklendirme yapacak ürün yöneticisi.',
    requirements: [
      { label: 'Ürün Stratejisi ve Yol Haritası', weight: 40, required: true },
      { label: 'Veriyle Karar Verme', weight: 30, required: true },
      { label: 'İletişim ve Paydaş Yönetimi', weight: 30, required: true }
    ]
  },
  {
    key: 'mobile', title: 'Mobil Uygulama Geliştirici',
    description: 'iOS ve Android için performanslı, çevrimdışı senaryolara dayanıklı mobil uygulamalar geliştirecek mobil geliştirici.',
    requirements: [
      { label: 'Mobil Uygulama Geliştirme', weight: 50, required: true },
      { label: 'Test ve Kod Kalitesi', weight: 25, required: true },
      { label: 'Problem Çözme ve Analitik Düşünme', weight: 25, required: false }
    ]
  }
];

/** Adaya geri bildirimde gösterilecek, yetkinliğe özgü gelişim önerileri (#72). */
const GROWTH_TIPS: Record<string, string[]> = {
  'sql': ['EXPLAIN ANALYZE çıktısını okuyarak bir sorguyu adım adım hızlandırma alıştırması yapın.', 'Pencere fonksiyonları (ROW_NUMBER, SUM OVER) ve bileşik indeks sütun sırası üzerine pratik yapın.'],
  'python-data': ['Pandas’ta vektörel işlemler ve veri tipi optimizasyonu ile bellek kullanımını ölçün.', 'Analizlerinizi tekrar üretilebilir not defterleri ve testli fonksiyonlar hâlinde düzenleyin.'],
  'bi': ['Bir panoyu tek bir iş sorusuna göre sadeleştirin; her grafiğin hangi kararı desteklediğini yazın.', 'KPI tanımlarını (pay/payda, zaman aralığı) belgeleyerek tutarlılık sağlayın.'],
  'ml': ['Model seçimini bir taban çizgisiyle (baseline) kıyaslayarak gerekçelendirin.', 'Veri sızıntısı ve sınıf dengesizliği için doğrulama stratejinizi açıkça anlatın.'],
  'node': ['Hata yönetimi, zaman aşımı ve yeniden deneme desenlerini küçük bir serviste uygulayın.', 'TypeScript’te tip daraltma ve şema doğrulamasını (ör. Zod) API sınırlarında kullanın.'],
  'java': ['Spring Boot’ta katmanlı mimari ve işlem (transaction) sınırları üzerine örnek proje yapın.', 'JVM bellek ve GC davranışını basit bir profil çıkarma ile gözlemleyin.'],
  'dotnet': ['ASP.NET Core’da bağımlılık enjeksiyonu ve ara katman (middleware) sırasını pekiştirin.', 'EF Core sorgularının ürettiği SQL’i inceleyerek N+1 problemini giderin.'],
  'frontend': ['Bir bileşeni erişilebilirlik (klavye, ekran okuyucu) açısından denetleyin.', 'Render performansını React Profiler ile ölçüp gereksiz yeniden çizimleri azaltın.'],
  'mobile': ['Çevrimdışı senaryo ve ağ hatalarında kullanıcı deneyimini tasarlayın.', 'Uygulama açılış süresi ve bellek kullanımını ölçüp iyileştirin.'],
  'system-design': ['Bir sistemi tasarlarken önce gereksinimleri ve yük tahminini sayılarla yazın.', 'Önbellek, kuyruk ve veritabanı ölçekleme seçeneklerinin ödünleşimlerini karşılaştırın.'],
  'devops': ['Bir projeye otomatik test ve dağıtım içeren CI/CD hattı kurun.', 'Gözlemlenebilirlik için log, metrik ve iz (trace) ayrımını bir örnekte uygulayın.'],
  'security': ['OWASP Top 10 maddelerini kendi kodunuzda tek tek kontrol edin.', 'Kimlik doğrulama ve yetkilendirme akışlarını tehdit modeliyle gözden geçirin.'],
  'testing': ['Kenar durumları önceden listeleyip testleri bunlardan türetin.', 'Birim, entegrasyon ve uçtan uca testlerin dengesini bir projede planlayın.'],
  'problem-solving': ['Cevaplarınızı “durum – yaptığım – sonuç – öğrendiğim” yapısında kurgulayın.', 'Hipotez kurup veriyle doğrulama adımlarını açıkça sıralayın.'],
  'product': ['Bir özelliği problem tanımı, başarı metriği ve önceliklendirme gerekçesiyle anlatın.', 'Kullanıcı araştırması bulgularını yol haritası kararlarına bağlayın.'],
  'data-driven': ['Bir kararı hangi metriğe ve hangi eşik değerine göre aldığınızı somutlaştırın.', 'A/B testinde örneklem büyüklüğü ve anlamlılık kavramlarını pekiştirin.'],
  'communication': ['Teknik bir konuyu teknik olmayan bir paydaşa iki dakikada anlatma alıştırması yapın.', 'Anlaşmazlık örneklerinde kendi rolünüzü ve sonucu net ifade edin.'],
  'agile': ['Sprint hedefi, kapsam değişikliği ve risk yönetimi örneklerinizi somut sayılarla anlatın.', 'Retrospektif çıktılarının hangi süreç değişikliğine dönüştüğünü gösterin.'],
  'leadership': ['Ekip üyesinin gelişimini nasıl desteklediğinize dair ölçülebilir bir örnek hazırlayın.', 'Zor bir kararı hangi bilgilerle ve kimlerle birlikte aldığınızı anlatın.'],
  'sales': ['Müşteri ihtiyacını keşif soruları ve sonuç metrikleriyle anlatma pratiği yapın.', 'Kaybedilen bir fırsattan çıkardığınız dersi somutlaştırın.']
};

export function growthTipsFor(label: string): string[] {
  const entry = matchCompetency(label);
  return entry ? GROWTH_TIPS[entry.key] || [] : ['Bu yetkinlikteki deneyiminizi somut bir örnek, kendi rolünüz ve ölçülebilir sonuçla anlatmaya çalışın.'];
}
