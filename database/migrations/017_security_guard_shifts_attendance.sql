-- Guard shift roster, duty attendance and shift handover.
BEGIN;
CREATE TABLE IF NOT EXISTS security_guard_shifts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
 guard_user_id UUID NOT NULL REFERENCES users(id), shift_start TIMESTAMPTZ NOT NULL, shift_end TIMESTAMPTZ NOT NULL,
 status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','active','completed','missed')),
 created_by_user_id UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CHECK(shift_end>shift_start)
);
CREATE INDEX IF NOT EXISTS idx_guard_shifts_society_start ON security_guard_shifts(society_id,shift_start DESC);
CREATE TABLE IF NOT EXISTS security_guard_attendance (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), shift_id UUID NOT NULL UNIQUE REFERENCES security_guard_shifts(id) ON DELETE CASCADE,
 guard_user_id UUID NOT NULL REFERENCES users(id), check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), check_out_at TIMESTAMPTZ,
 check_in_note TEXT, check_out_note TEXT, CHECK(check_out_at IS NULL OR check_out_at>=check_in_at)
);
CREATE TABLE IF NOT EXISTS security_guard_handovers (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
 shift_id UUID NOT NULL REFERENCES security_guard_shifts(id) ON DELETE CASCADE,
 from_guard_user_id UUID NOT NULL REFERENCES users(id), to_guard_user_id UUID NOT NULL REFERENCES users(id),
 note TEXT NOT NULL CHECK(length(trim(note))>=3), acknowledged_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK(from_guard_user_id<>to_guard_user_id)
);
CREATE INDEX IF NOT EXISTS idx_guard_handovers_recipient ON security_guard_handovers(society_id,to_guard_user_id,created_at DESC);
INSERT INTO permissions(code,description) VALUES
 ('security.shifts.read','View security guard shifts and attendance'),('security.shifts.manage','Create and manage security guard shifts'),
 ('security.attendance.manage','Record own assigned guard duty attendance'),('security.handover.manage','Create and acknowledge security duty handovers') ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE (r.code IN ('super_admin','chairman','secretary','treasurer','committee_member') AND p.code IN ('security.shifts.read','security.shifts.manage'))
 OR (r.code='security_guard' AND p.code IN ('security.shifts.read','security.attendance.manage','security.handover.manage'))
ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO schema_migrations(version) VALUES ('017_security_guard_shifts_attendance') ON CONFLICT(version) DO NOTHING;
COMMIT;
