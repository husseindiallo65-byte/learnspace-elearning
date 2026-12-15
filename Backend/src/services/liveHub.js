const { query } = require('../config/database');
const { normalizeRole } = require('../config/roles');
const { PLATFORMS } = require('./video/platforms');
const manager = require('./video/VideoConferenceManager');
const { VideoError } = require('./video/errors');
const { notifyUsers, cohortRecipients } = require('./notifications');
const files = require('./recordingFiles');

// Seules ces deux plateformes alimentent « séances en direct » et « replays ».
const LIVE_PLATFORMS = ['bigbluebutton', 'google_meet'];
const SESSIONS_STALE_MIN = 10; // un replay en attente est re-vérifié au plus toutes les 10 min
const SYNC_WINDOW_DAYS = 30;

const STATUS_SQL = `CASE WHEN x.cancelled_at IS NOT NULL THEN 'cancelled'
  WHEN x.video_status = 'ended' THEN 'ended'
  WHEN x.video_status = 'live' THEN 'live'
  WHEN x.session_date < CURRENT_DATE THEN 'ended'
  ELSE 'scheduled' END`;

// Restreint les séances visibles : étudiant = inscription CONFIRMÉE ; formateur = ses cohortes ; admin = tout.
function scope(user, params) {
  const role = normalizeRole(user.role);
  if (role === 'admin') return { role, sql: 'TRUE' };
  params.push(user.id);
  const p = `$${params.length}`;
  if (role === 'teacher') return { role, sql: `(c.teacher_id = ${p} OR EXISTS (SELECT 1 FROM cohort_teachers ct WHERE ct.cohort_id = c.id AND ct.teacher_id = ${p}))` };
  if (role === 'student') return { role, sql: `EXISTS (SELECT 1 FROM cohort_students cs WHERE cs.cohort_id = c.id AND cs.student_id = ${p} AND cs.status = 'confirmee')` };
  return { role, sql: 'FALSE' };
}

const recordingStatus = (r) => {
  if (r.published_count > 0) return 'available';
  if (r.recordings_count > 0) return 'processing';
  if (r.recordings_error) return 'error';
  if (r.status === 'ended' && r.recordings_synced_at) return 'none';
  return 'pending';
};

const durationMinutes = (s, e) => {
  if (!s || !e) return null;
  const [h1, m1] = s.split(':').map(Number); const [h2, m2] = e.split(':').map(Number);
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
};

async function listSessions(user, filters = {}) {
  const params = [];
  const sc = scope(user, params);
  const all = filters.all && sc.role !== 'student';
  const where = all ? [sc.sql] : [sc.sql, `x.video_platform = ANY($${params.push(LIVE_PLATFORMS)}::text[])`, 'x.video_meeting_id IS NOT NULL'];
  if (!all && LIVE_PLATFORMS.includes(filters.platform)) where.push(`x.video_platform = $${params.push(filters.platform)}`);
  if (/^\d+$/.test(String(filters.cohort_id || ''))) where.push(`x.cohort_id = $${params.push(Number(filters.cohort_id))}`);
  const { rows } = await query(
    `SELECT * FROM (
       SELECT x.id, x.title, x.description, x.cohort_id, c.name AS cohort_name, c.course_title, c.course_key, c.cover_url,
              tu.name AS teacher_name, to_char(x.session_date, 'YYYY-MM-DD') AS session_date,
              to_char(x.start_time, 'HH24:MI') AS start_time, to_char(x.end_time, 'HH24:MI') AS end_time,
              x.video_platform AS platform, (x.video_url IS NOT NULL AND x.video_url <> '') AS has_link, ${STATUS_SQL} AS status, x.recordings_synced_at, x.recordings_error,
              (SELECT COUNT(*)::int FROM session_recordings r WHERE r.session_id = x.id) AS recordings_count,
              (SELECT COUNT(*)::int FROM session_recordings r WHERE r.session_id = x.id AND r.published) AS published_count
         FROM cohort_sessions x JOIN cohorts c ON c.id = x.cohort_id LEFT JOIN users tu ON tu.id = c.teacher_id
        WHERE ${where.join(' AND ')}
     ) s ${['scheduled', 'live', 'ended', 'cancelled'].includes(filters.status) ? `WHERE s.status = $${params.push(filters.status)}` : ''}
     ORDER BY s.session_date DESC, s.start_time DESC NULLS LAST LIMIT 500`, params);
  const today = new Date().toISOString().slice(0, 10);
  return rows.map((r) => {
    const staff = sc.role !== 'student';
    const canJoin = r.status === 'live' || (r.status === 'scheduled' && (staff || r.session_date === today));
    const out = {
      id: r.id, title: r.title, description: r.description, cohort_id: r.cohort_id, cohort_name: r.cohort_name,
      course_title: r.course_title, cover_url: r.cover_url, teacher_name: r.teacher_name, session_date: r.session_date,
      start_time: r.start_time, end_time: r.end_time, duration_minutes: durationMinutes(r.start_time, r.end_time),
      platform: r.platform, platform_label: PLATFORMS[r.platform]?.label || (r.has_link ? 'Lien externe' : 'Sans visioconférence'), status: r.status, can_join: canJoin && LIVE_PLATFORMS.includes(r.platform),
      replay_count: r.published_count,
    };
    if (staff) { out.recording_status = recordingStatus(r); out.recordings_error = r.recordings_error; out.recordings_synced_at = r.recordings_synced_at; out.can_manage = true; }
    return out;
  });
}

