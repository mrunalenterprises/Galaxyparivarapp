-- Secure photo evidence for visitor registration and gate movements.
BEGIN;
CREATE TABLE IF NOT EXISTS society_visitor_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  visitor_id UUID NOT NULL REFERENCES society_visitors(id) ON DELETE CASCADE,
  photo_type VARCHAR(24) NOT NULL CHECK (photo_type IN ('visitor','vehicle','entry','exit')),
  mime_type VARCHAR(50) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  photo_data BYTEA NOT NULL,
  captured_by_user_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(visitor_id, photo_type)
);
CREATE INDEX IF NOT EXISTS idx_visitor_photos_society_visitor
 ON society_visitor_photos(society_id,visitor_id);
INSERT INTO permissions(code,description) VALUES
 ('security.visitors.photos.read','View visitor and gate photos'),
 ('security.visitors.photos.manage','Upload visitor and gate photos')
ON CONFLICT(code) DO NOTHING;
INSERT INTO schema_migrations(version) VALUES ('014_security_visitor_photos')
ON CONFLICT(version) DO NOTHING;
COMMIT;
