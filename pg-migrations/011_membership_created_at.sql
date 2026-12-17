-- Ekip listesi (B10) üyelik tarihini gösterir ve ona göre sıralar; sütun şemada eksikti (GET /api/company/team 500 dönüyordu).
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
