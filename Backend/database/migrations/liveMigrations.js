const { query } = require('../../src/config/database');

// Séances en direct, replays et notifications. Idempotent. Aucune vidéo n'est stockée : seulement des métadonnées.
async function runLiveMigrations() {
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE');
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS recordings_synced_at TIMESTAMP WITH TIME ZONE');
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS recordings_error TEXT');
  await query('ALTER TABLE cohort_sessions ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMP WITH TIME ZONE');

  await query(`
    CREATE TABLE IF NOT EXISTS session_recordings (
      id SERIAL PRIMARY KEY,
      session_id INTEGER NOT NULL REFERENCES cohort_sessions(id) ON DELETE CASCADE,
      platform VARCHAR(30) NOT NULL,
      external_id VARCHAR(255) NOT NULL,
      state VARCHAR(60),
      published BOOLEAN NOT NULL DEFAULT false,
      started_at TIMESTAMP WITH TIME ZONE,
      ended_at TIMESTAMP WITH TIME ZONE,
      duration_seconds INTEGER,
      playback JSONB NOT NULL DEFAULT '[]'::jsonb,
      notified_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (session_id, external_id)
    );
  `);
  // Enregistrements importés à la main (séances sans API : Jitsi, lien externe…). Le fichier reste hors du dossier public.
  await query("ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'provider'");
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS title VARCHAR(255)');
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS file_name VARCHAR(80)');
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS original_name VARCHAR(255)');
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS mime VARCHAR(60)');
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS size_bytes BIGINT');
  await query('ALTER TABLE session_recordings ADD COLUMN IF NOT EXISTS uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL');
  await query('CREATE INDEX IF NOT EXISTS idx_session_recordings_session ON session_recordings(session_id)');

  await query(`
    CREATE TABLE IF NOT EXISTS user_notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type VARCHAR(40) NOT NULL,
      title VARCHAR(255) NOT NULL,
      body TEXT,
      link VARCHAR(255),
      session_id INTEGER REFERENCES cohort_sessions(id) ON DELETE CASCADE,
      read_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query('CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON user_notifications(user_id, created_at DESC)');
}

module.exports = { runLiveMigrations };
