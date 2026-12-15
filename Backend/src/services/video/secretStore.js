const crypto = require('crypto');
require('dotenv').config();

// Chiffrement AES-256-GCM des secrets enregistrés en base (clés API, jetons OAuth).
// Clé : VIDEO_SECRETS_KEY (recommandé, à définir en production) ; à défaut, dérivée de JWT_SECRET.
const keyMaterial = () => process.env.VIDEO_SECRETS_KEY || process.env.JWT_SECRET || 'learnspace-dev-only-key';
const key = () => crypto.scryptSync(keyMaterial(), 'learnspace-video-secrets', 32);

const encrypt = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${data.toString('base64')}`;
};

const decrypt = (payload) => {
  const [version, iv, tag, data] = String(payload || '').split(':');
  if (version !== 'v1' || !iv || !tag || !data) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return null; // clé changée ou donnée altérée : traité comme « non configuré »
  }
};

module.exports = { encrypt, decrypt };
