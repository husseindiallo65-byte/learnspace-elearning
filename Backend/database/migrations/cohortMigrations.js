const { query } = require('../../src/config/database');

// Tables du système de cohortes. Idempotent (CREATE ... IF NOT EXISTS) : exécuté au démarrage du serveur
// et par runMigrations, sur la base PostgreSQL existante (aucune nouvelle base).
async function runCohortMigrations() {
  // 1. Cohortes. type : 'fixed' (durée déterminée) ou 'permanent' (sans date de fin).
  await query(`
    CREATE TABLE IF NOT EXISTS cohorts (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      type VARCHAR(20) NOT NULL CHECK (type IN ('fixed', 'permanent')),
      course_key VARCHAR(120),
      course_title VARCHAR(255),
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      start_date DATE NOT NULL,
      end_date DATE,
      capacity INTEGER NOT NULL CHECK (capacity > 0),
      status VARCHAR(20) NOT NULL DEFAULT 'brouillon'
        CHECK (status IN ('brouillon', 'ouverte', 'en_cours', 'terminee', 'archivee')),
      registrations_open BOOLEAN NOT NULL DEFAULT true,
      auto_close_registrations BOOLEAN NOT NULL DEFAULT false,
      registration_deadline DATE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT cohorts_fixed_needs_end CHECK (type = 'permanent' OR end_date IS NOT NULL),
      CONSTRAINT cohorts_permanent_no_end CHECK (type = 'fixed' OR end_date IS NULL),
      CONSTRAINT cohorts_dates_order CHECK (end_date IS NULL OR end_date >= start_date)
    );
  `);

  // 2. Inscriptions : une ligne par (cohorte, étudiant). Un retrait garde la ligne (historique).
  await query(`
    CREATE TABLE IF NOT EXISTS cohort_students (
      id SERIAL PRIMARY KEY,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status VARCHAR(20) NOT NULL DEFAULT 'en_attente',
      enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      removed_at TIMESTAMP WITH TIME ZONE,
      enrolled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      decided_at TIMESTAMP WITH TIME ZONE,
      UNIQUE (cohort_id, student_id)
    );
  `);

  // 3. Séances programmées.
  await query(`
    CREATE TABLE IF NOT EXISTS cohort_sessions (
      id SERIAL PRIMARY KEY,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      type VARCHAR(20) NOT NULL DEFAULT 'live'
        CHECK (type IN ('live', 'formation', 'tp', 'examen', 'devoir')),
      session_date DATE NOT NULL,
      start_time TIME,
      end_time TIME,
      video_url VARCHAR(500),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT cohort_sessions_time_order CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time)
    );
  `);

  // 4. Annonces du formateur / de l'administrateur.
  await query(`
    CREATE TABLE IF NOT EXISTS cohort_announcements (
      id SERIAL PRIMARY KEY,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 5. Cours, ressources, devoirs et quiz publiés pour une cohorte.
  await query(`
    CREATE TABLE IF NOT EXISTS cohort_resources (
      id SERIAL PRIMARY KEY,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      type VARCHAR(20) NOT NULL DEFAULT 'cours' CHECK (type IN ('cours', 'ressource', 'devoir', 'quiz')),
      title VARCHAR(255) NOT NULL,
      description TEXT,
      url VARCHAR(500),
      due_date DATE,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 6. Suivi pédagogique saisi par le formateur (progression 0-100 et remarque).
  await query(`
    CREATE TABLE IF NOT EXISTS cohort_progress (
      id SERIAL PRIMARY KEY,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
      note TEXT,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (cohort_id, student_id)
    );
  `);

  // Évolutions : couverture, mode d'inscription, tarif, programme public, plusieurs formateurs, statuts d'inscription.
  await query('ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS cover_url VARCHAR(300)');
  await query("ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS join_mode VARCHAR(20) NOT NULL DEFAULT 'direct'");
  await query('ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS price NUMERIC(10, 2) NOT NULL DEFAULT 0');
  await query('ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS program TEXT');
  await query('ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS conditions TEXT');
  await query('ALTER TABLE cohorts DROP CONSTRAINT IF EXISTS cohorts_join_mode_check');
  await query("ALTER TABLE cohorts ADD CONSTRAINT cohorts_join_mode_check CHECK (join_mode IN ('direct', 'validation'))");
  await query('ALTER TABLE cohorts DROP CONSTRAINT IF EXISTS cohorts_price_check');
  await query('ALTER TABLE cohorts ADD CONSTRAINT cohorts_price_check CHECK (price >= 0)');

  await query(`
    CREATE TABLE IF NOT EXISTS cohort_teachers (
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (cohort_id, teacher_id)
    );
  `);

  await query('ALTER TABLE cohort_students ADD COLUMN IF NOT EXISTS decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL');
  await query('ALTER TABLE cohort_students ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP WITH TIME ZONE');
  await query('ALTER TABLE cohort_students DROP CONSTRAINT IF EXISTS cohort_students_status_check');
  await query("UPDATE cohort_students SET status = 'confirmee' WHERE status = 'inscrit'");
  await query("UPDATE cohort_students SET status = 'annulee' WHERE status = 'retire'");
  await query("ALTER TABLE cohort_students ALTER COLUMN status SET DEFAULT 'en_attente'");
  await query("ALTER TABLE cohort_students ADD CONSTRAINT cohort_students_status_check CHECK (status IN ('en_attente', 'confirmee', 'refusee', 'annulee'))");

  await query('CREATE INDEX IF NOT EXISTS idx_cohort_students_student ON cohort_students(student_id)');
  await query('CREATE INDEX IF NOT EXISTS idx_cohort_sessions_cohort_date ON cohort_sessions(cohort_id, session_date)');
  await query('CREATE INDEX IF NOT EXISTS idx_cohorts_teacher ON cohorts(teacher_id)');
}

module.exports = { runCohortMigrations };
