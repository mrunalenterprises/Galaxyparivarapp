-- Create a least-privilege Security Guard role for each existing society.
BEGIN;

INSERT INTO roles (society_id, code, name, is_system_role)
SELECT s.id, 'security_guard', 'Security Guard', TRUE
FROM societies s
ON CONFLICT (society_id, code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('security.visitors.read','security.visitors.manage')
WHERE r.code='security_guard'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO schema_migrations(version) VALUES ('012_security_guard_role')
ON CONFLICT (version) DO NOTHING;

COMMIT;
