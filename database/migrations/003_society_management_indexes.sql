-- Society management integrity and lookup indexes.
-- Apply after 001 and 002 in a development/test database.
BEGIN;

CREATE INDEX IF NOT EXISTS idx_wings_society_active_order
  ON wings(society_id, is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_flats_society_wing_active
  ON flats(society_id, wing_id, is_active);

CREATE INDEX IF NOT EXISTS idx_household_memberships_flat_active
  ON household_memberships(flat_id, valid_until);

INSERT INTO schema_migrations(version) VALUES ('003_society_management_indexes')
ON CONFLICT (version) DO NOTHING;

COMMIT;
