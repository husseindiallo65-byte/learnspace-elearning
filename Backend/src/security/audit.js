const { query } = require('../config/database');

// Toute clé qui ressemble à un secret est masquée avant l'écriture dans le journal.
const SENSITIVE_KEY = /pass|pwd|token|secret|authorization|cookie|api[-_]?key|private|credential|card|cvv|cvc|iban|signature/i;

function sanitize(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 300 ? `${value.slice(0, 300)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 3) return '[…]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 30)) out[k] = SENSITIVE_KEY.test(k) ? '[masqué]' : sanitize(v, depth + 1);
    return out;
  }
  return String(value).slice(0, 100);
}

const clientIp = (req) => String(req?.ip || '').slice(0, 64) || null;

/**
 * Enregistre un événement de sécurité. Ne lève jamais d'erreur (le journal ne doit pas casser une requête).
 * @param {object|null} req requête Fastify (adresse IP, user-agent, utilisateur connecté)
 * @param {string} event nom de l'événement (ex. : login_success)
 * @param {{severity?: 'info'|'warning'|'critical', userId?: number, email?: string, details?: object}} [meta]
 */
async function logSecurity(req, event, meta = {}) {
  try {
    await query(
      'INSERT INTO security_logs (event, severity, user_id, user_email, ip, user_agent, details) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)',
      [
        String(event).slice(0, 60),
        ['info', 'warning', 'critical'].includes(meta.severity) ? meta.severity : 'info',
        meta.userId ?? req?.user?.id ?? null,
        (meta.email ?? req?.user?.email ?? null)?.toString().slice(0, 255) ?? null,
        clientIp(req),
        String(req?.headers?.['user-agent'] || '').slice(0, 255) || null,
        meta.details ? JSON.stringify(sanitize(meta.details)) : null,
      ]
    );
  } catch (error) {
    console.error('Journal de sécurité : écriture impossible.', error.code || error.message);
  }
}

module.exports = { logSecurity, sanitize, clientIp };
