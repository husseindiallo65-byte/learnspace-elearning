const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../config/database');
const { getJwtSecret } = require('../config/env');
const { normalizeRole } = require('../config/roles');
const { logSecurity } = require('../security/audit');

const ISSUER = 'learnspace-api';
const AUDIENCE = 'learnspace-web';
const JWT_ALG = 'HS256';
const expiresIn = () => process.env.JWT_EXPIRES_IN || '12h';

/**
 * Jeton de session. Il ne contient QUE l'identifiant, la version de session (`sv`) et un identifiant unique (`jti`) :
 * le rôle, le nom et l'e-mail sont relus en base à chaque requête (un jeton ne peut donc jamais élever les droits).
 */
const generateToken = (user) => jwt.sign(
  { id: user.id, sv: user.token_version ?? 0 },
  getJwtSecret(),
  { algorithm: JWT_ALG, expiresIn: expiresIn(), issuer: ISSUER, audience: AUDIENCE, jwtid: crypto.randomUUID() }
);

const verifyToken = (token) => {
  try {
    return jwt.verify(token, getJwtSecret(), { algorithms: [JWT_ALG], issuer: ISSUER, audience: AUDIENCE });
  } catch {
    return null;
  }
};

// Charge l'utilisateur à partir d'un jeton valide, non révoqué et de la bonne version de session.
async function resolveUser(token) {
  const decoded = verifyToken(token);
  if (!decoded || !decoded.id || !decoded.jti) return null;
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.role, u.token_version,
            EXISTS (SELECT 1 FROM revoked_tokens r WHERE r.jti = $2) AS revoked
       FROM users u WHERE u.id = $1`,
    [decoded.id, decoded.jti]
  );
  const user = rows[0];
  if (!user || user.revoked || user.token_version !== (decoded.sv ?? 0)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, jti: decoded.jti, exp: decoded.exp };
}

const bearer = (req) => {
  const header = req.headers.authorization;
  return header && header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

const authenticate = async (req, reply) => {
  const token = bearer(req);
  if (!token) return reply.code(401).send({ error: 'Accès non autorisé. Token manquant.' });
  try {
    const user = await resolveUser(token);
    if (!user) return reply.code(401).send({ error: 'Session invalide ou expirée. Reconnecte-toi.' });
    req.user = user;
  } catch (error) {
    req.log.error({ err: error }, 'authenticate');
    return reply.code(503).send({ error: 'Service momentanément indisponible.' });
  }
};

/** Identifie l'utilisateur s'il envoie un jeton valide, sans jamais refuser la requête (routes publiques adaptées au rôle). */
const optionalAuth = async (req) => {
  const token = bearer(req);
  if (!token) return;
  try { req.user = (await resolveUser(token)) || undefined; } catch { /* anonyme */ }
};

const authorizeRoles = (...roles) => {
  const allowed = roles.map(normalizeRole);
  return async (req, reply) => {
    if (!req.user || !allowed.includes(normalizeRole(req.user.role))) {
      logSecurity(req, 'access_denied', { severity: 'warning', details: { method: req.method, route: req.routeOptions?.url, role: req.user?.role } });
      return reply.code(403).send({ error: 'Accès refusé. Privilèges insuffisants.' });
    }
  };
};

module.exports = { generateToken, verifyToken, authenticate, optionalAuth, authorizeRoles };
