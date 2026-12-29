-- Provision a mobile-number login for every existing active member without an account.
-- Initial password is the member's mobile number; store only a bcrypt hash.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO permissions(code, description)
VALUES ('members.profile.read', 'Read own linked member and household profile')
ON CONFLICT (code) DO NOTHING;

INSERT INTO roles(society_id, code, name, is_system_role)
SELECT DISTINCT m.society_id, 'member', 'Society Member', FALSE
FROM members m
WHERE m.society_id IS NOT NULL
ON CONFLICT (society_id, code) DO NOTHING;

-- Attach an existing same-mobile login only when it is not already linked.
UPDATE users u
SET member_id = m.id, full_name = m.full_name, updated_at = NOW()
FROM members m
WHERE m.is_active = TRUE
  AND m.mobile_number ~ '^[6-9][0-9]{9}$'
  AND u.mobile_number = m.mobile_number
  AND u.member_id IS NULL
  AND m.linked_user_id IS NULL;

-- Create accounts for remaining eligible members.
INSERT INTO users(member_id, mobile_number, password_hash, full_name, preferred_language)
SELECT m.id, m.mobile_number, crypt(m.mobile_number, gen_salt('bf', 12)),
       m.full_name, 'mr'
FROM members m
WHERE m.is_active = TRUE
  AND m.society_id IS NOT NULL
  AND m.mobile_number ~ '^[6-9][0-9]{9}$'
  AND m.linked_user_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.mobile_number = m.mobile_number
       OR u.member_id = m.id
  )
ON CONFLICT DO NOTHING;

UPDATE members m
SET linked_user_id = u.id, updated_at = NOW()
FROM users u
WHERE m.is_active = TRUE
  AND m.linked_user_id IS NULL
  AND u.member_id = m.id
  AND u.mobile_number = m.mobile_number;

INSERT INTO role_permissions(role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'member'
  AND p.code = 'members.profile.read'
ON CONFLICT DO NOTHING;

INSERT INTO user_roles(user_id, role_id, society_id)
SELECT m.linked_user_id, r.id, m.society_id
FROM members m
JOIN roles r ON r.society_id = m.society_id AND r.code = 'member'
WHERE m.linked_user_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO schema_migrations(version)
VALUES ('018_member_mobile_login_accounts')
ON CONFLICT (version) DO NOTHING;

COMMIT;
