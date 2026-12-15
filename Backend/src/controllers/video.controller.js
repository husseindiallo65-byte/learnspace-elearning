const jwt = require('jsonwebtoken');
const { PLATFORM_IDS } = require('../services/video/platforms');
const settingsStore = require('../services/video/settingsStore');
const manager = require('../services/video/VideoConferenceManager');
const GoogleMeetService = require('../services/video/GoogleMeetService');
const { VideoError } = require('../services/video/errors');

const STATE_SECRET = () => process.env.JWT_SECRET || 'super_secret_learnspace_jwt_key_2026_secure';
const FRONTEND_URL = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

const fail = (reply, error, label) => {
  if (error instanceof VideoError) return reply.code(error.status).send({ error: error.message, code: error.videoCode });
  console.error(label, error);
  return reply.code(500).send({ error: 'Erreur serveur. Réessaie dans un instant.' });
};
const sessionId = (req) => {
  const id = Number(req.params.sessionId);
  if (!Number.isInteger(id) || id <= 0) throw new VideoError(400, 'INVALID_ID', 'Identifiant de séance invalide.');
  return id;
};
const platformParam = (req) => {
  if (!manager.isPlatform(req.params.platform)) throw new VideoError(404, 'INVALID_PLATFORM', 'Plateforme de visioconférence inconnue.');
  return req.params.platform;
};
const wrap = (label, fn) => async (req, reply) => {
  try { return reply.send(await fn(req)); } catch (error) { return fail(reply, error, label); }
};

// ---------- Administration des plateformes (admin) ----------

const getSettings = wrap('video settings:', async () => ({ platforms: await settingsStore.listPublic() }));

const updateSettings = wrap('video update settings:', async (req) => {
  const platform = platformParam(req);
  const { enabled, config, secrets } = req.body || {};
  await settingsStore.save(platform, { enabled, config, secrets }, req.user.id);
  const pub = (await settingsStore.listPublic()).find((p) => p.platform === platform);
  // On ne peut pas activer une plateforme incomplète : « Configuration requise » d'abord.
  if (pub.enabled && pub.state === 'config_required') {
    await settingsStore.save(platform, { enabled: false }, req.user.id);
    throw new VideoError(409, 'CONFIG_REQUIRED', `Configuration requise : impossible d'activer ${pub.label} (manquant : ${pub.missing.join(', ')}).`);
  }
  return { platform: (await settingsStore.listPublic()).find((p) => p.platform === platform) };
});

const setDefault = wrap('video default:', async (req) => {
  const platform = req.body?.platform;
  if (!manager.isPlatform(platform)) throw new VideoError(400, 'INVALID_PLATFORM', 'Plateforme de visioconférence inconnue.');
  const pub = (await settingsStore.listPublic()).find((p) => p.platform === platform);
  if (pub.state !== 'ready') throw new VideoError(409, 'CONFIG_REQUIRED', `${pub.label} doit être configuré et activé pour devenir la plateforme par défaut.`);
  await settingsStore.setDefault(platform);
  return { ok: true };
});

const testConnection = wrap('video test:', async (req) => manager.testPlatform(platformParam(req)));

// Google : l'administrateur est envoyé chez Google ; `state` est un JWT court qui lie le retour à son compte.
const googleAuthUrl = wrap('google auth url:', async (req) => {
  const settings = await settingsStore.resolve('google_meet');
  const service = new GoogleMeetService(settings);
  const state = jwt.sign({ purpose: 'google-meet-oauth', uid: req.user.id }, STATE_SECRET(), { expiresIn: '10m' });
  return { url: service.authUrl(state) };
});

const googleCallback = async (req, reply) => {
  const back = (ok, message) => reply.redirect(`${FRONTEND_URL()}/admin/settings/video?google=${ok ? 'ok' : 'error'}&message=${encodeURIComponent(message)}`);
  try {
    const { code, state, error } = req.query || {};
    if (error) return back(false, `Google a refusé l'autorisation (${error}).`);
    let payload;
    try { payload = jwt.verify(String(state || ''), STATE_SECRET()); } catch { payload = null; }
    if (!payload || payload.purpose !== 'google-meet-oauth') return back(false, 'Requête de connexion invalide ou expirée. Relance la connexion.');
    if (!code) return back(false, "Google n'a pas renvoyé de code d'autorisation.");
    const service = new GoogleMeetService(await settingsStore.resolve('google_meet'));
    const { refreshToken, email } = await service.exchangeCode(String(code));
    await settingsStore.setSecret('google_meet', 'refresh_token', refreshToken, payload.uid);
    return back(true, email ? `Compte Google connecté : ${email}.` : 'Compte Google connecté.');
  } catch (error) {
    if (!(error instanceof VideoError)) console.error('google callback:', error);
    return back(false, error instanceof VideoError ? error.message : 'Erreur serveur pendant la connexion à Google.');
  }
};

const googleDisconnect = wrap('google disconnect:', async (req) => {
  await settingsStore.setSecret('google_meet', 'refresh_token', null, req.user.id);
  return { ok: true };
});

// ---------- Réunions ----------

const available = wrap('video available:', async () => {
  const platforms = await manager.listAvailable();
  return { platforms, default: platforms.find((p) => p.is_default)?.platform || platforms[0]?.platform || null };
});

const createMeeting = wrap('video create meeting:', async (req) => {
  const id = Number(req.body?.session_id);
  if (!Number.isInteger(id) || id <= 0) throw new VideoError(400, 'INVALID_ID', 'Identifiant de séance invalide.');
  return manager.createForExisting(id, req.body?.platform, req.user);
});
const getMeeting = wrap('video info:', async (req) => manager.info(sessionId(req), req.user));
const joinLink = wrap('video join:', async (req) => manager.joinLink(sessionId(req), req.user));
const startMeeting = wrap('video start:', async (req) => manager.start(sessionId(req), req.user));
const endMeeting = wrap('video end:', async (req) => manager.end(sessionId(req), req.user));
const getRecordings = wrap('video recordings:', async (req) => manager.recordings(sessionId(req), req.user));
const syncMeeting = wrap('video sync:', async (req) => manager.sync(sessionId(req), req.user));

module.exports = {
  PLATFORM_IDS, getSettings, updateSettings, setDefault, testConnection, googleAuthUrl, googleCallback, googleDisconnect,
  available, createMeeting, getMeeting, joinLink, startMeeting, endMeeting, getRecordings, syncMeeting,
};