// ---------- Synchronisation des enregistrements (API officielles BigBlueButton / Google Meet) ----------

const syncing = new Set();

async function syncRecordings(sessionId) {
  if (syncing.has(sessionId)) return { skipped: true };
  syncing.add(sessionId);
  try {
    const { rows: [s] } = await query(
      `SELECT x.id, x.title, x.cohort_id, x.video_platform, x.video_meeting_id FROM cohort_sessions x
        WHERE x.id = $1 AND x.cancelled_at IS NULL AND x.video_platform = ANY($2::text[]) AND x.video_meeting_id IS NOT NULL`, [sessionId, LIVE_PLATFORMS]);
    if (!s) return { skipped: true };
    let list = [];
    let error = null;
    try {
      const { service } = await manager.serviceFor(s.video_platform, { requireEnabled: false });
      list = await service.recordings(s.video_meeting_id);
    } catch (e) {
      if (!(e instanceof VideoError) || e.videoCode !== 'RECORDING_UNAVAILABLE') error = e instanceof VideoError ? e.message : 'Erreur de synchronisation.';
      else if (/Impossible de/.test(e.message)) error = e.message; // échec réseau/API, pas simplement « aucun enregistrement »
    }
    let newlyPublished = 0;
    if (!error) {
      for (const r of list) {
        const duration = r.started_at && r.ended_at ? Math.max(0, Math.round((new Date(r.ended_at) - new Date(r.started_at)) / 1000)) : null;
        const { rows: [row] } = await query(
          `INSERT INTO session_recordings (session_id, platform, external_id, state, published, started_at, ended_at, duration_seconds, playback)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (session_id, external_id) DO UPDATE SET state = EXCLUDED.state, published = EXCLUDED.published,
             started_at = EXCLUDED.started_at, ended_at = EXCLUDED.ended_at, duration_seconds = EXCLUDED.duration_seconds,
             playback = EXCLUDED.playback, updated_at = NOW()
           RETURNING id, published, notified_at`,
          [s.id, s.video_platform, String(r.id).slice(0, 255), r.state || null, Boolean(r.published), r.started_at, r.ended_at, duration, JSON.stringify(r.playback || [])]);
        if (row.published && !row.notified_at) {
          await query('UPDATE session_recordings SET notified_at = NOW() WHERE id = $1', [row.id]);
          newlyPublished += 1;
        }
      }
      if (newlyPublished) {
        await notifyUsers(await cohortRecipients(s.cohort_id, { students: true, teachers: true }), {
          type: 'replay', title: 'Nouveau replay disponible', body: `Le replay de la séance « ${s.title} » est disponible.`,
          link: '/dashboard/student/replays', sessionId: s.id });
      }
    }
    await query('UPDATE cohort_sessions SET recordings_synced_at = NOW(), recordings_error = $2 WHERE id = $1', [s.id, error]);
    return { count: list.length, newlyPublished, error };
  } finally { syncing.delete(sessionId); }
}

// Séances dont les enregistrements doivent être (re)vérifiés : terminées ou passées, sans replay publié, vérifiées il y a > 10 min.
async function dueSessionIds({ limit = 5, ids = null } = {}) {
  const { rows } = await query(
    `SELECT x.id FROM cohort_sessions x
      WHERE x.cancelled_at IS NULL AND x.video_platform = ANY($1::text[]) AND x.video_meeting_id IS NOT NULL
        AND (x.video_status IN ('live', 'ended') OR x.session_date < CURRENT_DATE)
        AND x.session_date >= CURRENT_DATE - $2::int
        AND ($3::int[] IS NULL OR x.id = ANY($3::int[]))
        AND NOT EXISTS (SELECT 1 FROM session_recordings r WHERE r.session_id = x.id AND r.published)
        AND (x.recordings_synced_at IS NULL OR x.recordings_synced_at < NOW() - make_interval(mins => $4))
      ORDER BY x.session_date DESC LIMIT $5`, [LIVE_PLATFORMS, SYNC_WINDOW_DAYS, ids, SESSIONS_STALE_MIN, limit]);
  return rows.map((r) => r.id);
}

