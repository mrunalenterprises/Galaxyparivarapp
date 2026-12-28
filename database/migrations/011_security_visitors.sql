-- Visitor and gate-entry register for Galaxy Parivar.
BEGIN;

CREATE TABLE IF NOT EXISTS society_visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  visitor_name VARCHAR(160) NOT NULL,
  mobile_number VARCHAR(20),
  purpose VARCHAR(500) NOT NULL,
  visitor_type VARCHAR(30) NOT NULL DEFAULT 'guest'
    CHECK (visitor_type IN ('guest','delivery','cab','service','other')),
  vehicle_number VARCHAR(30),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','denied','checked_in','checked_out')),
  entry_at TIMESTAMPTZ,
  exit_at TIMESTAMPTZ,
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_by_user_id UUID REFERENCES users(id),
  review_note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (mobile_number IS NULL OR mobile_number ~ '^[6-9][0-9]{9}$'),
  CHECK (exit_at IS NULL OR entry_at IS NOT NULL),
  CHECK (exit_at IS NULL OR exit_at >= entry_at)
);

CREATE INDEX IF NOT EXISTS idx_society_visitors_gate_queue
  ON society_visitors(society_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_society_visitors_flat_history
  ON society_visitors(society_id, flat_id, created_at DESC);

INSERT INTO permissions(code, description) VALUES
 ('security.visitors.read','View visitor and gate-entry records'),
 ('security.visitors.manage','Register visitors and manage gate entry'),
 ('security.visitors.review','Approve or deny visitor requests')
ON CONFLICT (code) DO NOTHING;

INSERT INTO schema_migrations(version) VALUES ('011_security_visitors')
ON CONFLICT (version) DO NOTHING;

COMMIT;
