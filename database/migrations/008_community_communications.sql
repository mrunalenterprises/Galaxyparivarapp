-- Society announcements, member complaints/suggestions, and in-app notification inbox.
BEGIN;

INSERT INTO permissions(code, description) VALUES
  ('announcements.read', 'Read society announcements'),
  ('announcements.manage', 'Create and manage society announcements'),
  ('complaints.read', 'Read society complaints and suggestions'),
  ('complaints.manage', 'Review and resolve society complaints and suggestions'),
  ('notifications.read', 'Read personal in-app notifications')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS society_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id),
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  priority VARCHAR(12) NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','important','urgent')),
  status VARCHAR(12) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_society_status_date
  ON society_announcements(society_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS society_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id),
  submitted_by_user_id UUID NOT NULL REFERENCES users(id),
  category VARCHAR(16) NOT NULL CHECK (category IN ('complaint','suggestion')),
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','rejected')),
  response TEXT,
  assigned_to_user_id UUID REFERENCES users(id),
  reviewed_by_user_id UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_society_feedback_society_status_date
  ON society_feedback(society_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_society_feedback_submitter
  ON society_feedback(society_id,submitted_by_user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id),
  user_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  notification_type VARCHAR(24) NOT NULL DEFAULT 'general',
  entity_type VARCHAR(40),
  entity_id VARCHAR(80),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_inbox
  ON user_notifications(user_id,society_id,created_at DESC);

INSERT INTO schema_migrations(version) VALUES ('008_community_communications')
ON CONFLICT (version) DO NOTHING;
COMMIT;