async function syncDue(opts) {
  const ids = await dueSessionIds(opts);
  await Promise.allSettled(ids.map((id) => syncRecordings(id)));
  return ids.length;
}

// ---------- Replays ----------

async function listReplays(user) {
  // Vérification paresseuse (plafonnée) : un replay publié depuis peu apparaît sans attendre la tâche de fond.
  const visible = await listSessions(user);
  const ids = visible.filter((s) => s.status === 'ended' || s.status === 'live').map((s) => s.id);
  if (ids.length) await Promise.race([syncDue({ ids, limit: 3 }), new Promise((r) => setTimeout(r, 6000))]).catch(() => {});
  const params = [];
  const sc = scope(user, params);
  const staff = sc.role !== 'student';
  const { rows } = await query(
    `SELECT r.id, r.session_id, r.platform, r.source, r.state, r.published, r.started_at, r.duration_seconds,
            COALESCE(r.title, x.title) AS title, to_char(x.session_date, 'YYYY-MM-DD') AS session_date, x.cohort_id, c.name AS cohort_name,
            c.course_title, c.cover_url, tu.name AS teacher_name, c.teacher_id
       FROM session_recordings r JOIN cohort_sessions x ON x.id = r.session_id JOIN cohorts c ON c.id = x.cohort_id
       LEFT JOIN users tu ON tu.id = c.teacher_id
      WHERE ${sc.sql} AND x.cancelled_at IS NULL ${staff ? '' : 'AND r.published'}
      ORDER BY x.session_date DESC, r.started_at DESC NULLS LAST LIMIT 500`, params);
  return rows.map((r) => ({
    id: r.id, session_id: r.session_id, title: r.title, session_date: r.session_date, cohort_id: r.cohort_id,
    cohort_name: r.cohort_name, course_title: r.course_title, cover_url: r.cover_url, teacher_name: r.teacher_name,
    platform: r.platform, source: r.source, platform_label: r.source === 'upload' ? 'Import manuel' : (PLATFORMS[r.platform]?.label || r.platform), duration_seconds: r.duration_seconds,
    published: r.published, state: r.state,
  }));
}

