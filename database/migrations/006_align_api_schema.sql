-- Bring the original foundation schema in line with the current API queries.
-- Apply after migrations 001-005. Safe to re-run.
ALTER TABLE societies
  ADD COLUMN IF NOT EXISTS default_language VARCHAR(5) NOT NULL DEFAULT 'mr';

ALTER TABLE wings
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE flats
  ADD COLUMN IF NOT EXISTS society_id UUID;

UPDATE flats f
SET society_id = w.society_id
FROM wings w
WHERE f.wing_id = w.id
  AND f.society_id IS NULL;

ALTER TABLE flats
  ALTER COLUMN society_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'wings_id_society_id_unique'
  ) THEN
    ALTER TABLE wings
      ADD CONSTRAINT wings_id_society_id_unique UNIQUE (id, society_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'flats_wing_society_fk'
  ) THEN
    ALTER TABLE flats
      ADD CONSTRAINT flats_wing_society_fk
      FOREIGN KEY (wing_id, society_id)
      REFERENCES wings(id, society_id);
  END IF;
END $$;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS society_id UUID REFERENCES societies(id),
  ADD COLUMN IF NOT EXISTS actor_user_id UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_flats_society_wing
  ON flats(society_id, wing_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_society_created
  ON audit_logs(society_id, created_at DESC);
