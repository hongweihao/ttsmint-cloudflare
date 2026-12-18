-- Additive only: existing requests, codes, and grants remain legacy NULL.
-- Consent is recorded only when the browser transaction is successfully consumed.
ALTER TABLE oauth_requests ADD COLUMN renewal_authorized INTEGER CHECK (renewal_authorized IN (0, 1));
ALTER TABLE oauth_requests ADD COLUMN consent_version TEXT;
ALTER TABLE oauth_requests ADD COLUMN consented_at INTEGER;
ALTER TABLE oauth_codes ADD COLUMN renewal_authorized INTEGER CHECK (renewal_authorized IN (0, 1));
ALTER TABLE oauth_codes ADD COLUMN consent_version TEXT;
ALTER TABLE oauth_codes ADD COLUMN consented_at INTEGER;
ALTER TABLE oauth_grants ADD COLUMN renewal_authorized INTEGER CHECK (renewal_authorized IN (0, 1));
ALTER TABLE oauth_grants ADD COLUMN consent_version TEXT;
ALTER TABLE oauth_grants ADD COLUMN consented_at INTEGER;
