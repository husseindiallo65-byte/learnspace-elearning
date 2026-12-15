const { query } = require('../../config/database');
const { normalizeRole } = require('../../config/roles');
const { PLATFORMS, PLATFORM_IDS } = require('./platforms');
const settingsStore = require('./settingsStore');
const { encrypt, decrypt } = require('./secretStore');
const { VideoError, notConfigured } = require('./errors');
const BigBlueButtonService = require('./BigBlueButtonService');
const GoogleMeetService = require('./GoogleMeetService');
const JitsiService = require('./JitsiService');

const SERVICES = { bigbluebutton: BigBlueButtonService, google_meet: GoogleMeetService, jitsi: JitsiService };

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isPlatform = (p) => PLATFORM_IDS.includes(p);

// Service d'une plateforme avec ses réglages résolus. `requireEnabled` : refuse une plateforme désactivée.
async function serviceFor(platform, { requireEnabled = true } = {}) {
  if (!isPlatform(platform)) throw new VideoError(400, 'INVALID_PLATFORM', 'Plateforme de visioconférence inconnue.');
  const settings = await settingsStore.resolve(platform);
  const label = PLATFORMS[platform].label;
  if (settings.missing.length) throw notConfigured(label, settings.missing);
  if (requireEnabled && !settings.enabled) throw new VideoError(409, 'PLATFORM_DISABLED', `${label} est désactivé par l'administrateur.`);
  return { service: new SERVICES[platform](settings), settings, label };
}

// Plateformes proposées au formateur : activées ET entièrement configurées (aucune ne s'affiche « à moitié prête »).
async function listAvailable() {
  const all = await settingsStore.listPublic();
  return all.filter((p) => p.state === 'ready').map((p) => ({ platform: p.platform, label: p.label, is_default: p.is_default }));
}

async function testPlatform(platform) {
  const { service, label } = await serviceFor(platform, { requireEnabled: false });
  try {
    const message = await service.test();
    await settingsStore.recordTest(platform, true, message);
    return { ok: true, message };
  } catch (error) {
    await settingsStore.recordTest(platform, false, error.message);
    throw error;
  }
}

// ---------- Séances ----------

const readMeta = (row) => { try { return JSON.parse(decrypt(row.video_meta) || '{}'); } catch { return {}; } };

// Charge une séance + sa cohorte et détermine le rôle de l'utilisateur : modérateur (admin, formateur affecté) ou
// participant (étudiant à l'inscription confirmée). Toute autre personne : 404 (on ne révèle pas l'existence de la séance).
async function loadSession(sessionId, user) {
  const { rows: [row] } = await query(
    `SELECT x.id, x.cohort_id, x.title, x.type, to_char(x.session_date, 'YYYY-MM-DD') AS session_date,
            to_char(x.start_time, 'HH24:MI') AS start_time, to_char(x.end_time, 'HH24:MI') AS end_time,
            x.video_platform, x.video_meeting_id, x.video_status, x.video_meta, x.cancelled_at, c.name AS cohort_name, c.teacher_id,
            EXISTS (SELECT 1 FROM cohort_teachers ct WHERE ct.cohort_id = c.id AND ct.teacher_id = $2) AS co_teacher
       FROM cohort_sessions x JOIN cohorts c ON c.id = x.cohort_id WHERE x.id = $1`, [sessionId, user.id]);
  if (!row) throw new VideoError(404, 'NOT_FOUND', 'Séance introuvable.');
  const role = normalizeRole(user.role);
  let access = null;
  if (role === 'admin') access = 'moderator';
  else if (role === 'teacher' && (row.teacher_id === user.id || row.co_teacher)) access = 'moderator';
  else if (role === 'student') {
    const { rowCount } = await query("SELECT 1 FROM cohort_students WHERE cohort_id = $1 AND student_id = $2 AND status = 'confirmee'", [row.cohort_id, user.id]);
    if (rowCount) access = 'participant';
  }
  if (!access) throw new VideoError(404, 'NOT_FOUND', 'Séance introuvable.');
  const { rows: [u] } = await query('SELECT id, name, email FROM users WHERE id = $1', [user.id]);
  return { row, meta: readMeta(row), access, user: u || { id: user.id, name: user.name, email: user.email } };
}

