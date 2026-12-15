const { query } = require('../../src/config/database');

// Visioconférence : réglages des plateformes (secrets chiffrés) + données de réunion sur les séances. Idempotent.
async function runVideoMigrations() {
  await query(`
    CREATE TABLE IF NOT EXISTS video_platform_settings (
      platform VARCHAR(30) PRIMARY KEY,
      enabled BOOLEAN NOT NULL DEFAULT false,
      is_default BOOLEAN NOT NULL DEFAULT false,
      config JSONB NOT NULL DEFAULT '{}'::jsonb,
      secrets TEXT,
      last_test_at TIMESTAMP WITH TIME ZONE,
      last_test_ok BOOLEAN,
      last_test_message TEXT,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_video_single_default ON video_platform_settings (is_default) WHERE is_default');

  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS video_platform VARCHAR(30)');
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS video_meeting_id VARCHAR(255)');
  await query("ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS video_status VARCHAR(20) NOT NULL DEFAULT 'none'");
  // Données privées de la réunion (mots de passe BBB, nom de salle…) : jamais renvoyées par l'API.
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS video_meta TEXT');
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS video_synced_at TIMESTAMP WITH TIME ZONE');
}

module.exports = { runVideoMigrations };
