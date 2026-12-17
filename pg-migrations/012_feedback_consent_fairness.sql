-- 012_feedback_consent_fairness.sql
-- Adaya geri bildirim (#72), KVKK açık rıza ve veri talepleri (#43),
-- kör değerlendirme ve gönüllü eşitlik izleme verisi (#42).

-- 1. Adaya geri bildirim: şirketin insan onayıyla yayımlanır.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS feedback_published_at timestamptz;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS feedback_published_by uuid REFERENCES users(id);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS feedback_note text;

ALTER TABLE organization_settings ADD COLUMN IF NOT EXISTS candidate_feedback_mode text NOT NULL DEFAULT 'bands';
ALTER TABLE organization_settings ADD COLUMN IF NOT EXISTS blind_review text NOT NULL DEFAULT 'off';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organization_settings_feedback_mode_check') THEN
    ALTER TABLE organization_settings ADD CONSTRAINT organization_settings_feedback_mode_check CHECK (candidate_feedback_mode IN ('off', 'bands', 'scores'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organization_settings_blind_review_check') THEN
    ALTER TABLE organization_settings ADD CONSTRAINT organization_settings_blind_review_check CHECK (blind_review IN ('off', 'reviewers', 'all'));
  END IF;
END $$;

-- 2. KVKK aydınlatma ve açık rıza kaydı (sürümlü).
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS consent_version text;
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS consent_at timestamptz;

-- 3. İlgili kişi başvuruları (KVKK md. 11): erişim / silme talepleri, şirket bazında.
CREATE TABLE IF NOT EXISTS data_requests (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  candidate_id uuid NOT NULL REFERENCES candidates(id),
  request_type text NOT NULL CHECK (request_type IN ('erasure', 'access')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'rejected')),
  candidate_note text,
  resolution_note text,
  resolved_by_user_id uuid REFERENCES users(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_requests_org_idx ON data_requests (organization_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS data_requests_open_unique ON data_requests (organization_id, candidate_id, request_type) WHERE status = 'open';

-- 4. Gönüllü eşitlik izleme verisi: başvurudan ayrı tutulur, değerlendiricilere gösterilmez,
--    yalnız toplu (en az 3 kişilik grup) adil değerlendirme analizinde kullanılır.
CREATE TABLE IF NOT EXISTS candidate_demographics (
  candidate_id uuid PRIMARY KEY REFERENCES candidates(id) ON DELETE CASCADE,
  gender text NOT NULL DEFAULT 'unspecified' CHECK (gender IN ('female', 'male', 'other', 'unspecified')),
  age_band text NOT NULL DEFAULT 'unspecified' CHECK (age_band IN ('18-24', '25-34', '35-44', '45+', 'unspecified')),
  collected_at timestamptz NOT NULL DEFAULT now()
);
