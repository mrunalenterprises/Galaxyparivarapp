-- Society events, per-flat contribution obligations, and member participation snapshots.
BEGIN;

CREATE TABLE IF NOT EXISTS society_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id),
  title VARCHAR(160) NOT NULL,
  description TEXT,
  event_type VARCHAR(20) NOT NULL DEFAULT 'other'
    CHECK (event_type IN ('pooja', 'festival', 'meeting', 'other')),
  event_date DATE NOT NULL,
  starts_at TIME,
  ends_at TIME,
  contribution_per_flat NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (contribution_per_flat >= 0),
  participation_scope VARCHAR(20) NOT NULL DEFAULT 'all_members'
    CHECK (participation_scope IN ('all_members', 'optional')),
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'completed', 'cancelled')),
  created_by_user_id UUID REFERENCES users(id),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_society_events_society_date
  ON society_events(society_id, event_date DESC);

CREATE TABLE IF NOT EXISTS event_flat_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES society_events(id) ON DELETE RESTRICT,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  amount_due NUMERIC(12,2) NOT NULL CHECK (amount_due >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'waived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, flat_id)
);

CREATE INDEX IF NOT EXISTS idx_event_flat_contributions_event_status
  ON event_flat_contributions(event_id, status);

CREATE TABLE IF NOT EXISTS event_member_participation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES society_events(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  participation_status VARCHAR(16) NOT NULL DEFAULT 'expected'
    CHECK (participation_status IN ('expected', 'attended', 'not_attending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, member_id, flat_id)
);

CREATE INDEX IF NOT EXISTS idx_event_member_participation_event
  ON event_member_participation(event_id, participation_status);

INSERT INTO schema_migrations(version) VALUES ('006_event_management')
ON CONFLICT (version) DO NOTHING;

COMMIT;
