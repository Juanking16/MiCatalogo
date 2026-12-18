PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role = 'owner'),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- The product intentionally supports one owner account only.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_single_owner
  ON users(role)
  WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS user_credentials (
  user_id TEXT PRIMARY KEY NOT NULL,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  pin_algorithm TEXT NOT NULL,
  pin_iterations INTEGER NOT NULL CHECK (pin_iterations > 0),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  device_name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (
    device_type IN ('android_mobile', 'android_tv', 'desktop', 'tablet', 'other')
  ),
  platform TEXT,
  app_version TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'authorized', 'rejected', 'revoked')
  ),
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  approved_at INTEGER,
  revoked_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_devices_user_status
  ON devices(user_id, status);

CREATE TABLE IF NOT EXISTS device_pairings (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  pairing_code_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected', 'expired', 'completed')
  ),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  resolved_at INTEGER,
  consumed_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_pairings_user_status_expiry
  ON device_pairings(user_id, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_pairings_device_status
  ON device_pairings(device_id, status);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  token_family_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  revoked_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_sessions_device_revoked
  ON sessions(device_id, revoked_at);

CREATE INDEX IF NOT EXISTS idx_sessions_user_expiry
  ON sessions(user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_sessions_family
  ON sessions(token_family_id);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_key_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL,
  success INTEGER NOT NULL CHECK (success IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_auth_attempts_key_time
  ON auth_attempts(attempt_key_hash, attempted_at);

-- Enforce the five-authorized-device ceiling in the database itself.
-- The approval service must still perform its related pairing/session writes
-- atomically and return no tokens if any statement fails.
CREATE TRIGGER IF NOT EXISTS trg_limit_five_authorized_devices
BEFORE UPDATE OF status ON devices
WHEN NEW.status = 'authorized'
  AND OLD.status <> 'authorized'
BEGIN
  SELECT CASE
    WHEN (
      SELECT COUNT(*)
      FROM devices
      WHERE user_id = NEW.user_id
        AND status = 'authorized'
    ) >= 5
    THEN RAISE(ABORT, 'device_limit_reached')
  END;
END;

-- Also protect any future code path that inserts an already-authorized row.
CREATE TRIGGER IF NOT EXISTS trg_limit_five_authorized_devices_insert
BEFORE INSERT ON devices
WHEN NEW.status = 'authorized'
BEGIN
  SELECT CASE
    WHEN (
      SELECT COUNT(*)
      FROM devices
      WHERE user_id = NEW.user_id
        AND status = 'authorized'
    ) >= 5
    THEN RAISE(ABORT, 'device_limit_reached')
  END;
END;
