/**
 * Contrôle de l'import manuel d'enregistrements (serveur démarré). npm run upload:audit
 * Crée des comptes/cohortes de test, importe de petits fichiers de test, puis supprime tout (données et fichiers de test).
 */
require('dotenv').config();
const fs = require('fs');
const { query, pool } = require('../src/config/database');
const BASE = process.env.BASE_URL || 'http://localhost:5000';
const PW = 'Zx9-Audit-Pass-2026';
const stamp = Date.now();
let fails = 0; let total = 0;
const ok = (n, c, x = '') => { total += 1; if (!c) fails += 1; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : `  → ${x}`}`); };
const j = async (m, p, t, b) => { const r = await fetch(BASE + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); const text = await r.text(); let d = {}; try { d = JSON.parse(text); } catch { /* binaire */ } return { s: r.status, d, text, h: r.headers }; };
const upload = async (sessionId, token, { name, type, bytes, title }) => {
  const f = new FormData();
  if (title) f.append('title', title);
  f.append('file', new Blob([bytes], { type }), name);
  const r = await fetch(`${BASE}/api/live/sessions/${sessionId}/recordings`, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: f });
  return { s: r.status, d: await r.json().catch(() => ({})) };
};
// Petits « fichiers » de test : seuls les premiers octets comptent pour la vérification du type réel.
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(2000, 7)]);
const big = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(6 * 1024 * 1024, 9)]);
const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(500, 3)]);

(async () => {
  console.log(`\n=== Import d'enregistrements — ${BASE} ===\n`);
  const admin = (await j('POST', '/api/auth/login', null, { email: 'admin@learnspace.com', password: PW.replace(PW, 'Password123!') })).d.token;
  const stu = async (n) => { const email = `uptest.${n}.${stamp}@test.com`; const r = await j('POST', '/api/auth/register', null, { name: `Etu ${n}`, email, password: PW }); return { id: r.d.user?.id, token: r.d.token }; };
  const A = await stu('a'); const B = await stu('b');
  const tch = async (n) => { const email = `uptest.t${n}.${stamp}@test.com`; const r = await j('POST', '/api/admin/teachers', admin, { name: `Prof ${n}`, email }); const l = await j('POST', '/api/auth/login', null, { email, password: r.d.temporaryPassword }); return { id: r.d.user.id, token: l.d.token }; };
  const T1 = await tch(1); const T2 = await tch(2);
  const mk = async (name, teacher_id) => (await j('POST', '/api/cohorts', admin, { name, type: 'permanent', start_date: '2027-01-05', capacity: 5, status: 'ouverte', teacher_id, join_mode: 'direct' })).d.cohort;
  const C1 = await mk(`TEST up C1 ${stamp}`, T1.id); const C2 = await mk(`TEST up C2 ${stamp}`, T2.id);
  await j('POST', `/api/cohorts/${C1.id}/students`, admin, { studentId: A.id });
  await j('POST', `/api/cohorts/${C2.id}/students`, admin, { studentId: B.id });
  const ses = async (c, title, platform) => (await query(`INSERT INTO cohort_sessions (cohort_id,title,type,session_date,start_time,end_time,video_platform,video_url) VALUES ($1,$2,'live',CURRENT_DATE - 1,'09:00','10:00',$3,$4) RETURNING id`, [c.id, title, platform, platform ? null : 'https://meet.example.org/x'])).rows[0].id;
  const sJitsi = await ses(C1, 'UP Jitsi', 'jitsi'); const sExt = await ses(C1, 'UP externe', null); const sC2 = await ses(C2, 'UP autre cohorte', 'jitsi');
  ok('jeu de test créé', A.token && B.token && T1.token && T2.token && C1?.id && C2?.id);

  let r = await j('GET', '/api/live/sessions?all=1', T1.token);
  ok('formateur : liste TOUTES ses séances (Jitsi, lien externe) pour y rattacher un enregistrement', r.s === 200 && [sJitsi, sExt].every((i) => r.d.sessions.some((s) => s.id === i)) && !r.d.sessions.some((s) => s.id === sC2));
  r = await j('GET', '/api/live/sessions?all=1', A.token);
  ok('étudiant : le paramètre all est sans effet (séances BBB/Meet uniquement)', r.s === 200 && r.d.sessions.length === 0);

  console.log('— Import —');
  r = await upload(sJitsi, null, { name: 'a.mp4', type: 'video/mp4', bytes: mp4 });
  ok('sans connexion : 401', r.s === 401);
  r = await upload(sJitsi, A.token, { name: 'a.mp4', type: 'video/mp4', bytes: mp4 });
  ok('un étudiant ne peut pas importer (403)', r.s === 403);
  r = await upload(sJitsi, T2.token, { name: 'a.mp4', type: 'video/mp4', bytes: mp4 });
  ok('un formateur étranger à la cohorte ne peut pas importer (404)', r.s === 404);
  const before = fs.existsSync('storage/recordings') ? fs.readdirSync('storage/recordings').length : 0;
  r = await upload(sJitsi, T1.token, { name: 'faux.mp4', type: 'video/mp4', bytes: Buffer.from('<?php echo 1; ?> pas une vidéo '.repeat(50)) });
  ok('faux MP4 (contenu non vidéo) refusé grâce à la vérification du contenu réel', r.s === 400 && r.d.code === 'INVALID_FILE', JSON.stringify(r));
  r = await upload(sJitsi, T1.token, { name: 'script.exe', type: 'application/octet-stream', bytes: mp4 });
  ok('extension non autorisée refusée', r.s === 400);
  r = await upload(sJitsi, T1.token, { name: 'a.mp4', type: 'text/html', bytes: mp4 });
  ok('type MIME déclaré non vidéo refusé', r.s === 400);
  r = await upload(sJitsi, T1.token, { name: '../../evil.mp4', type: 'video/mp4', bytes: mp4 });
  ok('nom de fichier malveillant : accepté mais jamais utilisé comme chemin (nom aléatoire)', r.s === 201, JSON.stringify(r));
  const recEvil = r.d.id;
  const after = fs.readdirSync('storage/recordings');
  ok('aucun fichier .part résiduel après les refus ; nom stocké aléatoire hors dossier public', !after.some((f) => f.endsWith('.part')) && after.length === before + 1 && after.every((f) => /^[0-9a-f]{32}\.(mp4|webm)$/.test(f)));
  r = await upload(sExt, T1.token, { name: 'seance.webm', type: 'video/webm', bytes: webm, title: 'Cours importé' });
  ok('WebM importé pour une séance à lien externe', r.s === 201, JSON.stringify(r));
  const recWebm = r.d.id;
  r = await upload(sExt, T1.token, { name: 'gros.mp4', type: 'video/mp4', bytes: big });
  ok('fichier de 6 Mo (au-delà de la limite JSON de 1 Mo) accepté', r.s === 201, JSON.stringify(r));
  const recBig = r.d.id;
  r = await upload(sJitsi, admin, { name: 'adm.mp4', type: 'video/mp4', bytes: mp4 });
  ok('administrateur : peut importer pour n’importe quelle séance', r.s === 201);
  const recAdm = r.d.id;

  console.log('— Lecture —');
  r = await j('GET', '/api/live/replays', A.token);
  const mine = r.d.replays.filter((x) => x.source === 'upload');
  ok('l’étudiant confirmé voit les replays importés, étiquetés « Import manuel »', mine.length === 4 && mine.every((x) => x.platform_label === 'Import manuel') && mine.some((x) => x.title === 'Cours importé'));
  ok('la liste ne contient aucun nom de fichier ni chemin', !/\.mp4|\.webm|storage|file_name/.test(JSON.stringify(r.d.replays).replace(/Cours importé/g, '')));
  r = await j('GET', '/api/live/replays', B.token);
  ok('un étudiant d’une autre cohorte ne voit pas ces replays', !r.d.replays.some((x) => x.source === 'upload'));
  r = await j('POST', `/api/live/recordings/${recWebm}/play`, A.token);
  ok('lecture : lien temporaire de type fichier', r.s === 200 && r.d.type === 'file' && /\/file\?t=/.test(r.d.path), r.text);
  const pathA = r.d.path;
  let f = await fetch(BASE + pathA); const f0 = f;
  ok('fichier servi avec le bon type, sans mise en cache partagée, nosniff', f.status === 200 && f.headers.get('content-type') === 'video/webm' && /no-store/.test(f.headers.get('cache-control')) && f.headers.get('x-content-type-options') === 'nosniff' && (await f.arrayBuffer()).byteLength === webm.length);
  f = await fetch(BASE + pathA, { headers: { range: 'bytes=0-9' } });
  ok('en-tête CORP du fichier : lisible par le frontend', f0.headers.get('cross-origin-resource-policy') === 'cross-origin');
  ok('lecture par plages (avance rapide) : 206 + Content-Range', f.status === 206 && /^bytes 0-9\//.test(f.headers.get('content-range')) && (await f.arrayBuffer()).byteLength === 10);
  f = await fetch(BASE + pathA, { headers: { range: 'bytes=99999-' } });
  ok('plage invalide : 416', f.status === 416);
  r = await j('POST', `/api/live/recordings/${recWebm}/play`, B.token);
  ok('un étudiant d’une autre cohorte ne peut pas lancer la lecture (404)', r.s === 404);
  f = await fetch(`${BASE}/api/live/recordings/${recWebm}/file`);
  ok('accès direct au fichier sans jeton : 401', f.status === 401);
  f = await fetch(`${BASE}/api/live/recordings/${recWebm}/file?t=abc.def.ghi`);
  ok('jeton falsifié : 401', f.status === 401);
  f = await fetch(`${BASE}/api/live/recordings/${recEvil}/file?t=${pathA.split('t=')[1]}`);
  ok('jeton d’un enregistrement inutilisable pour un autre (401)', f.status === 401);
  const bTok = (await j('POST', `/api/live/recordings/${recWebm}/play`, T2.token));
  ok('formateur étranger : pas de jeton de lecture', bTok.s === 404);
  await query("UPDATE cohort_students SET status = 'annulee' WHERE student_id = $1", [A.id]);
  f = await fetch(BASE + pathA);
  ok('inscription retirée : le jeton déjà émis ne donne plus accès (autorisation revérifiée)', f.status === 404);
  await query("UPDATE cohort_students SET status = 'confirmee' WHERE student_id = $1", [A.id]);
  await query("UPDATE cohort_sessions SET cancelled_at = NOW() WHERE id = $1", [sExt]);
  f = await fetch(BASE + pathA);
  ok('séance annulée : lecture refusée', f.status === 404);
  await query('UPDATE cohort_sessions SET cancelled_at = NULL WHERE id = $1', [sExt]);
  const n = (await j('GET', '/api/live/notifications', A.token)).d.notifications;
  ok('notification « nouveau replay » envoyée à l’étudiant confirmé', n.some((x) => x.type === 'replay'));
  ok('pas de notification pour l’étudiant d’une autre cohorte', !(await j('GET', '/api/live/notifications', B.token)).d.notifications.some((x) => x.type === 'replay'));

  console.log('— Suppression —');
  r = await j('DELETE', `/api/live/recordings/${recWebm}`, A.token);
  ok('un étudiant ne peut pas supprimer (403)', r.s === 403);
  r = await j('DELETE', `/api/live/recordings/${recWebm}`, T2.token);
  ok('un formateur étranger ne peut pas supprimer (404)', r.s === 404);
  const names = (await query('SELECT file_name FROM session_recordings WHERE id = ANY($1::int[])', [[recWebm, recEvil, recAdm]])).rows.map((x) => x.file_name);
  for (const id of [recWebm, recEvil, recAdm, recBig]) r = await j('DELETE', `/api/live/recordings/${id}`, T1.token).then(async (x) => (x.s === 404 ? j('DELETE', `/api/live/recordings/${id}`, admin) : x));
  await new Promise((x) => setTimeout(x, 300));
  ok('suppression : enregistrement retiré de la base et fichier effacé du disque', names.length >= 3 && names.every((nm) => !fs.existsSync(`storage/recordings/${nm}`)) && (await query('SELECT 1 FROM session_recordings WHERE session_id = ANY($1::int[])', [[sJitsi, sExt]])).rowCount === 0);
  const logs = (await query("SELECT event FROM security_logs WHERE event IN ('recording_uploaded','recording_deleted')")).rows.map((x) => x.event);
  ok('journal de sécurité : imports et suppressions tracés', logs.includes('recording_uploaded') && logs.includes('recording_deleted'));

  // Fichiers de test restants (cohortes de test supprimées en cascade)
  for (const row of (await query("SELECT r.file_name FROM session_recordings r JOIN cohort_sessions x ON x.id = r.session_id JOIN cohorts c ON c.id = x.cohort_id WHERE c.name LIKE 'TEST up %' AND r.file_name IS NOT NULL")).rows) fs.promises.unlink('storage/recordings/' + row.file_name).catch(() => {});
  await query("DELETE FROM cohorts WHERE name LIKE 'TEST up %'");
  await query("DELETE FROM users WHERE email LIKE 'uptest.%@test.com'");
  await query("DELETE FROM login_attempts WHERE email LIKE 'uptest.%@test.com'");
  await query("DELETE FROM security_logs WHERE user_email LIKE 'uptest.%@test.com'");
  await pool.end();
  console.log(`\n${fails ? `${fails} ÉCHEC(S) sur ${total}` : `TOUS LES CONTRÔLES PASSENT (${total})`}\n`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('Test interrompu :', e); try { await query("DELETE FROM cohorts WHERE name LIKE 'TEST up %'"); await query("DELETE FROM users WHERE email LIKE 'uptest.%@test.com'"); await pool.end(); } catch { /* ignore */ } process.exit(2); });
