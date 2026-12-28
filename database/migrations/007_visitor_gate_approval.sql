-- Visitor access is denied by default. Entry is possible only after a flat member approves.
CREATE TABLE IF NOT EXISTS visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  visitor_name VARCHAR(120) NOT NULL,
  visitor_mobile VARCHAR(15),
  purpose VARCHAR(240),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','checked_in','checked_out','expired')),
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  approved_by_user_id UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  checked_in_at TIMESTAMPTZ,
  checked_out_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '12 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (visitor_mobile IS NULL OR visitor_mobile ~ '^\\+?[0-9]{10,15}$')
);
CREATE INDEX IF NOT EXISTS idx_visitors_society_created ON visitors(society_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitors_flat_status ON visitors(flat_id, status);

CREATE TABLE IF NOT EXISTS in_app_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  entity_id UUID,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_user_created
  ON in_app_notifications(user_id, created_at DESC);

INSERT INTO permissions (code, description)
VALUES ('visitor.manage', 'Create and view visitor gate records')
ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('super_admin','chairman','secretary','committee_member')
  AND p.code = 'visitor.manage'
ON CONFLICT (role_id, permission_id) DO NOTHING;