const requireModerator = (ctx) => {
  if (ctx.access !== 'moderator') throw new VideoError(403, 'FORBIDDEN', 'Accès refusé. Privilèges insuffisants.');
};
const requireMeeting = (ctx) => {
  if (!ctx.row.video_platform || !ctx.row.video_meeting_id) {
    throw new VideoError(404, 'NO_MEETING', "Aucune réunion automatique n'est associée à cette séance.");
  }
};

const durationMinutes = (row) => {
  if (!row.start_time || !row.end_time) return 0;
  const [h1, m1] = row.start_time.split(':').map(Number);
  const [h2, m2] = row.end_time.split(':').map(Number);
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
};
const bbbMeetingId = (row) => `learnspace-session-${row.id}`;

const saveMeeting = (sessionId, { platform, externalId, meta, status }) => query(
  `UPDATE cohort_sessions SET video_platform = $2, video_meeting_id = $3, video_meta = $4, video_status = $5, video_synced_at = NOW() WHERE id = $1`,
  [sessionId, platform, externalId, encrypt(JSON.stringify(meta || {})), status]);
const setStatus = (sessionId, status) => query('UPDATE cohort_sessions SET video_status = $2, video_synced_at = NOW() WHERE id = $1', [sessionId, status]);

// Création de la réunion chez la plateforme pour une séance qui vient d'être enregistrée.
// Lève une erreur claire si l'API échoue : l'appelant ne doit alors PAS déclarer la séance créée.
async function provision(sessionRow, platform) {
  const { service, label } = await serviceFor(platform);
  const result = await service.createMeeting({
    sessionId: sessionRow.id, meetingId: bbbMeetingId(sessionRow), title: sessionRow.title,
    durationMinutes: durationMinutes(sessionRow), welcome: `Bienvenue à la séance « ${sessionRow.title} »`,
  });
  if (!result?.externalId) throw new VideoError(502, 'CREATE_FAILED', `La création de la réunion a échoué sur ${label}.`);
  await saveMeeting(sessionRow.id, { platform, externalId: result.externalId, meta: result.meta, status: 'scheduled' });
  return { platform, meeting_id: result.externalId };
}

// Associe une réunion automatique à une séance existante (formateur ou admin).
async function createForExisting(sessionId, platform, user) {
  const ctx = await loadSession(sessionId, user);
  requireModerator(ctx);
  if (ctx.row.video_meeting_id) throw new VideoError(409, 'ALREADY_EXISTS', 'Une réunion existe déjà pour cette séance.');
  return provision({ ...ctx.row, id: sessionId }, platform);
}

function publicInfo(ctx) {
  const { row } = ctx;
  return {
    session_id: row.id, title: row.title, cohort_id: row.cohort_id, cohort_name: row.cohort_name,
    session_date: row.session_date, start_time: row.start_time, end_time: row.end_time,
    platform: row.video_platform, platform_label: row.video_platform ? PLATFORMS[row.video_platform]?.label : null,
    meeting_id: ctx.access === 'moderator' ? row.video_meeting_id : undefined,
    status: row.video_status, has_meeting: Boolean(row.video_meeting_id), role: ctx.access,
  };
}

async function info(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  return publicInfo(ctx);
}

// Garde-fous d'accès pour un étudiant : séance terminée ou date différente d'aujourd'hui = refus explicite.
function assertParticipantWindow(ctx) {
  if (ctx.access !== 'participant') return;
  if (ctx.row.video_status === 'ended') throw new VideoError(409, 'MEETING_UNAVAILABLE', 'Cette séance est terminée.');
  const today = todayIso();
  if (ctx.row.session_date > today) throw new VideoError(409, 'TOO_EARLY', `La séance n'a pas encore lieu (prévue le ${ctx.row.session_date}).`);
  if (ctx.row.session_date < today) throw new VideoError(409, 'MEETING_UNAVAILABLE', 'Cette séance est passée.');
}

