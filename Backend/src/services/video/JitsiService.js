const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { httpRequest } = require('./http');
const { notConfigured, createFailed, linkFailed, VideoError } = require('./errors');

const LABEL = 'Jitsi Meet';

// Jitsi n'a pas d'API de création de réunion : la salle naît à la première connexion. LearnSpace réserve un nom de salle
// imprévisible et délivre à chaque participant un JWT personnel (nom, rôle modérateur) limité à CETTE salle.
// Deux modes : instance auto-hébergée (secret HS256) ou JaaS 8x8 (clé privée RS256 + Key ID).
class JitsiService {
  constructor(settings) {
    this.settings = settings;
    this.base = String(settings.config.url || '').trim().replace(/\/+$/, '');
    this.appId = settings.config.app_id;
    this.keyId = settings.config.key_id;
    this.appSecret = settings.secrets.app_secret;
    this.privateKey = String(settings.secrets.private_key || '').replace(/\\n/g, '\n');
    this.jaas = Boolean(this.privateKey && this.keyId);
  }

  ensureConfigured() {
    const missing = [];
    if (!this.base) missing.push("URL du serveur");
    if (!this.appId) missing.push('Application ID');
    if (!this.appSecret && !this.jaas) missing.push('secret JWT (ou clé privée + Key ID pour JaaS)');
    if (missing.length) throw notConfigured(LABEL, missing);
  }

  async test() {
    this.ensureConfigured();
    let res;
    try { res = await httpRequest(this.base, { method: 'GET' }); } catch (e) { throw createFailed(LABEL, e.message); }
    if (res.status >= 500) throw createFailed(LABEL, `le serveur répond HTTP ${res.status}`);
    return `Serveur joignable (HTTP ${res.status}). La validité du secret JWT ne peut pas être vérifiée à distance : elle l'est à la première connexion.`;
  }

  async createMeeting({ sessionId }) {
    this.ensureConfigured();
    const room = `zion-${sessionId}-${crypto.randomBytes(8).toString('hex')}`;
    return { externalId: room, meta: { room } };
  }

  joinUrl({ meetingId, user, moderator }) {
    this.ensureConfigured();
    const now = Math.floor(Date.now() / 1000);
    const context = { user: { id: String(user.id), name: user.name, email: user.email, moderator: moderator ? 'true' : 'false' }, features: {} };
    let token;
    try {
      if (this.jaas) {
        token = jwt.sign({ aud: 'jitsi', iss: 'chat', sub: this.appId, room: meetingId, nbf: now - 10, exp: now + 4 * 3600, context: { ...context, user: { ...context.user, moderator: moderator ? 'true' : 'false' } } },
          this.privateKey, { algorithm: 'RS256', keyid: this.keyId });
      } else {
        token = jwt.sign({ aud: this.appId, iss: this.appId, sub: new URL(this.base).hostname, room: meetingId, moderator: Boolean(moderator), nbf: now - 10, exp: now + 4 * 3600, context },
          this.appSecret, { algorithm: 'HS256' });
      }
    } catch (e) { throw linkFailed(LABEL, `signature du jeton impossible (${e.message})`); }
    const path = this.jaas ? `${this.appId}/${meetingId}` : meetingId;
    return `${this.base}/${path}?jwt=${token}`;
  }

  async recordings() {
    throw new VideoError(501, 'RECORDING_UNAVAILABLE', "Jitsi Meet n'expose pas d'API de récupération des enregistrements : consulte-les depuis votre serveur (Jibri / Dropbox).");
  }
}

module.exports = JitsiService;
