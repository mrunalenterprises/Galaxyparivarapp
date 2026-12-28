-- Base society, wing and flat registry. Apply before 004_member_management.sql.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS societies (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 name VARCHAR(160) NOT NULL,
 address TEXT,
 timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS wings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 society_id UUID NOT NULL REFERENCES societies(id),
 code VARCHAR(20) NOT NULL,
 name VARCHAR(80) NOT NULL,
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (society_id, code)
);
CREATE TABLE IF NOT EXISTS flats (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 wing_id UUID NOT NULL REFERENCES wings(id),
 flat_number VARCHAR(20) NOT NULL,
 floor_number INTEGER,
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (wing_id, flat_number)
);
CREATE INDEX IF NOT EXISTS idx_wings_society ON wings(society_id);
CREATE INDEX IF NOT EXISTS idx_flats_wing ON flats(wing_id);
