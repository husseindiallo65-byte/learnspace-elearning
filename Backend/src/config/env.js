require('dotenv').config();

// Secrets publiés dans le dépôt (ou trop courants) : interdits, quel que soit l'environnement.
const FORBIDDEN_SECRETS = new Set([
  'super_secret_learnspace_jwt_key_2026_secure',
  'secret', 'changeme', 'change_me', 'jwt_secret', 'your_jwt_secret', 'your-secret-key', 'learnspace', 'password',
]);

const isProduction = () => process.env.NODE_ENV === 'production';

/** Secret de signature des jetons. Le serveur refuse de démarrer sans secret robuste (jamais de valeur par défaut). */
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || FORBIDDEN_SECRETS.has(secret)) {
    throw new Error(
      'JWT_SECRET manquant ou trop faible : définis une valeur aléatoire d’au moins 32 caractères dans Backend/.env '
      + '(ex. : node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))").'
    );
  }
  return secret;
}

/** Origines autorisées par CORS (liste blanche). CORS_ORIGINS = origines séparées par des virgules. */
function getCorsOrigins() {
  const configured = String(process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const frontend = process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.trim()] : [];
  const dev = isProduction() ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];
  return [...new Set([...configured, ...frontend, ...dev].map((o) => o.replace(/\/$/, '')))];
}

module.exports = { getJwtSecret, getCorsOrigins, isProduction };
