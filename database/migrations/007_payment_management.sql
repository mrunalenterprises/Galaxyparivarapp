-- Payment submissions, Treasurer decisions, and receipt references.
BEGIN;

INSERT INTO permissions(code, description) VALUES
  ('payments.submit', 'Submit a payment against a society contribution')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS contribution_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id),
  contribution_id UUID NOT NULL REFERENCES event_flat_contributions(id) ON DELETE RESTRICT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method VARCHAR(12) NOT NULL CHECK (payment_method IN ('upi', 'cash', 'bank_transfer')),
  transaction_reference VARCHAR(120),
  proof_url TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_by_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_by_user_id UUID REFERENCES users(id),
  review_note VARCHAR(500),
  receipt_number VARCHAR(40) UNIQUE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  CHECK (payment_method <> 'upi' OR transaction_reference IS NOT NULL OR proof_url IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_contribution_payments_society_status
  ON contribution_payments(society_id, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_contribution_payments_contribution
  ON contribution_payments(contribution_id, submitted_at DESC);

INSERT INTO schema_migrations(version) VALUES ('007_payment_management')
ON CONFLICT (version) DO NOTHING;

COMMIT;
