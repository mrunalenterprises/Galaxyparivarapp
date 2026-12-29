-- Flat owner confirmation is mandatory before a visitor can be checked in.
BEGIN;

ALTER TABLE society_visitors
  ADD COLUMN IF NOT EXISTS owner_responded_at TIMESTAMPTZ;

INSERT INTO permissions(code,description) VALUES
 ('security.visitors.owner.respond','Approve or deny visitor requests for an actively linked owned flat')
ON CONFLICT (code) DO NOTHING;

-- The permission is assigned to society roles, but the API additionally verifies
-- the authenticated user's active owner membership for the exact visitor flat.
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE p.code='security.visitors.owner.respond'
ON CONFLICT (role_id,permission_id) DO NOTHING;

INSERT INTO schema_migrations(version) VALUES ('013_flat_owner_visitor_approval')
ON CONFLICT (version) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='security_guard' AND p.code='society.read'
ON CONFLICT (role_id,permission_id) DO NOTHING;

COMMIT;