// Lien de lecture : autorisation revérifiée à CHAQUE appel ; le lien du fournisseur n'est jamais stocké côté client ni listé.
async function playbackFor(user, recordingId) {
  const params = [recordingId];
  const sc = scope(user, params);
  const { rows: [r] } = await query(
    `SELECT r.id, r.platform, r.source, r.published, r.playback, COALESCE(r.title, x.title) AS title, c.name AS cohort_name
       FROM session_recordings r JOIN cohort_sessions x ON x.id = r.session_id JOIN cohorts c ON c.id = x.cohort_id
      WHERE r.id = $1 AND x.cancelled_at IS NULL AND ${sc.sql}`, params);
  if (!r) throw new VideoError(404, 'NOT_FOUND', 'Enregistrement introuvable.');
  if (r.source === 'upload') {
    return { type: 'file', path: `/api/live/recordings/${r.id}/file?t=${files.signStreamToken(r.id, user.id)}`, platform: 'upload', title: r.title, cohort_name: r.cohort_name, embeddable: false };
  }
  if (!r.published) throw new VideoError(409, 'RECORDING_PROCESSING', "Cet enregistrement est encore en cours de traitement.");
  const formats = (r.playback || []).filter((f) => /^https?:\/\//i.test(f.url || ''));
  if (!formats.length) throw new VideoError(404, 'RECORDING_UNAVAILABLE', "Aucun lien de lecture n'est disponible pour cet enregistrement.");
  const pick = formats.find((f) => f.type === 'presentation') || formats[0];
  return { url: pick.url, platform: r.platform, title: r.title, cohort_name: r.cohort_name, embeddable: r.platform === 'bigbluebutton' && /^https:/i.test(pick.url) };
}

// ---------- Enregistrements importés à la main ----------

// Séance que l'utilisateur peut gérer (administrateur, ou formateur de la cohorte). Sinon 404 : on ne révèle rien.
async function manageableSession(user, sessionId) {
  if (normalizeRole(user.role) === 'student') throw new VideoError(403, 'FORBIDDEN', 'Accès refusé. Privilèges insuffisants.');
  const params = [sessionId];
  const sc = scope(user, params);
  const { rows: [x] } = await query(
    `SELECT x.id, x.title, x.cohort_id, x.cancelled_at FROM cohort_sessions x JOIN cohorts c ON c.id = x.cohort_id WHERE x.id = $1 AND ${sc.sql}`, params);
  if (!x) throw new VideoError(404, 'NOT_FOUND', 'Séance introuvable.');
  return x;
}

async function addUpload(user, sessionId, stored, { title, durationSeconds }) {
  const s = await manageableSession(user, sessionId);
  const dur = Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds < 86400 ? Math.round(durationSeconds) : null;
  const { rows: [r] } = await query(
    `INSERT INTO session_recordings (session_id, platform, external_id, state, published, source, title, file_name, original_name, mime, size_bytes, uploaded_by, duration_seconds, playback, notified_at, started_at)
     VALUES ($1,'upload',$2,'uploaded',true,'upload',$3,$4,$5,$6,$7,$8,$9,'[]'::jsonb,NOW(), NOW()) RETURNING id`,
    [s.id, `upload-${stored.file_name}`, title || null, stored.file_name, stored.original, stored.mime, stored.size, user.id, dur]);
  await notifyUsers(await cohortRecipients(s.cohort_id, { students: true, teachers: true }), {
    type: 'replay', title: 'Nouveau replay disponible', body: `Le replay de la séance « ${s.title} » est disponible.`, link: '/dashboard/student/replays', sessionId: s.id });
  return { id: r.id };
}

async function deleteUpload(user, recordingId) {
  const { rows: [r] } = await query("SELECT id, session_id, file_name FROM session_recordings WHERE id = $1 AND source = 'upload'", [recordingId]);
  if (!r) throw new VideoError(404, 'NOT_FOUND', 'Enregistrement introuvable.');
  await manageableSession(user, r.session_id);
  await query('DELETE FROM session_recordings WHERE id = $1', [r.id]);
  files.removeFile(r.file_name);
}

// Lecture : jeton court + autorisation revérifiée en base (rôle et inscription actuels de l'utilisateur).
async function fileForStream(token) {
  const claims = files.verifyStreamToken(token);
  if (!claims) throw new VideoError(401, 'INVALID_TOKEN', 'Lien de lecture expiré. Relance la lecture depuis la page des replays.');
  const { rows: [u] } = await query('SELECT id, role FROM users WHERE id = $1', [claims.uid]);
  if (!u) throw new VideoError(401, 'INVALID_TOKEN', 'Lien de lecture expiré.');
  const params = [claims.rid];
  const sc = scope(u, params);
  const { rows: [r] } = await query(
    `SELECT r.file_name, r.mime, r.size_bytes FROM session_recordings r JOIN cohort_sessions x ON x.id = r.session_id JOIN cohorts c ON c.id = x.cohort_id
      WHERE r.id = $1 AND r.source = 'upload' AND r.published AND x.cancelled_at IS NULL AND ${sc.sql}`, params);
  if (!r) throw new VideoError(404, 'NOT_FOUND', 'Enregistrement introuvable.');
  return r;
}

// ---------- Rappels et tâches de fond ----------

async function sendReminders() {
  const { rows } = await query(
    `SELECT x.id, x.title, x.cohort_id, to_char(x.start_time, 'HH24:MI') AS start_time FROM cohort_sessions x
      WHERE x.cancelled_at IS NULL AND x.reminder_sent_at IS NULL AND x.video_platform = ANY($1::text[]) AND x.video_status <> 'ended'
        AND x.start_time IS NOT NULL AND (x.session_date + x.start_time) BETWEEN LOCALTIMESTAMP AND LOCALTIMESTAMP + INTERVAL '30 minutes'`, [LIVE_PLATFORMS]);
  for (const s of rows) {
    const { rowCount } = await query('UPDATE cohort_sessions SET reminder_sent_at = NOW() WHERE id = $1 AND reminder_sent_at IS NULL', [s.id]);
    if (!rowCount) continue;
    await notifyUsers(await cohortRecipients(s.cohort_id, { students: true, teachers: true }), {
      type: 'reminder', title: 'Séance bientôt', body: `« ${s.title} » commence à ${s.start_time}.`, link: '/dashboard/student/seances', sessionId: s.id });
  }
  return rows.length;
}

let timer = null;
function startBackgroundJobs(log = console) {
  if (timer || process.env.NODE_ENV === 'test') return;
  const tick = async () => {
    try {
      await sendReminders();
      await syncDue({ limit: 5 });
      const refs = new Set((await query("SELECT file_name FROM session_recordings WHERE source = 'upload'")).rows.map((r) => r.file_name));
      await files.sweepOrphans(refs);
    } catch (e) { log.error?.({ err: e }, 'tâches séances vidéo'); }
  };
  timer = setInterval(tick, 5 * 60 * 1000);
  timer.unref();
  setTimeout(tick, 20 * 1000).unref();
}

module.exports = { assertCanManage: manageableSession, addUpload, deleteUpload, fileForStream, LIVE_PLATFORMS, listSessions, listReplays, playbackFor, syncRecordings, syncDue, sendReminders, startBackgroundJobs };
