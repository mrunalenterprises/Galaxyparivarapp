-- Member directory and flat-to-member relationships.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS members (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name VARCHAR(100) NOT NULL,
 mobile_number VARCHAR(10) NOT NULL UNIQUE CHECK (mobile_number ~ '^[6-9][0-9]{9}$'),
 email VARCHAR(254),
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS flat_memberships (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 flat_id UUID NOT NULL REFERENCES flats(id),
 member_id UUID NOT NULL REFERENCES members(id),
 relationship VARCHAR(16) NOT NULL CHECK (relationship IN ('owner', 'tenant', 'family')),
 family_relation VARCHAR(100),
 status VARCHAR(20) NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'active', 'inactive', 'rejected')),
 approved_by UUID REFERENCES members(id),
 approved_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (flat_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_flat_memberships_flat ON flat_memberships(flat_id);
CREATE INDEX IF NOT EXISTS idx_flat_memberships_member ON flat_memberships(member_id);
CREATE INDEX IF NOT EXISTS idx_members_mobile ON members(mobile_number);
