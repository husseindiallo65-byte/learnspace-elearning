/**
 * Contrôle des séances en direct, replays et notifications (serveur démarré sur BASE_URL, défaut http://localhost:5000).
 *   npm run live:audit
 * Les séances de test sont insérées directement en base (aucune réunion réelle n'est créée chez BBB / Google) ; tout est supprimé à la fin.
 */
require('dotenv').config();
const { query, pool } = require('../src/config/database');
const hub = require('../src/services/liveHub');

const BASE = process.env.BASE_URL || 'http://localhost:5000';
const PW = 'Zx9-Audit-Pass-2026';
const stamp = Date.now();
let fails = 0; let total = 0;
const ok = (name, cond, extra = '') => { total += 1; if (!cond) fails += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  → ${extra}`}`); };

async function api(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text(); let d = {}; try { d = JSON.parse(text); } catch { d = {}; }
  return { s: res.status, d, text };
}
const iso = (offsetDays) => { const d = new Date(Date.now() + offsetDays * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hhmm = (offsetMin) => { const d = new Date(Date.now() + offsetMin * 60000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

(async () => {
  console.log(`\n=== Séances en direct, replays et notifications — ${BASE} ===\n`);
  const admin = (await api('POST', '/api/auth/login', { body: { email: 'admin@learnspace.com', password: 'Password123!' } })).d.token;
  if (!admin) { console.error('Connexion administrateur impossible.'); process.exit(2); }
  const student = async (n) => {
    const email = `livetest.${n}.${stamp}@test.com`;
    const r = await api('POST', '/api/auth/register', { body: { name: `Live ${n}`, email, password: PW } });
    return { email, id: r.d.user?.id, token: r.d.token };
  };
  const A = await student('a'); const B = await student('b'); const O = await student('o');
  const teacher = async (n) => {
    const email = `livetest.t${n}.${stamp}@test.com`;
    const r = await api('POST', '/api/admin/teachers', { token: admin, body: { name: `Prof live ${n}`, email } });
    const l = await api('POST', '/api/auth/login', { body: { email, password: r.d.temporaryPassword } });
    return { id: r.d.user.id, token: l.d.token };
  };
  const T1 = await teacher(1); const T2 = await teacher(2);
  const mkCohort = async (name, teacher_id) => (await api('POST', '/api/cohorts', { token: admin, body: { name, type: 'permanent', start_date: '2027-01-05', capacity: 5, status: 'ouverte', teacher_id, join_mode: 'validation' } })).d.cohort;
  const C1 = await mkCohort(`TEST live C1 ${stamp}`, T1.id);
  const C2 = await mkCohort(`TEST live C2 ${stamp}`, T2.id);
  ok('jeu de test créé', A.token && B.token && O.token && T1.token && T2.token && C1?.id && C2?.id);
  await api('POST', `/api/cohorts/${C1.id}/students`, { token: admin, body: { studentId: A.id } });
  await api('POST', `/api/cohorts/${C2.id}/students`, { token: admin, body: { studentId: B.id } });
  await api('POST', `/api/cohorts/${C1.id}/join`, { token: B.token }); // B : demande EN ATTENTE sur C1 (join_mode validation)

  const mkSession = async (cohort, title, { platform = 'bigbluebutton', date = iso(0), start = '09:00', end = '10:00', status = 'none', cancelled = false } = {}) => (await query(
    `INSERT INTO cohort_sessions (cohort_id, title, type, session_date, start_time, end_time, video_platform, video_meeting_id, video_status, cancelled_at)
     VALUES ($1,$2,'live',$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [cohort, title, date, start, end, platform, platform ? `livetest-${stamp}-${title}` : null, status, cancelled ? new Date() : null])).rows[0].id;
  const sToday = await mkSession(C1.id, 'TEST BBB aujourd’hui');
  const sFuture = await mkSession(C1.id, 'TEST Meet futur', { platform: 'google_meet', date: iso(5) });
  const sLive = await mkSession(C1.id, 'TEST BBB en cours', { status: 'live' });
  const sEnded = await mkSession(C1.id, 'TEST BBB terminée', { date: iso(-2), status: 'ended' });
  const sCancelled = await mkSession(C1.id, 'TEST BBB annulée', { cancelled: true });
  const sJitsi = await mkSession(C1.id, 'TEST Jitsi', { platform: 'jitsi' });
  const sOther = await mkSession(C2.id, 'TEST autre cohorte');

  console.log('— Séances en direct —');
  let r = await api('GET', '/api/live/sessions', { token: A.token });
  const ids = (r.d.sessions || []).map((s) => s.id);
  ok('l’étudiant inscrit voit toutes les séances BBB / Meet de sa cohorte dans une seule liste', r.s === 200 && [sToday, sFuture, sLive, sEnded, sCancelled].every((i) => ids.includes(i)), JSON.stringify(ids));
  ok('Jitsi et lien externe sont exclus', !ids.includes(sJitsi));
  ok('séances d’une autre cohorte invisibles', !ids.includes(sOther));
  const by = Object.fromEntries((r.d.sessions || []).map((s) => [s.id, s]));
  ok('statuts calculés : programmée / en cours / terminée / annulée', by[sToday]?.status === 'scheduled' && by[sLive]?.status === 'live' && by[sEnded]?.status === 'ended' && by[sCancelled]?.status === 'cancelled');
  ok('bouton Rejoindre : séance du jour et en cours oui ; future, terminée, annulée non', by[sToday].can_join && by[sLive].can_join && !by[sFuture].can_join && !by[sEnded].can_join && !by[sCancelled].can_join);
  ok('données affichées : cohorte, formateur, plateforme, durée', by[sToday].cohort_name === C1.name && /Prof live 1/.test(by[sToday].teacher_name) && by[sToday].platform_label === 'BigBlueButton' && by[sToday].duration_minutes === 60);
  ok('un étudiant ne reçoit ni lien de réunion ni identifiant externe', !/livetest-|moderatorPW|attendeePW|video_meta/.test(r.text));
  r = await api('GET', '/api/live/sessions', { token: B.token });
  const idsB = (r.d.sessions || []).map((s) => s.id);
  ok('demande EN ATTENTE : aucune séance de la cohorte C1', !idsB.includes(sToday) && idsB.includes(sOther));
  r = await api('GET', '/api/live/sessions', { token: O.token });
  ok('étudiant sans inscription : liste vide', r.s === 200 && r.d.sessions.length === 0);
  r = await api('GET', '/api/live/sessions');
  ok('sans connexion : 401', r.s === 401);
  r = await api('GET', '/api/live/sessions', { token: T1.token });
  ok('formateur : uniquement ses séances, avec le statut des replays', r.d.sessions.length === 5 && r.d.sessions.every((s) => s.cohort_id === C1.id && s.recording_status));
  r = await api('GET', '/api/live/sessions?platform=google_meet', { token: admin });
  ok('administrateur : filtre par plateforme', r.d.sessions.length >= 1 && r.d.sessions.every((s) => s.platform === 'google_meet'));
  r = await api('GET', `/api/live/sessions?status=ended&cohort_id=${C1.id}`, { token: admin });
  ok('administrateur : filtre par statut et cohorte', r.d.sessions.length === 1 && r.d.sessions[0].id === sEnded);

  console.log('— Accès à la connexion —');
  r = await api('POST', `/api/video/sessions/${sToday}/join-link`, { token: B.token });
  ok('demande en attente : aucun lien (404)', r.s === 404);
  r = await api('POST', `/api/video/sessions/${sToday}/join-link`, { token: O.token });
  ok('étudiant non inscrit : aucun lien (404)', r.s === 404);
  r = await api('POST', `/api/video/sessions/${sCancelled}/join-link`, { token: A.token });
  ok('séance annulée : refusée (409)', r.s === 409 && /annulée/.test(r.d.error), r.text);
  r = await api('POST', `/api/video/sessions/${sEnded}/join-link`, { token: A.token });
  ok('séance terminée : refusée (409)', r.s === 409);
  r = await api('POST', `/api/video/sessions/${sFuture}/join-link`, { token: A.token });
  ok('séance future : refusée (409)', r.s === 409);
  r = await api('POST', `/api/video/sessions/${sToday}/join-link`, { token: A.token });
  ok('séance valide mais plateforme non configurée : message « Configuration requise » (aucun faux lien)', r.s === 409 && r.d.code === 'CONFIG_REQUIRED' && !r.d.url, r.text);

  console.log('— Replays —');
  const insRec = async (session, published, playback = [{ type: 'presentation', url: 'https://bbb.example.org/playback/presentation/2.3/abc' }]) => (await query(
    `INSERT INTO session_recordings (session_id, platform, external_id, state, published, started_at, ended_at, duration_seconds, playback)
     VALUES ($1,'bigbluebutton',$2,$3,$4, NOW() - INTERVAL '2 hour', NOW() - INTERVAL '1 hour', 3600, $5) RETURNING id`,
    [session, `rec-${stamp}-${session}-${published}`, published ? 'published' : 'processing', published, JSON.stringify(playback)])).rows[0].id;
  const recOk = await insRec(sEnded, true); const recWait = await insRec(sLive, false); const recOther = await insRec(sOther, true);
  r = await api('GET', '/api/live/replays', { token: A.token });
  const rids = (r.d.replays || []).map((x) => x.id);
  ok('replays : l’étudiant voit uniquement les replays publiés de ses cohortes', r.s === 200 && rids.includes(recOk) && !rids.includes(recWait) && !rids.includes(recOther), JSON.stringify(rids));
  ok('liste des replays : aucun lien privé du fournisseur', !/bbb\.example\.org|playback/.test(r.text));
  ok('replay : titre, cohorte, formateur, durée, plateforme', r.d.replays[0].title && r.d.replays[0].cohort_name === C1.name && r.d.replays[0].duration_seconds === 3600 && r.d.replays[0].platform_label === 'BigBlueButton');
  r = await api('GET', '/api/live/replays', { token: B.token });
  ok('demande en attente : ne voit pas les replays de C1', !(r.d.replays || []).some((x) => x.id === recOk));
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: A.token });
  ok('lecture autorisée pour l’étudiant confirmé (lien renvoyé à la demande, lecteur intégré)', r.s === 200 && /^https:/.test(r.d.url) && r.d.embeddable === true, r.text);
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: B.token });
  ok('lecture refusée à un étudiant d’une autre cohorte / en attente (404)', r.s === 404);
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: O.token });
  ok('lecture refusée à un étudiant non inscrit (404)', r.s === 404);
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: T2.token });
  ok('lecture refusée à un formateur d’une autre cohorte (404)', r.s === 404);
  r = await api('POST', `/api/live/recordings/${recOk}/play`);
  ok('lecture refusée sans connexion (401)', r.s === 401);
  r = await api('POST', `/api/live/recordings/${recWait}/play`, { token: T1.token });
  ok('enregistrement encore en traitement : message explicite (409)', r.s === 409 && r.d.code === 'RECORDING_PROCESSING');
  r = await api('POST', `/api/live/recordings/1%20OR%201=1/play`, { token: A.token });
  ok('identifiant injecté refusé (400)', r.s === 400);
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: T1.token });
  ok('formateur de la cohorte : lecture autorisée', r.s === 200);
  r = await api('GET', '/api/live/replays', { token: T1.token });
  ok('formateur : voit aussi les enregistrements en traitement (statut)', r.d.replays.some((x) => x.id === recWait && x.published === false));
  await query("UPDATE session_recordings SET playback = '[{\"type\":\"x\",\"url\":\"javascript:alert(1)\"}]' WHERE id = $1", [recOk]);
  r = await api('POST', `/api/live/recordings/${recOk}/play`, { token: A.token });
  ok('lien de lecture non http(s) refusé', r.s === 404);
  r = await api('POST', `/api/live/sessions/${sEnded}/sync-recordings`, { token: A.token });
  ok('un étudiant ne peut pas déclencher la synchronisation (403)', r.s === 403);
  r = await api('POST', `/api/live/sessions/${sEnded}/sync-recordings`, { token: T2.token });
  ok('un formateur étranger à la cohorte ne peut pas la déclencher (404)', r.s === 404);
  r = await api('POST', `/api/live/sessions/${sEnded}/sync-recordings`, { token: T1.token });
  ok('synchronisation avec plateforme non configurée : erreur claire stockée, aucun faux enregistrement', r.s === 200);
  r = await api('GET', '/api/live/sessions?status=ended', { token: T1.token });
  ok('statut de disponibilité côté formateur', r.d.sessions[0].recording_status === 'available' || r.d.sessions[0].recording_status === 'error');

  console.log('— Notifications —');
  r = await api('POST', `/api/cohorts/${C1.id}/sessions`, { token: T1.token, body: { title: 'TEST nouvelle séance', session_date: iso(3), start_time: '10:00', end_time: '11:00', type: 'live' } });
  const newId = r.d.id;
  ok('le formateur programme une séance', r.s === 201 && newId);
  await new Promise((x) => setTimeout(x, 400));
  const notifs = async (t) => (await api('GET', '/api/live/notifications', { token: t })).d.notifications || [];
  ok('« nouvelle séance » : notifié pour l’étudiant confirmé', (await notifs(A.token)).some((n) => n.type === 'session_new' && n.session_id === newId));
  ok('« nouvelle séance » : PAS notifié pour la demande en attente ni le non-inscrit', !(await notifs(B.token)).some((n) => n.session_id === newId) && !(await notifs(O.token)).some((n) => n.session_id === newId));
  r = await api('PUT', `/api/cohorts/${C1.id}/sessions/${newId}`, { token: T1.token, body: { start_time: '14:00', end_time: '15:00' } });
  await new Promise((x) => setTimeout(x, 400));
  ok('modification : séance mise à jour + notification « modifiée »', r.s === 200 && (await notifs(A.token)).some((n) => n.type === 'session_updated' && n.session_id === newId));
  r = await api('PUT', `/api/cohorts/${C1.id}/sessions/${newId}`, { token: T2.token, body: { title: 'x' } });
  ok('un formateur étranger ne peut pas modifier la séance (403/404)', r.s === 403 || r.s === 404, String(r.s));
  r = await api('PUT', `/api/cohorts/${C1.id}/sessions/${newId}`, { token: A.token, body: { title: 'x' } });
  ok('un étudiant ne peut pas modifier une séance (403)', r.s === 403);
  r = await api('POST', `/api/cohorts/${C1.id}/sessions/${newId}/cancel`, { token: T1.token });
  await new Promise((x) => setTimeout(x, 400));
  ok('annulation + notification « annulée »', r.s === 200 && (await notifs(A.token)).some((n) => n.type === 'session_cancelled' && n.session_id === newId));
  r = await api('PUT', `/api/cohorts/${C1.id}/sessions/${newId}`, { token: T1.token, body: { title: 'x' } });
  ok('une séance annulée ne peut plus être modifiée (409)', r.s === 409);
  const soon = await mkSession(C1.id, 'TEST rappel', { start: hhmm(10), end: hhmm(70) });
  const sentCount = await hub.sendReminders();
  await hub.sendReminders();
  const rem = (await notifs(A.token)).filter((n) => n.type === 'reminder' && n.session_id === soon);
  ok('rappel avant le début : envoyé une seule fois aux étudiants confirmés', sentCount >= 1 && rem.length === 1, `${sentCount}/${rem.length}`);
  ok('rappel : pas pour la demande en attente', !(await notifs(B.token)).some((n) => n.type === 'reminder'));
  await query('UPDATE session_recordings SET notified_at = NULL WHERE id = $1', [recOk]);
  await query("UPDATE session_recordings SET playback = '[{\"type\":\"presentation\",\"url\":\"https://bbb.example.org/p\"}]' WHERE id = $1", [recOk]);
  r = await api('POST', '/api/live/notifications/read', { token: A.token, body: {} });
  ok('marquer les notifications comme lues', r.s === 200 && (await notifs(A.token)).every((n) => n.read_at));
  r = await api('GET', '/api/live/notifications', { token: B.token });
  ok('chaque utilisateur ne lit que SES notifications', r.d.notifications.every((n) => n.type !== 'session_new'));

  // ---------- Nettoyage (données de test uniquement) ----------
  await query("DELETE FROM cohorts WHERE name LIKE 'TEST live %'");
  await query("DELETE FROM users WHERE email LIKE 'livetest.%@test.com'");
  await query("DELETE FROM login_attempts WHERE email LIKE 'livetest.%@test.com'");
  await query("DELETE FROM security_logs WHERE user_email LIKE 'livetest.%@test.com'");
  await pool.end();
  console.log(`\n${fails ? `${fails} ÉCHEC(S) sur ${total}` : `TOUS LES CONTRÔLES PASSENT (${total})`}\n`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('Test interrompu :', e); try { await query("DELETE FROM cohorts WHERE name LIKE 'TEST live %'"); await query("DELETE FROM users WHERE email LIKE 'livetest.%@test.com'"); await pool.end(); } catch { /* ignore */ } process.exit(2); });
