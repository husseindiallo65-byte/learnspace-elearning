const { httpRequest } = require('./http');
const { notConfigured, authFailed, createFailed, linkFailed, unavailable, noRecording } = require('./errors');

const LABEL = 'Google Meet';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const MEET_API = 'https://meet.googleapis.com/v2';
// meetings.space.created : créer des espaces, les terminer, lister leurs enregistrements (les espaces créés par l'application).
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/meetings.space.created'];

const accessCache = new Map(); // refresh_token -> { token, expiresAt }

class GoogleMeetService {
  constructor(settings) {
    this.settings = settings;
    this.clientId = settings.config.client_id;
    this.clientSecret = settings.secrets.client_secret;
    this.refreshToken = settings.secrets.refresh_token;
    this.redirectUri = settings.config.redirect_uri || process.env.GOOGLE_REDIRECT_URI || `http://localhost:${process.env.PORT || 5000}/api/video/google/callback`;
    const type = String(settings.config.access_type || 'TRUSTED').toUpperCase();
    this.accessType = ['OPEN', 'TRUSTED', 'RESTRICTED'].includes(type) ? type : 'TRUSTED';
  }

  ensureOAuthClient() {
    if (!this.clientId || !this.clientSecret) throw notConfigured(LABEL, ['Client ID OAuth', 'Client secret OAuth'].filter((_, i) => !(i ? this.clientSecret : this.clientId)));
  }
  ensureConfigured() {
    this.ensureOAuthClient();
    if (!this.refreshToken) throw notConfigured(LABEL, ['compte Google non connecté (bouton « Connecter Google Meet »)']);
  }

  authUrl(state) {
    this.ensureOAuthClient();
    const p = new URLSearchParams({
      client_id: this.clientId, redirect_uri: this.redirectUri, response_type: 'code', scope: SCOPES.join(' '),
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
    });
    return `${AUTH_URL}?${p}`;
  }

  async tokenRequest(params) {
    let res;
    try {
      res = await httpRequest(TOKEN_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, ...params }),
      });
    } catch (e) { throw authFailed(LABEL, e.message); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw authFailed(LABEL, data.error_description || data.error || `HTTP ${res.status}`);
    return data;
  }

  // Échange le code d'autorisation OAuth contre un jeton de rafraîchissement (conservé chiffré par l'appelant).
  async exchangeCode(code) {
    this.ensureOAuthClient();
    const data = await this.tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: this.redirectUri });
    if (!data.refresh_token) throw authFailed(LABEL, "Google n'a pas fourni de jeton de rafraîchissement (révoque l'accès de l'application dans ton compte Google puis reconnecte-toi)");
    let email = null;
    try { email = JSON.parse(Buffer.from(String(data.id_token).split('.')[1], 'base64url').toString()).email || null; } catch { /* facultatif */ }
    return { refreshToken: data.refresh_token, email };
  }

  async accessToken() {
    this.ensureConfigured();
    const cached = accessCache.get(this.refreshToken);
    if (cached && cached.expiresAt > Date.now() + 30000) return cached.token;
    const data = await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: this.refreshToken });
    accessCache.set(this.refreshToken, { token: data.access_token, expiresAt: Date.now() + (data.expires_in || 3000) * 1000 });
    return data.access_token;
  }

  async api(method, path, { body, onFail = createFailed, okStatuses = [] } = {}) {
    const token = await this.accessToken();
    let res;
    try {
      res = await httpRequest(`${MEET_API}/${path}`, {
        method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw onFail(LABEL, e.message); }
    const data = await res.json().catch(() => ({}));
    if (res.ok || okStatuses.includes(res.status)) return { status: res.status, data };
    const detail = data.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) { accessCache.delete(this.refreshToken); throw authFailed(LABEL, detail); }
    if (res.status === 403 && /not been used|disabled|SERVICE_DISABLED/i.test(detail)) {
      throw onFail(LABEL, "l'API Google Meet n'est pas activée pour ce projet Google Cloud");
    }
    if (res.status === 404) throw unavailable(LABEL, 'espace de réunion introuvable');
    throw onFail(LABEL, detail);
  }

  async test() {
    this.ensureConfigured();
    await this.accessToken(); // échoue (AUTH_FAILED) si le jeton est révoqué ou si le client OAuth est incorrect
    return 'Connexion réussie : le compte Google est autorisé (jeton de rafraîchissement valide).';
  }

  async createMeeting() {
    const { data } = await this.api('POST', 'spaces', { body: { config: { accessType: this.accessType } } });
    if (!data.name || !data.meetingUri) throw createFailed(LABEL, "réponse inattendue de l'API");
    return { externalId: data.name, meta: { meetingUri: data.meetingUri, meetingCode: data.meetingCode, accessType: this.accessType } };
  }

  // Google Meet n'a pas de lien individuel : en mode RESTRICTED, on invite nominativement l'utilisateur (e-mail Google)
  // pour que seuls les participants autorisés puissent entrer ; le lien reste celui de la réunion.
  async joinUrl({ meetingId, meta, user, moderator }) {
    if (!meta.meetingUri) throw linkFailed(LABEL, 'lien de réunion manquant');
    if (meta.accessType === 'RESTRICTED') {
      await this.api('POST', `${meetingId}/members`, {
        body: { email: user.email, role: moderator ? 'COHOST' : 'ROLE_UNSPECIFIED' }, onFail: linkFailed, okStatuses: [409],
      });
    }
    return meta.meetingUri;
  }

  async info(meetingId) {
    const { data } = await this.api('GET', meetingId, { onFail: unavailable });
    return { live: Boolean(data.activeConference), meetingUri: data.meetingUri };
  }

  async end(meetingId) {
    await this.api('POST', `${meetingId}:endActiveConference`, { body: {}, onFail: unavailable });
  }

  async recordings(meetingId) {
    const filter = encodeURIComponent(`space.name="${meetingId}"`);
    const { data } = await this.api('GET', `conferenceRecords?filter=${filter}`, { onFail: () => noRecording('Impossible de lire les enregistrements Google Meet.') });
    const out = [];
    for (const record of data.conferenceRecords || []) {
      const { data: rec } = await this.api('GET', `${record.name}/recordings`, { onFail: () => noRecording('Impossible de lire les enregistrements Google Meet.') });
      for (const r of rec.recordings || []) {
        out.push({
          id: r.name, state: r.state, published: r.state === 'FILE_GENERATED',
          started_at: r.startTime || null, ended_at: r.endTime || null,
          playback: r.driveDestination?.exportUri ? [{ type: 'Google Drive', url: r.driveDestination.exportUri }] : [],
        });
      }
    }
    if (!out.length) throw noRecording("Aucun enregistrement disponible pour cette séance (l'enregistrement doit avoir été lancé pendant la réunion et traité par Google).");
    return out;
  }
}

module.exports = GoogleMeetService;