// Lien de connexion PERSONNEL, vérifié (identité JWT + inscription/affectation) et limité à cette séance.
async function joinLink(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  if (ctx.row.cancelled_at) throw new VideoError(409, 'MEETING_UNAVAILABLE', 'Cette séance a été annulée.');
  requireMeeting(ctx);
  assertParticipantWindow(ctx);
  const { service, label } = await serviceFor(ctx.row.video_platform);
  const moderator = ctx.access === 'moderator';
  const meetingId = ctx.row.video_meeting_id;
  let meta = ctx.meta;

  if (ctx.row.video_platform === 'bigbluebutton') {
    if (moderator) {
      // BBB supprime une réunion vide au bout d'un délai : on la (re)crée à l'ouverture (idempotent, mêmes mots de passe).
      const created = await service.createMeeting({ meetingId, title: ctx.row.title, durationMinutes: durationMinutes(ctx.row), welcome: `Bienvenue à la séance « ${ctx.row.title} »`, meta });
      meta = { ...meta, ...created.meta };
      await saveMeeting(sessionId, { platform: 'bigbluebutton', externalId: meetingId, meta, status: 'live' });
    } else if (!(await service.isRunning(meetingId))) {
      throw new VideoError(409, 'NOT_STARTED', "Le formateur n'a pas encore démarré la séance. Réessaie dans un instant.");
    }
  } else if (moderator && ctx.row.video_status !== 'live') {
    await setStatus(sessionId, 'live');
  }

  const url = await service.joinUrl({ meetingId, meta, user: ctx.user, moderator });
  if (!url) throw new VideoError(502, 'LINK_FAILED', `Le lien de connexion ne peut pas être généré (${label}).`);
  return { url, role: ctx.access, platform: ctx.row.video_platform };
}

async function start(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  requireModerator(ctx);
  requireMeeting(ctx);
  const link = await joinLink(sessionId, user); // (re)crée la réunion si nécessaire, passe le statut à « live »
  return { ...link, status: 'live' };
}

async function end(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  requireModerator(ctx);
  requireMeeting(ctx);
  const platform = ctx.row.video_platform;
  const { service } = await serviceFor(platform, { requireEnabled: false });
  let note = null;
  if (platform === 'bigbluebutton') {
    try { await service.end({ meetingId: ctx.row.video_meeting_id, meta: ctx.meta }); }
    catch (e) { if (e.videoCode !== 'MEETING_UNAVAILABLE') throw e; /* déjà terminée côté BBB */ }
  } else if (platform === 'google_meet') {
    await service.end(ctx.row.video_meeting_id);
  } else {
    note = "Jitsi n'a pas d'API de fin de réunion : la séance est clôturée dans LearnSpace (plus de nouveaux liens) ; les personnes déjà connectées restent dans la salle.";
  }
  await setStatus(sessionId, 'ended');
  return { status: 'ended', note };
}

async function recordings(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  requireMeeting(ctx);
  const { service } = await serviceFor(ctx.row.video_platform, { requireEnabled: false });
  return { recordings: await service.recordings(ctx.row.video_meeting_id) };
}

async function sync(sessionId, user) {
  const ctx = await loadSession(sessionId, user);
  requireModerator(ctx);
  requireMeeting(ctx);
  const platform = ctx.row.video_platform;
  const { service } = await serviceFor(platform, { requireEnabled: false });
  if (platform === 'jitsi') throw new VideoError(501, 'SYNC_UNAVAILABLE', "Jitsi Meet n'expose pas l'état des réunions : synchronisation impossible.");
  const live = platform === 'bigbluebutton' ? await service.isRunning(ctx.row.video_meeting_id) : (await service.info(ctx.row.video_meeting_id)).live;
  let status = ctx.row.video_status;
  if (live) status = 'live';
  else if (status === 'live') {
    // Plus personne dans la salle : « terminée » seulement si la plateforme ne connaît plus la réunion (BBB) / plus de conférence active (Meet).
    status = platform === 'bigbluebutton' && (await service.exists(ctx.row.video_meeting_id)) ? 'scheduled' : 'ended';
  }
  if (status !== ctx.row.video_status) await setStatus(sessionId, status); else await query('UPDATE cohort_sessions SET video_synced_at = NOW() WHERE id = $1', [sessionId]);
  return { status, live };
}

module.exports = {
  isPlatform, serviceFor, listAvailable, testPlatform, provision, createForExisting,
  info, joinLink, start, end, recordings, sync,
};
