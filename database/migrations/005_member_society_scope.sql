-- Scope member records to a society and record approvals by authenticated users.
BEGIN;
ALTER TABLE members ADD COLUMN IF NOT EXISTS society_id UUID REFERENCES societies(id);
ALTER TABLE flat_memberships ADD COLUMN IF NOT EXISTS approved_by_user_id UUID REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_members_society_name ON members(society_id, full_name);
CREATE INDEX IF NOT EXISTS idx_flat_memberships_status ON flat_memberships(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_flat_memberships_approved_by_user ON flat_memberships(approved_by_user_id);
INSERT INTO schema_migrations(version) VALUES ('005_member_society_scope') ON CONFLICT (version) DO NOTHING;
COMMIT;
