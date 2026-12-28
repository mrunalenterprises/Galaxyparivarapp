-- Firebase Cloud Messaging device registration. No SMS or WhatsApp provider is used.
CREATE TABLE IF NOT EXISTS user_push_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fcm_token TEXT NOT NULL,
  platform VARCHAR(20) NOT NULL CHECK (platform IN ('android','ios')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (fcm_token)
);
CREATE INDEX IF NOT EXISTS idx_user_push_devices_user
  ON user_push_devices (society_id, user_id);
