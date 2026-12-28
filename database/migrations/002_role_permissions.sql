-- Role permission catalog and role-to-permission mapping.
-- Apply after 001_initial_foundation.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_society_user
  ON user_roles(society_id, user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_society_created
  ON audit_logs(society_id, created_at DESC);

INSERT INTO permissions(code, description) VALUES
  ('society.read', 'View society configuration'),
  ('society.manage', 'Manage society configuration'),
  ('members.read', 'View members and households'),
  ('members.manage', 'Manage members and households'),
  ('roles.manage', 'Assign roles and permissions'),
  ('pooja.read', 'View pooja schedule'),
  ('pooja.manage', 'Manage pooja schedule'),
  ('events.read', 'View events and contributions'),
  ('events.manage', 'Manage events and contributions'),
  ('payments.verify', 'Verify UPI proof and cash entries'),
  ('payments.reconcile', 'Reconcile gateway payment exceptions'),
  ('ledger.read', 'View financial ledger and reports'),
  ('ledger.manage', 'Create approved financial entries and adjustments'),
  ('announcements.manage', 'Publish society announcements'),
  ('complaints.manage', 'Manage complaints and suggestions'),
  ('audit.read', 'View audit history')
ON CONFLICT (code) DO NOTHING;

INSERT INTO schema_migrations(version) VALUES ('002_role_permissions')
ON CONFLICT (version) DO NOTHING;

COMMIT;
