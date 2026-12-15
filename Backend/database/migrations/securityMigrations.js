const { query } = require('../../src/config/database');

/**
 * Migrations de sécurité (idempotentes, sans suppression de données) :
 * versions de session, jetons à usage unique, jetons révoqués, tentatives de connexion, journal de sécurité.
 */
async function runSecurityMigrations() {
  // Les comptes existants sont considérés comme vérifiés (une seule fois, à la création de la colonne).
  await query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'email_verified') THEN
        ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT false;
        UPDATE users SET email_verified = true;
      END IF;
    END $$;
  `);
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP WITH TIME ZONE');
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE');

  // Jetons de réinitialisation du mot de passe / de vérification d'e-mail : seule l'empreinte SHA-256 est stockée.
  await query(`
    CREATE TABLE IF NOT EXISTS auth_tokens (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type VARCHAR(20) NOT NULL CHECK (type IN ('reset', 'verify')),
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      used_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query('CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens (user_id, type)');

  // Sessions déconnectées avant leur expiration (identifiant jti du JWT).
  await query(`
    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti VARCHAR(64) PRIMARY KEY,
      user_id INTEGER,
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      revoked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Protection contre la force brute : tentatives de connexion par e-mail et par adresse IP.
  await query(`
    CREATE TABLE IF NOT EXISTS login_attempts (
      id BIGSERIAL PRIMARY KEY,
      email VARCHAR(255),
      ip VARCHAR(64),
      success BOOLEAN NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query('CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts (email, created_at)');
  await query('CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts (ip, created_at)');

  // Journal de sécurité : jamais de mot de passe, de jeton ni de secret (voir src/security/audit.js).
  await query(`
    CREATE TABLE IF NOT EXISTS security_logs (
      id BIGSERIAL PRIMARY KEY,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      event VARCHAR(60) NOT NULL,
      severity VARCHAR(10) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
      user_id INTEGER,
      user_email VARCHAR(255),
      ip VARCHAR(64),
      user_agent VARCHAR(255),
      details JSONB
    );
  `);
  await query('CREATE INDEX IF NOT EXISTS idx_security_logs_created ON security_logs (created_at DESC)');
  await query('CREATE INDEX IF NOT EXISTS idx_security_logs_event ON security_logs (event, created_at DESC)');
}

module.exports = { runSecurityMigrations };
