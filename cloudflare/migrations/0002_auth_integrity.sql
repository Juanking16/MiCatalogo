-- Additional relational integrity for pairing and session ownership.

CREATE TRIGGER IF NOT EXISTS trg_pairing_device_owner_insert
BEFORE INSERT ON device_pairings
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id
    AND user_id = NEW.user_id
    AND status = 'pending'
)
BEGIN
  SELECT RAISE(ABORT, 'pairing_device_mismatch_or_not_pending');
END;

CREATE TRIGGER IF NOT EXISTS trg_pairing_device_owner_update
BEFORE UPDATE OF user_id, device_id ON device_pairings
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id
    AND user_id = NEW.user_id
)
BEGIN
  SELECT RAISE(ABORT, 'pairing_device_owner_mismatch');
END;

CREATE TRIGGER IF NOT EXISTS trg_session_authorized_device_insert
BEFORE INSERT ON sessions
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id
    AND user_id = NEW.user_id
    AND status = 'authorized'
)
BEGIN
  SELECT RAISE(ABORT, 'session_requires_authorized_device');
END;

CREATE TRIGGER IF NOT EXISTS trg_session_authorized_device_update
BEFORE UPDATE OF user_id, device_id ON sessions
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id
    AND user_id = NEW.user_id
    AND status = 'authorized'
)
BEGIN
  SELECT RAISE(ABORT, 'session_device_owner_mismatch');
END;

-- Revoking a device immediately invalidates its active sessions at DB level.
CREATE TRIGGER IF NOT EXISTS trg_revoke_device_sessions
AFTER UPDATE OF status ON devices
WHEN NEW.status = 'revoked' AND OLD.status <> 'revoked'
BEGIN
  UPDATE sessions
  SET revoked_at = COALESCE(revoked_at, CAST(strftime('%s', 'now') AS INTEGER))
  WHERE device_id = NEW.id
    AND user_id = NEW.user_id
    AND revoked_at IS NULL;
END;

-- A pairing cannot be marked completed without a consumption timestamp.
CREATE TRIGGER IF NOT EXISTS trg_pairing_completed_requires_consumed_at
BEFORE UPDATE OF status, consumed_at ON device_pairings
WHEN NEW.status = 'completed' AND NEW.consumed_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'completed_pairing_requires_consumed_at');
END;
