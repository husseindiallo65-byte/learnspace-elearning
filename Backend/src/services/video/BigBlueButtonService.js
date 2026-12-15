const crypto = require('crypto');
const { XMLParser } = require('fast-xml-parser');
const { httpRequest } = require('./http');
const { notConfigured, authFailed, createFailed, linkFailed, unavailable, noRecording, VideoError } = require('./errors');

const LABEL = 'BigBlueButton';
const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true });
const asArray = (v) => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);

// API officielle BigBlueButton : <serveur>/api/<appel>?<paramètres>&checksum=<hash(appel + paramètres + secret)>.
class BigBlueButtonService {
  constructor(settings) {
    this.settings = settings;
    const url = String(settings.config.url || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
    this.base = url;
    this.secret = settings.secrets.secret;
    const algo = String(settings.config.checksum_algorithm || 'sha256').toLowerCase().replace('-', '');
    this.algo = ['sha1', 'sha256', 'sha384', 'sha512'].includes(algo) ? algo : 'sha256';
  }

  ensureConfigured() {
    if (!this.base || !this.secret) throw notConfigured(LABEL, this.settings.missing);
  }

  signedUrl(call, params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    const checksum = crypto.createHash(this.algo).update(call + qs + this.secret).digest('hex');
    return `${this.base}/api/${call}?${qs}${qs ? '&' : ''}checksum=${checksum}`;
  }

  // Appelle l'API et renvoie le noeud <response> ; lève une VideoError claire selon returncode / messageKey.
  async call(call, params, onFail = createFailed) {
    this.ensureConfigured();
    let res;
    try { res = await httpRequest(this.signedUrl(call, params)); } catch (e) { throw onFail(LABEL, e.message); }
    const body = await res.text();
    let response;
    try { response = parser.parse(body).response; } catch { response = null; }
    if (!response) throw onFail(LABEL, `réponse illisible (HTTP ${res.status})`);
    if (response.returncode !== 'SUCCESS') {
      const key = response.messageKey || '';
      if (key === 'checksumError') throw authFailed(LABEL, 'checksum refusé — vérifie le secret et l\'algorithme');
      if (key === 'notFound') throw unavailable(LABEL, 'réunion introuvable ou terminée');
      throw onFail(LABEL, response.message || key || 'erreur inconnue');
    }
    return response;
  }

  async test() {
    this.ensureConfigured();
    let res;
    try { res = await httpRequest(`${this.base}/api`); } catch (e) { throw createFailed(LABEL, e.message); }
    let version = null;
    try { version = parser.parse(await res.text()).response?.version || null; } catch { /* ignore */ }
    if (!res.ok || !version) throw createFailed(LABEL, `l'URL ne répond pas comme un serveur BigBlueButton (HTTP ${res.status})`);
    await this.call('getMeetings', {}, authFailed); // authentifié : valide le secret
    return `Connexion réussie (BigBlueButton ${version}), authentification valide.`;
  }

  // Création idempotente côté BBB (même meetingID = même réunion). Mots de passe générés par LearnSpace.
  async createMeeting({ meetingId, title, durationMinutes, welcome, logoutUrl, meta }) {
    const attendeePW = (meta && meta.attendeePW) || crypto.randomBytes(12).toString('hex');
    const moderatorPW = (meta && meta.moderatorPW) || crypto.randomBytes(12).toString('hex');
    const r = await this.call('create', {
      name: title, meetingID: meetingId, attendeePW, moderatorPW,
      record: 'true', autoStartRecording: 'false', allowStartStopRecording: 'true',
      duration: durationMinutes || 0, welcome, logoutURL: logoutUrl,
      meetingExpireIfNoUserJoinedInMinutes: 30,
    });
    return { externalId: meetingId, meta: { attendeePW: r.attendeePW || attendeePW, moderatorPW: r.moderatorPW || moderatorPW, internalMeetingID: r.internalMeetingID } };
  }

  async isRunning(meetingId) {
    const r = await this.call('isMeetingRunning', { meetingID: meetingId }, unavailable);
    return String(r.running) === 'true';
  }

  // La réunion existe-t-elle encore côté BBB (même vide) ? Une réunion terminée n'est plus connue du serveur.
  async exists(meetingId) {
    try { await this.call('getMeetingInfo', { meetingID: meetingId }, unavailable); return true; }
    catch (e) { if (e.videoCode === 'MEETING_UNAVAILABLE' && /introuvable/.test(e.message)) return false; throw e; }
  }

  joinUrl({ meetingId, meta, user, moderator }) {
    this.ensureConfigured();
    const password = moderator ? meta.moderatorPW : meta.attendeePW;
    if (!password) throw linkFailed(LABEL, 'identifiants de réunion manquants');
    return this.signedUrl('join', {
      fullName: user.name, meetingID: meetingId, password,
      role: moderator ? 'MODERATOR' : 'VIEWER', userID: `learnspace-${user.id}`, redirect: 'true',
    });
  }

  async end({ meetingId, meta }) {
    await this.call('end', { meetingID: meetingId, password: meta.moderatorPW }, unavailable);
  }

  async recordings(meetingId) {
    const r = await this.call('getRecordings', { meetingID: meetingId }, () => noRecording("Impossible de récupérer les enregistrements."));
    const list = asArray(r.recordings?.recording).map((rec) => ({
      id: rec.recordID,
      state: rec.state,
      published: String(rec.published) === 'true',
      started_at: rec.startTime && Number(rec.startTime) ? new Date(Number(rec.startTime)).toISOString() : null,
      ended_at: rec.endTime && Number(rec.endTime) ? new Date(Number(rec.endTime)).toISOString() : null,
      playback: asArray(rec.playback?.format).map((f) => ({ type: f.type, url: f.url })).filter((f) => f.url),
    }));
    if (!list.length) throw noRecording("Aucun enregistrement disponible pour cette séance (il est publié après la fin de la réunion, avec un délai de traitement).");
    return list;
  }
}

module.exports = BigBlueButtonService;
