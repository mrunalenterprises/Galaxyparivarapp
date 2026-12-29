-- Protected visitor audit trail and suspicious-activity review permission.
BEGIN;

INSERT INTO permissions(code,description) VALUES
 ('security.visitors.audit.read','View visitor security audit events and suspicious activity alerts')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id
FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('super_admin','chairman','secretary','treasurer','committee_member')
  AND p.code='security.visitors.audit.read'
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_visitor_audit_society_action_created
  ON audit_logs(society_id,action,created_at DESC)
  WHERE entity_type='society_visitor';

INSERT INTO schema_migrations(version) VALUES ('016_visitor_security_audit')
ON CONFLICT(version) DO NOTHING;

COMMIT;
