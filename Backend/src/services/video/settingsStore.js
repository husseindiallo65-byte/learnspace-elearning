const { query } = require('../../config/database');
const { PLATFORMS, PLATFORM_IDS } = require('./platforms');
const { encrypt, decrypt } = require('./secretStore');

const readSecrets = (row) => {
  if (!row?.secrets) return {};
  try { return JSON.parse(decrypt(row.secrets) || '{}'); } catch { return {}; }
};

// Réglages « résolus » d'une plateforme : valeur en base, sinon variable d'environnement.
// Usage interne uniquement (contient les secrets en clair) : ne JAMAIS renvoyer tel quel par l'API.
async function resolve(platform) {
  const def = PLATFORMS[platform];
  if (!def) return null;
  const { rows: [row] } = await query('SELECT * FROM video_platform_settings WHERE platform = $1', [platform]);
  const stored = row?.config || {};
  const storedSecrets = readSecrets(row);
  const config = {};
  const secrets = {};
  const sources = {};
  for (const f of def.config) {
    const fromDb = stored[f.key];
    const fromEnv = f.env ? process.env[f.env] : undefined;
    config[f.key] = (fromDb !== undefined && fromDb !== '') ? fromDb : (fromEnv || '');
    sources[f.key] = (fromDb !== undefined && fromDb !== '') ? 'database' : (fromEnv ? 'env' : null);
  }
  for (const f of def.secrets) {
    const fromEnv = f.env ? process.env[f.env] : undefined;
    secrets[f.key] = storedSecrets[f.key] || fromEnv || '';
    sources[f.key] = storedSecrets[f.key] ? 'database' : (fromEnv ? 'env' : null);
  }
  const missing = [...def.config, ...def.secrets].filter((f) => f.required && !(f.key in config ? config[f.key] : secrets[f.key])).map((f) => f.label);
  return {
    platform, enabled: Boolean(row?.enabled), is_default: Boolean(row?.is_default),
    config, secrets, sources, missing,
    last_test_at: row?.last_test_at || null, last_test_ok: row?.last_test_ok ?? null, last_test_message: row?.last_test_message || null,
  };
}

// Forme publique : les secrets sont remplacés par un indicateur « configuré » (jamais leur valeur).
const toPublic = (r) => {
  const def = PLATFORMS[r.platform];
  const configured = r.missing.length === 0;
  return {
    platform: r.platform,
    label: def.label,
    enabled: r.enabled,
    is_default: r.is_default,
    // 'config_required' tant que des éléments obligatoires manquent ; 'disabled' si désactivée ; sinon 'ready'.
    state: !configured ? 'config_required' : (r.enabled ? 'ready' : 'disabled'),
    missing: r.missing,
    config_fields: def.config.map((f) => ({ key: f.key, label: f.label, required: Boolean(f.required), placeholder: f.placeholder || '', value: r.config[f.key] || '', source: r.sources[f.key] })),
    secret_fields: def.secrets.map((f) => ({ key: f.key, label: f.label, required: Boolean(f.required), managed: Boolean(f.managed), configured: Boolean(r.secrets[f.key]), source: r.sources[f.key] })),
    last_test_at: r.last_test_at, last_test_ok: r.last_test_ok, last_test_message: r.last_test_message,
  };
};

async function listPublic() {
  return Promise.all(PLATFORM_IDS.map(async (p) => toPublic(await resolve(p))));
}

async function save(platform, { enabled, config, secrets }, userId) {
  const def = PLATFORMS[platform];
  const { rows: [row] } = await query('SELECT * FROM video_platform_settings WHERE platform = $1', [platform]);
  const nextConfig = { ...(row?.config || {}) };
  for (const f of def.config) {
    if (config && typeof config[f.key] === 'string') nextConfig[f.key] = config[f.key].trim();
  }
  // Secret : chaîne vide = « conserver la valeur actuelle » ; `null` = effacer.
  const nextSecrets = readSecrets(row);
  for (const f of def.secrets) {
    if (!secrets || !(f.key in secrets)) continue;
    const v = secrets[f.key];
    if (v === null) delete nextSecrets[f.key];
    else if (typeof v === 'string' && v.trim()) nextSecrets[f.key] = v.trim();
  }
  await query(
    `INSERT INTO video_platform_settings (platform, enabled, config, secrets, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (platform) DO UPDATE SET enabled = EXCLUDED.enabled, config = EXCLUDED.config,
       secrets = EXCLUDED.secrets, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [platform, typeof enabled === 'boolean' ? enabled : Boolean(row?.enabled), JSON.stringify(nextConfig),
      Object.keys(nextSecrets).length ? encrypt(JSON.stringify(nextSecrets)) : null, userId]
  );
}

async function setSecret(platform, key, value, userId) {
  await save(platform, { secrets: { [key]: value } }, userId);
}

async function setDefault(platform) {
  await query('UPDATE video_platform_settings SET is_default = false WHERE is_default');
  await query(
    `INSERT INTO video_platform_settings (platform, is_default) VALUES ($1, true)
     ON CONFLICT (platform) DO UPDATE SET is_default = true`, [platform]);
}

async function recordTest(platform, ok, message) {
  await query(
    `INSERT INTO video_platform_settings (platform, last_test_at, last_test_ok, last_test_message) VALUES ($1, NOW(), $2, $3)
     ON CONFLICT (platform) DO UPDATE SET last_test_at = NOW(), last_test_ok = EXCLUDED.last_test_ok, last_test_message = EXCLUDED.last_test_message`,
    [platform, ok, String(message || '').slice(0, 500)]);
}

module.exports = { resolve, toPublic, listPublic, save, setSecret, setDefault, recordTest };
