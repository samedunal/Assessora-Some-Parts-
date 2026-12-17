-- Ekip üyesi davetleri: sabit varsayılan şifre yerine tek kullanımlık "şifre belirle" bağlantısı (#17)
ALTER TABLE password_reset_tokens
  ADD COLUMN purpose text NOT NULL DEFAULT 'reset' CHECK (purpose IN ('reset', 'team_invite'));
