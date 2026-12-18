-- Per-device adaptive playback preferences.
-- Each authorized device owns an independent profile; no global overwrite.

CREATE TABLE IF NOT EXISTS device_adaptive_profiles (
  device_id TEXT PRIMARY KEY NOT NULL,
  quality_mode TEXT NOT NULL DEFAULT 'auto'
    CHECK (quality_mode IN ('auto', 'manual')),
  max_resolution TEXT NOT NULL DEFAULT 'auto'
    CHECK (max_resolution IN ('auto', '480p', '720p', '1080p', '1440p', '2160p')),
  data_saver INTEGER NOT NULL DEFAULT 0
    CHECK (data_saver IN (0, 1)),
  preferred_decoder TEXT NOT NULL DEFAULT 'auto'
    CHECK (preferred_decoder IN ('auto', 'hardware', 'software')),
  target_frame_rate TEXT NOT NULL DEFAULT 'auto'
    CHECK (target_frame_rate IN ('auto', '24', '30', '60')),
  subtitles_enabled INTEGER NOT NULL DEFAULT 0
    CHECK (subtitles_enabled IN (0, 1)),
  subtitle_language TEXT NOT NULL DEFAULT 'es',
  audio_language TEXT NOT NULL DEFAULT 'auto',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_adaptive_profiles_updated
  ON device_adaptive_profiles(updated_at);

CREATE TRIGGER IF NOT EXISTS trg_adaptive_profile_authorized_insert
BEFORE INSERT ON device_adaptive_profiles
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id AND status = 'authorized'
)
BEGIN
  SELECT RAISE(ABORT, 'adaptive_profile_requires_authorized_device');
END;

CREATE TRIGGER IF NOT EXISTS trg_adaptive_profile_authorized_update
BEFORE UPDATE OF device_id ON device_adaptive_profiles
WHEN NOT EXISTS (
  SELECT 1 FROM devices
  WHERE id = NEW.device_id AND status = 'authorized'
)
BEGIN
  SELECT RAISE(ABORT, 'adaptive_profile_requires_authorized_device');
END;
