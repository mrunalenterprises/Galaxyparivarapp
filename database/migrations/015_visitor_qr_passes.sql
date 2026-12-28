-- Single-use, expiring QR passes issued only after flat-owner approval.
BEGIN;
CREATE TABLE IF NOT EXISTS society_visitor_qr_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  visitor_id UUID NOT NULL UNIQUE REFERENCES society_visitors(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  redeemed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_visitor_qr_pass_expiry
 ON society_visitor_qr_passes(society_id,expires_at) WHERE redeemed_at IS NULL;
INSERT INTO permissions(code,description) VALUES
 ('security.visitors.qr.scan','Verify and redeem single-use visitor QR passes')
ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='security_guard' AND p.code='security.visitors.qr.scan'
ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO schema_migrations(version) VALUES ('015_visitor_qr_passes')
ON CONFLICT(version) DO NOTHING;
COMMIT;
