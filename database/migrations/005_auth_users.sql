-- Login accounts are separate from member profiles so access can be disabled
-- without deleting society membership history. Apply after migrations 001-004.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID UNIQUE REFERENCES members(id) ON DELETE SET NULL,
  mobile_number VARCHAR(15) NOT NULL UNIQUE
    CHECK (mobile_number ~ '^\\+?[0-9]{10,15}$'),
  password_hash TEXT NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  preferred_language VARCHAR(5) NOT NULL DEFAULT 'mr'
    CHECK (preferred_language IN ('mr', 'en')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Role assignments are scoped to a society; the same user can hold different
-- roles in different societies.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id, society_id)
);

CREATE INDEX IF NOT EXISTS idx_users_mobile_active
  ON users(mobile_number) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_user_roles_role
  ON user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_society_user
  ON user_roles(society_id, user_id);

-- No default credentials or demo accounts are inserted by this migration.
-- Create the first Super Admin through a controlled, one-time bootstrap process.
