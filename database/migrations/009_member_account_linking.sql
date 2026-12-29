-- Link an authenticated login to one society member profile.
BEGIN;
ALTER TABLE members ADD COLUMN IF NOT EXISTS linked_user_id UUID REFERENCES users(id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_members_linked_user ON members(linked_user_id) WHERE linked_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_member_link_society ON members(society_id, linked_user_id) WHERE linked_user_id IS NOT NULL;
INSERT INTO permissions(code, description) VALUES
 ('members.profile.read', 'Read own linked member and household profile')
ON CONFLICT (code) DO NOTHING;
INSERT INTO schema_migrations(version) VALUES ('009_member_account_linking')
ON CONFLICT (version) DO NOTHING;
COMMIT;
