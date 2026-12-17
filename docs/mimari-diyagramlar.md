# Assessora — Mimari Diyagramlar

Bu belge sistemin bağlamını, kapsayıcılarını, veri modelini, durum makinelerini ve kritik akışlarını gösterir. Diyagramlar Mermaid ile yazılmıştır; GitHub'da doğrudan çizilir. Kod karşılıkları her bölümde belirtilmiştir.

İçindekiler:

1. [Sistem bağlamı (C4 – Düzey 1)](#1-sistem-bağlamı-c4--düzey-1)
2. [Kapsayıcılar (C4 – Düzey 2)](#2-kapsayıcılar-c4--düzey-2)
3. [Sunucu bileşenleri (C4 – Düzey 3)](#3-sunucu-bileşenleri-c4--düzey-3)
4. [Varlık–ilişki modeli (ERD)](#4-varlıkilişki-modeli-erd)
5. [Başvuru durum makinesi](#5-başvuru-durum-makinesi)
6. [Mülakat oturumu durum makinesi](#6-mülakat-oturumu-durum-makinesi)
7. [Uçtan uca işe alım süreci (BPMN benzeri)](#7-uçtan-uca-işe-alım-süreci-bpmn-benzeri)
8. [Görev teslimi ve puanlama akışı](#8-görev-teslimi-ve-puanlama-akışı)
9. [İtiraz ve insan revizyonu akışı](#9-itiraz-ve-insan-revizyonu-akışı)
10. [Kör değerlendirme ve güven katmanı](#10-kör-değerlendirme-ve-güven-katmanı)

---

## 1. Sistem bağlamı (C4 – Düzey 1)

```mermaid
flowchart LR
  recruiter["👤 İşe alım ekibi<br/>(yönetici · işe alım · değerlendirici)"]
  candidate["👤 Aday"]
  subgraph assessora["Assessora — AI destekli mülakat platformu"]
    core["Pozisyon ve rubrik · CV ön eleme · davet · mülakat · kanıtlı puanlama · itiraz · KVKK"]
  end
  smtp["✉️ E-posta sağlayıcısı<br/>(SMTP)"]
  live["🎙️ Canlı mülakat modülü<br/>(ayrı ekip — ses/görüntü, transkript)"]
  llm["🤖 LLM sağlayıcısı<br/>(isteğe bağlı, takip sorusu)"]

  recruiter -- "pozisyon, plan, değerlendirme, karar" --> assessora
  candidate -- "kodla giriş, mülakat, itiraz, veri talebi" --> assessora
  assessora -- "davet ve giriş kodu" --> smtp
  smtp -- "e-posta" --> candidate
  assessora <-- "oturum, turlar, kayıt URL'si" --> live
  assessora -. "yalnız anahtar tanımlıysa" .-> llm
```

## 2. Kapsayıcılar (C4 – Düzey 2)

```mermaid
flowchart TB
  browser["Tarayıcı<br/>React 19 · React Router 7 · Vite 7<br/>client/"]
  subgraph server["Node.js süreci — Express 5 + TypeScript (server/)"]
    api["REST API<br/>çerez oturumu · CSRF · RBAC · şirket izolasyonu"]
    mask["Kör değerlendirme ara katmanı<br/>(yanıt maskeleme)"]
    worker["SQL yürütme iş parçacıkları<br/>worker_threads + PGlite (WASM)<br/>5 sn süre · bellek sınırı"]
    mail["E-posta iş kuyruğu<br/>(email_jobs, yeniden deneme)"]
  end
  db[("PostgreSQL 18<br/>pg-migrations/ 001–012")]
  smtp["SMTP"]

  browser -- "HTTPS JSON + x-csrf-token" --> api
  api --> mask
  api -- "parametreli SQL, işlemler" --> db
  api -- "aday SQL'i (izole, bellek içi)" --> worker
  mail --> smtp
  api --> mail
```

Notlar:

- Aday SQL'i uygulama veritabanında **asla** çalışmaz; her çalıştırma sıfırdan kurulan, bellek içi bir PGlite örneğinde ve ayrı iş parçacığında yapılır (`server/sql-runner.ts`, `server/sql-worker.mjs`).
- Her şirket verisi `organization_id` ile kapsamlanır; çapraz şirket bağları birleşik yabancı anahtarlarla veritabanında da reddedilir.

## 3. Sunucu bileşenleri (C4 – Düzey 3)

```mermaid
flowchart LR
  subgraph routes["Rota modülleri"]
    idx["index.ts<br/>oturum, giriş, pozisyon, analitik"]
    s2["stage2.ts<br/>başvuru, CV yükleme, davet"]
    s3["stage3.ts<br/>plan, mülakat, görev, rapor, itiraz, ekip"]
    trust["trust.ts<br/>geri bildirim, KVKK, adillik"]
    bulk["bulk-cv.ts<br/>toplu CV ve sıralama"]
  end
  subgraph domain["Saf alan modülleri (birim testli)"]
    scoring["scoring.ts<br/>rubrik puanı, genel uyum, revizyon çakışması"]
    catalog["competency-catalog.ts<br/>yetkinlik kataloğu, soru planı, görev şablonu"]
    cv["cv-analysis.ts<br/>PDF doğrulama, CV eşleştirme"]
    sqltask["sql-task.ts<br/>örnek veri, sonuç karşılaştırma"]
    fb["feedback.ts<br/>adaya geri bildirim"]
    fair["fairness.ts<br/>4/5 kuralı"]
    blind["blind-review.ts<br/>takma ad, maskeleme"]
  end
  s3 --> scoring & catalog & cv & sqltask
  idx --> catalog & blind
  trust --> fb & fair
  bulk --> cv
  fb --> catalog
```

## 4. Varlık–ilişki modeli (ERD)

```mermaid
erDiagram
  organizations ||--o{ memberships : "üyeler"
  users ||--o{ memberships : "rol"
  organizations ||--|| organization_settings : "politika"
  organizations ||--o{ positions : ""
  positions ||--o{ position_versions : "sürüm"
  position_versions ||--o{ position_requirements : "ağırlıklı yetkinlik"
  position_versions ||--o{ interview_plans : "soru + görev planı"
  candidates ||--o{ applications : ""
  positions ||--o{ applications : ""
  applications ||--o| cv_documents : "PDF"
  cv_documents ||--o| cv_analyses : "ön eleme"
  applications ||--o{ invitations : ""
  invitations ||--o| email_jobs : "teslim"
  applications ||--o| interview_sessions : ""
  interview_sessions ||--o{ interview_turns : "transkript"
  interview_sessions ||--o{ coverage_records : "kapsam"
  interview_sessions ||--o| task_submissions : "görev"
  applications ||--o{ assessments : "yetkinlik + genel puan"
  assessments ||--o{ evidence_items : "kanıt"
  evidence_items }o--o| interview_turns : "alıntı turu"
  applications ||--o{ appeals : "itiraz"
  candidates ||--o| candidate_demographics : "gönüllü beyan"
  candidates ||--o{ data_requests : "KVKK talebi"
  organizations ||--o{ audit_logs : "denetim"

  applications {
    uuid id PK
    uuid organization_id FK
    uuid position_id FK
    int position_version
    uuid candidate_id FK
    text status
    timestamptz feedback_published_at
  }
  assessments {
    uuid id PK
    uuid requirement_id FK
    bool is_overall
    numeric score "null = eksik kanıt"
    numeric weight
    text status "completed | incomplete_evidence | revised_by_human"
    text rationale
  }
  evidence_items {
    uuid id PK
    uuid assessment_id FK
    uuid turn_id FK
    text quote
  }
  interview_turns {
    uuid id PK
    int turn_number
    text speaker "ai | candidate"
    uuid requirement_id FK
    text transcript_text
  }
  task_submissions {
    uuid id PK
    text task_type "sql | coding | case_study"
    text code_content
    text execution_output "PGlite çıktısı + karşılaştırma"
  }
  organization_settings {
    uuid organization_id PK
    int recording_retention_days
    text candidate_feedback_mode "off | bands | scores"
    text blind_review "off | reviewers | all"
  }
  data_requests {
    uuid id PK
    text request_type "erasure | access"
    text status "open | completed | rejected"
  }
```

## 5. Başvuru durum makinesi

```mermaid
stateDiagram-v2
  [*] --> created : başvuru / toplu CV
  created --> invited : davet hazırlandı
  invited --> in_progress : aday mülakatı başlattı
  in_progress --> review : görev teslim edildi + otomatik puanlama
  review --> human_review : değerlendirici incelemeye aldı
  review --> completed : karar verildi
  human_review --> completed
  completed --> disputed : aday itiraz etti (C11)
  disputed --> completed : itiraz sonuçlandı (puan korundu / revize)
  completed --> [*]
```

## 6. Mülakat oturumu durum makinesi

```mermaid
stateDiagram-v2
  [*] --> preparing
  preparing --> device_checked : cihaz kontrolü
  device_checked --> in_progress : ilk soru
  in_progress --> interrupted : bağlantı kesildi
  interrupted --> in_progress : kaldığı sorudan devam (C12)
  in_progress --> submitted : uygulamalı görev teslimi
  submitted --> completed : değerlendirme kesinleşti
```

`current_step`: `briefing → device_check → interview → task → completed`. Canlı mülakat odası ayrı ekip tarafından geliştirilir; bu depo oturum, tur ve teslim uç noktalarını sağlar.

## 7. Uçtan uca işe alım süreci (BPMN benzeri)

```mermaid
flowchart LR
  subgraph S["Şirket"]
    A1["Pozisyon oluştur<br/>şablon / iş tanımından öneri"] --> A2["Planı onayla<br/>soru + görev + beklenen çözüm"]
    A2 --> A3["CV yükle<br/>tekil veya toplu"]
    A3 --> A4{"CV ön eleme"}
    A4 -- "uygun / inceleme" --> A5["Davet gönder"]
    A4 -- "uygun değil" --> A9["İnsan kararı"]
    A7["Rapor ve kanıt incele"] --> A8{"Karar"}
    A8 --> A10["Geri bildirimi yayımla"]
    A11["İtirazı incele<br/>gerekçeli revizyon"]
  end
  subgraph C["Aday"]
    B1["KVKK onayı"] --> B2["Kodla giriş"] --> B3["Mülakat + uygulamalı görev"]
    B4["Geri bildirimi gör"] --> B5{"Katılıyor mu?"}
    B5 -- "hayır" --> B6["Gerekçeli itiraz"]
  end
  subgraph SYS["Sistem"]
    P1["Kural tabanlı puanlama<br/>+ PGlite görev çalıştırma"]
  end
  A5 --> B1
  B3 --> P1 --> A7
  A10 --> B4
  B6 --> A11 --> B4
```

## 8. Görev teslimi ve puanlama akışı

```mermaid
sequenceDiagram
  autonumber
  participant Aday
  participant API as Express API
  participant W as SQL iş parçacığı (PGlite)
  participant DB as PostgreSQL
  Aday->>API: POST /task/submit (sessionId, kod, açıklama)
  API->>DB: plan.task_template.reference_sql
  API->>W: aday SQL'i + beklenen çözüm (5 sn sınır)
  W-->>API: sonuç tabloları
  API->>API: compareSqlResults (satır, kayıt, değer, sıralama)
  API->>DB: BEGIN · oturum FOR UPDATE
  alt Oturum zaten puanlandı (#9)
    API-->>Aday: mevcut sonuç (çift kayıt yok)
  else İlk teslim
    API->>DB: task_submissions (gerçek çıktı)
    loop Her yetkinlik
      API->>API: scoreRequirementAnswers (ilgililik, somutluk, sahiplik, gerekçe, sonuç)
      API->>DB: assessments + evidence_items (tura bağlı alıntı)
    end
    API->>API: computeOverall (zorunlu kanıt yoksa null)
    API->>DB: genel puan · COMMIT
    API-->>Aday: teslim alındı
  end
```

## 9. İtiraz ve insan revizyonu akışı

```mermaid
sequenceDiagram
  autonumber
  participant Aday
  participant API
  participant D as Değerlendirici
  participant DB
  Aday->>API: POST /appeal (gerekçe, zaman)
  API->>DB: appeals · başvuru = disputed
  D->>API: GET /appeals (ilgili yetkinliğin turları)
  D->>API: POST /revise (yeni puan, gerekçe, beklenen sürüm)
  API->>DB: revisionConflict? (eşzamanlı düzenleme → 409)
  API->>DB: puan güncelle · computeOverall · audit_logs (eski/yeni)
  D->>API: POST /decide (karar notu)
  API-->>Aday: karar ve gerekçe görünür
```

## 10. Kör değerlendirme ve güven katmanı

```mermaid
flowchart LR
  req["Şirket isteği<br/>/api/company/*"] --> pol{"blind_review politikası<br/>bu rol için açık mı?"}
  pol -- "hayır" --> route["Rota yanıtı"]
  pol -- "evet" --> cvq{"CV belgesi mi?"}
  cvq -- "evet" --> forbid["403 — belge açılamaz"]
  cvq -- "hayır" --> wrap["res.json sarmalanır"] --> route2["Rota yanıtı"] --> m["maskCandidateData<br/>ad → 'Aday 7F3A' · e-posta/telefon gizli<br/>metin içindeki ad geçişleri değişir"] --> out["İstemci gerçek kimliği hiç almaz"]
```

- **Adaya geri bildirim (#72):** insan onayıyla yayımlanır; seviye (Güçlü / Yeterli / Gelişime açık) veya puan, güçlü yönler, gelişim alanları ve yetkinliğe özgü öneriler.
- **KVKK (#43):** sürümlü açık rıza, aydınlatma metni (`/kvkk`), JSON veri dışa aktarma, silme talebi → şirket onayıyla anonimleştirme, tümü denetim kaydında.
- **Adil değerlendirme (#42):** gönüllü beyan ayrı tabloda; yalnız ≥3 kişilik gruplarda 4/5 kuralıyla etki oranı.
