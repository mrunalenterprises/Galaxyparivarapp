-- Role and permission catalogue. API enforcement must be implemented before production use.
CREATE TABLE IF NOT EXISTS roles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 code VARCHAR(40) NOT NULL UNIQUE,
 display_name VARCHAR(80) NOT NULL,
 is_system BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS permissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 code VARCHAR(80) NOT NULL UNIQUE,
 description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS role_permissions (
 role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
 permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
 PRIMARY KEY (role_id, permission_id)
);
INSERT INTO roles (code, display_name) VALUES
 ('super_admin','Super Admin'),('chairman','Chairman'),('secretary','Secretary'),
 ('treasurer','Treasurer'),('committee_member','Committee Member'),('member','Member')
ON CONFLICT (code) DO NOTHING;
INSERT INTO permissions (code, description) VALUES
 ('society.manage','Create and update society settings'),
 ('wing.manage','Create and update wings'),
 ('flat.manage','Create and update flats'),
 ('member.create','Register members'),
 ('member.read','View member records'),
 ('member.approve','Approve or reject flat memberships'),
 ('role.manage','Manage roles and permissions'),
 ('audit.read','View audit history')
ON CONFLICT (code) DO NOTHING;
