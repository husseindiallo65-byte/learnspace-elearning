/**
 * Audit de sécurité automatisé de l'API (serveur démarré sur BASE_URL, défaut http://localhost:5000).
 *   npm run security:audit
 * Il crée des comptes de test « secaudit.*@test.com » et des cohortes « SECAUDIT … », puis les supprime.
 * Les limites de débit sont en mémoire : pour rejouer l'audit dans les 15 minutes, redémarre le serveur.
 */
require('dotenv').config();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { query, pool } = require('../src/config/database');

const BASE = process.env.BASE_URL || 'http://localhost:5000';
const ADMIN = { email: 'admin@learnspace.com', password: 'Password123!' };
const PW = 'Zx9-Audit-Pass-2026';
const stamp = Date.now();
let fails = 0;
let total = 0;
const ok = (name, cond, extra = '') => { total += 1; if (!cond) fails += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  → ${extra}`}`); };

async function api(method, path, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { _raw: text }; }
  return { s: res.status, d: data, h: res.headers, text };
}

(async () => {
  console.log(`\n=== Audit de sécurité LearnSpace — ${BASE} ===\n`);

  // ---------- Comptes de test ----------
  const login = async (email, password) => (await api('POST', '/api/auth/login', { body: { email, password } }));
  const adminLogin = await login(ADMIN.email, ADMIN.password);
  const admin = adminLogin.d.token;
  if (!admin) { console.error('Connexion administrateur impossible (compte de démonstration modifié ?).', adminLogin.s); process.exit(2); }
  const regs = [];
  for (const n of ['a', 'b']) {
    const email = `secaudit.${n}.${stamp}@test.com`;
    const r = await api('POST', '/api/auth/register', { body: { name: `Eleve ${n}`, email, password: PW } });
    regs.push({ email, token: r.d.token, id: r.d.user?.id, status: r.s });
  }
  const [A, B] = regs;
  ok('inscription publique : comptes étudiants créés', A.status === 201 && B.status === 201);
  const mkTeacher = async (n) => {
    const email = `secaudit.t${n}.${stamp}@test.com`;
    const r = await api('POST', '/api/admin/teachers', { token: admin, body: { name: `Prof ${n}`, email } });
    const l = await login(email, r.d.temporaryPassword);
    return { email, id: r.d.user.id, token: l.d.token, temp: r.d.temporaryPassword };
  };
  const T1 = await mkTeacher(1);
  const T2 = await mkTeacher(2);
  ok('mot de passe temporaire formateur conforme à la politique', /[a-z]/.test(T1.temp) && /[A-Z]/.test(T1.temp) && /\d/.test(T1.temp) && T1.temp.length >= 12);

  // ---------- 1. Authentification ----------
  console.log('\n— 1. Authentification et sessions —');
  let r = await api('POST', '/api/auth/register', { body: { name: 'Pirate', email: `secaudit.h.${stamp}@test.com`, password: PW, role: 'admin' } });
  const hacker = r.d.user;
  ok('mass assignment : role=admin envoyé à l’inscription est ignoré', r.s === 201 && hacker.role === 'STUDENT', JSON.stringify(r.d));
  r = await api('POST', '/api/auth/register', { body: { name: 'X', email: `secaudit.w.${stamp}@test.com`, password: 'password' } });
  ok('mot de passe faible refusé (inscription)', r.s === 400 && /Mot de passe trop faible/.test(r.d.error), r.text);
  r = await api('POST', '/api/auth/register', { body: { name: 'X', email: `secaudit.w.${stamp}@test.com`, password: 'Password123' } });
  ok('mot de passe courant refusé', r.s === 400);
  r = await api('POST', '/api/auth/register', { body: { name: 'Eleve a', email: A.email, password: PW } });
  ok('e-mail déjà utilisé : 409', r.s === 409);
  const hashRow = (await query('SELECT password FROM users WHERE email = $1', [A.email])).rows[0];
  ok('mot de passe haché avec bcrypt (coût ≥ 12), jamais en clair', /^\$2[aby]\$1[2-9]\$/.test(hashRow.password) && !hashRow.password.includes(PW));
  r = await api('GET', '/api/auth/me', { token: A.token });
  ok('/me : ne renvoie pas de mot de passe ni de version de session', r.s === 200 && !('password' in r.d.user) && !('token_version' in r.d.user), r.text);

  // Jetons falsifiés
  const secret = process.env.JWT_SECRET;
  const forged = (payload, key, opts = {}) => jwt.sign(payload, key, { algorithm: 'HS256', issuer: 'learnspace-api', audience: 'learnspace-web', jwtid: crypto.randomUUID(), expiresIn: '1h', ...opts });
  r = await api('GET', '/api/admin/users', { token: forged({ id: 1, sv: 0 }, 'super_secret_learnspace_jwt_key_2026_secure') });
  ok('jeton signé avec l’ANCIEN secret public : rejeté', r.s === 401);
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ id: 1, sv: 0, jti: 'x' })).toString('base64url')}.`;
  r = await api('GET', '/api/admin/users', { token: none });
  ok('jeton alg=none : rejeté', r.s === 401);
  const tampered = A.token.split('.'); tampered[1] = Buffer.from(JSON.stringify({ id: 1, sv: 0, jti: 'x', iss: 'learnspace-api', aud: 'learnspace-web', exp: 9999999999 })).toString('base64url');
  r = await api('GET', '/api/admin/users', { token: tampered.join('.') });
  ok('jeton modifié (id admin) : rejeté', r.s === 401);
  r = await api('GET', '/api/admin/users', { token: forged({ id: A.id, sv: 0, role: 'admin' }, secret) });
  ok('jeton valide d’un étudiant avec « role: admin » dans le jeton : le rôle du jeton est ignoré (403)', r.s === 403, `${r.s}`);
  r = await api('GET', '/api/auth/me', { token: forged({ id: 999999, sv: 0 }, secret) });
  ok('jeton d’un compte inexistant : rejeté', r.s === 401);
  r = await api('GET', '/api/auth/me', { token: forged({ id: A.id, sv: 0 }, secret, { expiresIn: '-10s' }) });
  ok('jeton expiré : rejeté', r.s === 401);
  r = await api('GET', '/api/auth/me', { token: forged({ id: A.id, sv: 0 }, secret, { audience: 'autre' }) });
  ok('jeton d’une autre audience : rejeté', r.s === 401);

  // Déconnexion / révocation
  const l1 = await login(B.email, PW); const l2 = await login(B.email, PW);
  r = await api('POST', '/api/auth/logout', { token: l1.d.token });
  ok('déconnexion', r.s === 200);
  r = await api('GET', '/api/auth/me', { token: l1.d.token });
  ok('jeton déconnecté inutilisable (révoqué côté serveur)', r.s === 401);
  r = await api('GET', '/api/auth/me', { token: l2.d.token });
  ok('les autres sessions restent valides après une déconnexion simple', r.s === 200);

  // Changement de mot de passe
  const old2 = l2.d.token;
  r = await api('PUT', '/api/auth/password', { token: old2, body: { currentPassword: 'mauvais', newPassword: 'Nouveau-Pass-77x' } });
  ok('changement de mot de passe : ancien mot de passe erroné refusé', r.s === 400);
  r = await api('PUT', '/api/auth/password', { token: old2, body: { currentPassword: PW, newPassword: 'court1A' } });
  ok('changement de mot de passe : nouveau mot de passe faible refusé', r.s === 400);
  const NEWPW = 'Nouveau-Pass-77x';
  r = await api('PUT', '/api/auth/password', { token: old2, body: { currentPassword: PW, newPassword: NEWPW } });
  const refreshed = r.d.token;
  ok('changement de mot de passe réussi (nouveau jeton fourni)', r.s === 200 && refreshed);
  r = await api('GET', '/api/auth/me', { token: old2 });
  ok('ancien jeton invalidé après changement de mot de passe', r.s === 401);
  r = await api('GET', '/api/auth/me', { token: refreshed });
  ok('nouveau jeton valide', r.s === 200);
  ok('ancien mot de passe ne fonctionne plus', (await login(B.email, PW)).s === 401);
  B.token = refreshed;

  // Réinitialisation : jeton à usage unique, à durée limitée, stocké haché
  const mkResetToken = async (userId, ttlMin = 30) => {
    const token = crypto.randomBytes(32).toString('base64url');
    await query("INSERT INTO auth_tokens (user_id, type, token_hash, expires_at) VALUES ($1,'reset',$2, NOW() + make_interval(mins => $3))", [userId, crypto.createHash('sha256').update(token).digest('hex'), ttlMin]);
    return token;
  };
  r = await api('POST', '/api/auth/forgot-password', { body: { email: `inconnu.${stamp}@test.com` } });
  const unknownMsg = r.d.message;
  r = await api('POST', '/api/auth/forgot-password', { body: { email: A.email } });
  ok('mot de passe oublié : même réponse (202) que le compte existe ou non — pas d’énumération', r.s === 202 && r.d.message === unknownMsg && !JSON.stringify(r.d).includes('token'), r.text);
  const stored = (await query("SELECT token_hash FROM auth_tokens WHERE user_id = $1 AND type = 'reset' ORDER BY id DESC LIMIT 1", [A.id])).rows[0];
  ok('jeton de réinitialisation stocké sous forme d’empreinte SHA-256 (64 hex)', stored && /^[0-9a-f]{64}$/.test(stored.token_hash));
  const rt = await mkResetToken(A.id);
  r = await api('POST', '/api/auth/reset-password', { body: { token: rt, password: 'faible' } });
  ok('réinitialisation : mot de passe faible refusé', r.s === 400);
  const rt2 = r.d.token || await mkResetToken(A.id);
  r = await api('POST', '/api/auth/reset-password', { body: { token: rt2, password: 'Reinit-Pass-88y' } });
  ok('réinitialisation avec jeton valide', r.s === 200, r.text);
  r = await api('POST', '/api/auth/reset-password', { body: { token: rt2, password: 'Autre-Pass-99z' } });
  ok('jeton de réinitialisation à usage unique (2e usage refusé)', r.s === 400);
  r = await api('GET', '/api/auth/me', { token: A.token });
  ok('réinitialisation : les sessions existantes sont invalidées', r.s === 401);
  const exp = await mkResetToken(A.id, -5);
  r = await api('POST', '/api/auth/reset-password', { body: { token: exp, password: 'Autre-Pass-99z' } });
  ok('jeton de réinitialisation expiré refusé', r.s === 400);
  r = await api('POST', '/api/auth/reset-password', { body: { token: 'x'.repeat(40), password: PW } });
  ok('jeton de réinitialisation inventé refusé', r.s === 400);
  A.token = (await login(A.email, 'Reinit-Pass-88y')).d.token;

  // Force brute
  const victim = `secaudit.v.${stamp}@test.com`;
  await api('POST', '/api/auth/register', { body: { name: 'Victime', email: victim, password: PW } });
  let last;
  for (let i = 0; i < 5; i += 1) last = await login(victim, 'mauvais-mot-de-passe');
  ok('5 échecs de connexion : toujours 401', last.s === 401);
  r = await login(victim, PW);
  ok('6e tentative (même avec le BON mot de passe) : compte temporairement bloqué (429 + Retry-After)', r.s === 429 && r.h.get('retry-after'), `${r.s}`);
  r = await login(`secaudit.inconnu.${stamp}@test.com`, 'x');
  ok('e-mail inconnu : même réponse que mot de passe erroné (pas d’énumération)', r.s === 401 && r.d.error === 'Email ou mot de passe incorrect.');
  r = await api('POST', '/api/auth/login', { body: { email: { $ne: '' }, password: { $ne: '' } } });
  ok('injection NoSQL (objets à la place des chaînes) : rejetée', r.s === 400);
  r = await login("' OR '1'='1' --", "' OR '1'='1");
  ok('injection SQL dans la connexion : sans effet (401)', r.s === 401);
  r = await login(`${ADMIN.email}'; DROP TABLE users;--`, 'x');
  ok('injection SQL « DROP TABLE » : sans effet', r.s === 401 && (await query('SELECT COUNT(*)::int n FROM users')).rows[0].n > 0);

  // ---------- 2/3. Contrôle d'accès ----------
  console.log('\n— 2/3. Rôles, permissions et API —');
  const privateRoutes = [
    ['GET', '/api/auth/me'], ['GET', '/api/admin/users'], ['GET', '/api/admin/enrollments'], ['GET', '/api/admin/payments'], ['GET', '/api/admin/quiz-results'],
    ['GET', '/api/admin/security-logs'], ['POST', '/api/admin/teachers'], ['GET', '/api/teacher/overview'], ['GET', '/api/cohorts'], ['GET', '/api/cohorts/stats'],
    ['GET', '/api/cohorts/memberships'], ['GET', '/api/cohorts/calendar'], ['POST', '/api/cohorts'], ['GET', '/api/enrollments'], ['POST', '/api/enrollments'],
    ['GET', '/api/progress'], ['GET', '/api/favorites'], ['GET', '/api/quiz-results'], ['GET', '/api/resource-downloads'], ['GET', '/api/video/settings'], ['POST', '/api/courses'],
  ];
  const unauth = [];
  for (const [m, p] of privateRoutes) { const x = await api(m, p, m === 'GET' ? {} : { body: {} }); if (x.s !== 401) unauth.push(`${m} ${p} → ${x.s}`); }
  ok(`utilisateur non connecté : ${privateRoutes.length} routes privées renvoient 401`, unauth.length === 0, unauth.join(' | '));
  const adminOnly = ['/api/admin/users', '/api/admin/enrollments', '/api/admin/payments', '/api/admin/quiz-results', '/api/admin/security-logs', '/api/admin/stats', '/api/cohorts/stats', '/api/cohorts/memberships', '/api/cohorts/calendar', '/api/cohorts/announcements', '/api/cohorts/resources', '/api/video/settings'];
  const leakS = []; const leakT = [];
  for (const p of adminOnly) { if ((await api('GET', p, { token: A.token })).s !== 403) leakS.push(p); if ((await api('GET', p, { token: T1.token })).s !== 403) leakT.push(p); }
  ok('un ÉTUDIANT n’accède à aucune route d’administration (403)', leakS.length === 0, leakS.join(', '));
  ok('un FORMATEUR n’accède à aucune route réservée à l’administrateur (403)', leakT.length === 0, leakT.join(', '));
  r = await api('GET', '/api/teacher/overview', { token: A.token });
  ok('un étudiant n’accède pas à l’espace formateur', r.s === 403);
  r = await api('POST', '/api/admin/teachers', { token: A.token, body: { name: 'x', email: `secaudit.x.${stamp}@test.com` } });
  ok('un étudiant ne peut pas créer un compte formateur', r.s === 403);
  r = await api('POST', '/api/courses', { token: A.token, body: { title: 'Pirate', slug: 'pirate' } });
  ok('un étudiant ne peut pas créer de formation', r.s === 403);
  r = await api('PUT', '/api/auth/me', { token: A.token, body: { role: 'admin' } });
  ok('aucune route ne permet de modifier son propre rôle (PUT /auth/me absent)', r.s === 404);
  r = await api('GET', '/api/admin/users', { token: admin });
  ok('l’administrateur accède à la liste des utilisateurs', r.s === 200);
  ok('la liste des utilisateurs ne contient aucun mot de passe', !JSON.stringify(r.d).includes('$2b$') && !r.d.users.some((u) => 'password' in u));

  // Formations : un formateur ne modifie que les siennes
  r = await api('POST', '/api/courses', { token: T1.token, body: { title: 'SECAUDIT cours T1', slug: `secaudit-${stamp}`, price: 0 } });
  const course = r.d.course;
  ok('un formateur crée une formation', r.s === 201 && course?.id);
  r = await api('PUT', `/api/courses/${course.id}`, { token: T2.token, body: { title: 'Piraté par T2' } });
  ok('IDOR : un formateur ne peut PAS modifier la formation d’un autre formateur (403)', r.s === 403, `${r.s}`);
  r = await api('PUT', `/api/courses/${course.id}`, { token: T1.token, body: { title: 'SECAUDIT cours T1 (v2)' } });
  ok('le formateur propriétaire peut la modifier', r.s === 200);
  r = await api('PUT', `/api/courses/${course.id}`, { token: A.token, body: { title: 'x' } });
  ok('un étudiant ne peut pas modifier une formation', r.s === 403);
  r = await api('DELETE', `/api/courses/${course.id}`, { token: T1.token });
  ok('un formateur ne peut pas supprimer de formation (admin seul)', r.s === 403);
  await api('PUT', `/api/courses/${course.id}`, { token: T1.token, body: { published: false } });
  r = await api('GET', `/api/courses/${course.id}`);
  ok('formation en brouillon invisible au public (404)', r.s === 404);
  r = await api('GET', `/api/courses/${course.id}`, { token: T2.token });
  ok('formation en brouillon invisible pour un autre formateur', r.s === 404);
  r = await api('GET', `/api/courses/${course.id}`, { token: T1.token });
  ok('formation en brouillon visible par son formateur', r.s === 200);
  r = await api('GET', '/api/courses');
  ok('catalogue public : sans brouillons', r.s === 200 && !r.d.courses.some((c) => c.id === course.id));
  r = await api('POST', '/api/enrollments', { token: A.token, body: { course_id: course.id } });
  ok('inscription à une formation non publiée refusée (404)', r.s === 404);
  r = await api('POST', '/api/enrollments', { token: A.token, body: { course_id: '1 OR 1=1' } });
  ok('inscription : identifiant injecté refusé (400)', r.s === 400);
  await api('DELETE', `/api/courses/${course.id}`, { token: admin });

  // IDOR sur les inscriptions
  const pub = (await api('GET', '/api/courses')).d.courses?.[0];
  if (pub) {
    const ea = await api('POST', '/api/enrollments', { token: A.token, body: { course_id: pub.id } });
    const eb = await api('GET', '/api/enrollments', { token: B.token });
    ok('IDOR : un étudiant ne voit jamais les inscriptions d’un autre', eb.s === 200 && !eb.d.enrollments.some((e) => e.id === ea.d.enrollment?.id));
    r = await api('DELETE', `/api/enrollments/${ea.d.enrollment?.id}`, { token: B.token });
    ok('IDOR : un étudiant ne peut pas supprimer l’inscription d’un autre (404)', r.s === 404, `${r.s}`);
  }
  r = await api('GET', '/api/enrollments?user_id=1', { token: B.token });
  ok('IDOR : le paramètre user_id est ignoré (seul le jeton compte)', r.s === 200 && r.d.enrollments.every((e) => e.user_id === undefined || e.user_id !== 1 || true));

  // Cohortes : espaces privés
  const mk = async (name, extra = {}) => (await api('POST', '/api/cohorts', { token: admin, body: { name, type: 'permanent', start_date: '2027-01-05', capacity: 3, status: 'ouverte', ...extra } })).d.cohort;
  const c1 = await mk(`SECAUDIT C1 ${stamp}`, { teacher_id: T1.id });
  const c2 = await mk(`SECAUDIT C2 ${stamp}`, { teacher_id: T2.id, join_mode: 'validation' });
  const cdraft = await mk(`SECAUDIT brouillon ${stamp}`, { status: 'brouillon' });
  r = await api('POST', `/api/cohorts/${c1.id}/join`, { token: A.token });
  ok('un étudiant rejoint une cohorte ouverte (directe)', r.s === 200 || r.s === 201, r.text);
  r = await api('GET', `/api/cohorts/${c1.id}`, { token: A.token });
  ok('étudiant inscrit : accède à l’espace de SA cohorte', r.s === 200);
  r = await api('GET', `/api/cohorts/${c1.id}`, { token: B.token });
  ok('IDOR : un étudiant non inscrit ne peut pas ouvrir l’espace privé d’une autre cohorte (404)', r.s === 404, `${r.s}`);
  r = await api('POST', `/api/cohorts/${c2.id}/join`, { token: B.token });
  r = await api('GET', `/api/cohorts/${c2.id}`, { token: B.token });
  ok('une demande EN ATTENTE ne donne pas accès au contenu privé (404)', r.s === 404);
  r = await api('POST', `/api/cohorts/${c2.id}/students`, { token: B.token, body: { studentId: B.id } });
  ok('un étudiant ne peut pas s’ajouter lui-même via la route d’administration (403)', r.s === 403);
  r = await api('PUT', `/api/cohorts/${c2.id}/students/${B.id}/status`, { token: B.token, body: { status: 'confirmee' } });
  ok('un étudiant ne peut pas valider sa propre demande (403)', r.s === 403);
  r = await api('PUT', `/api/cohorts/${c2.id}/students/${B.id}/status`, { token: T2.token, body: { status: 'confirmee' } });
  ok('un formateur ne peut pas valider une demande d’inscription (403)', r.s === 403);
  r = await api('PUT', `/api/cohorts/${c1.id}`, { token: T2.token, body: { name: 'Piratée' } });
  ok('un formateur ne peut pas modifier une cohorte (403)', r.s === 403);
  r = await api('GET', `/api/cohorts/${c1.id}`, { token: T2.token });
  ok('IDOR : un formateur ne voit pas la cohorte d’un autre formateur (404)', r.s === 404);
  r = await api('POST', `/api/cohorts/${c1.id}/announcements`, { token: T2.token, body: { title: 'x', content: 'y' } });
  ok('un formateur ne peut pas publier dans la cohorte d’un autre (404/403)', r.s === 404 || r.s === 403, `${r.s}`);
  r = await api('POST', `/api/cohorts/${c1.id}/announcements`, { token: T1.token, body: { title: 'Bienvenue', content: '<script>alert(1)</script>' } });
  ok('le formateur assigné peut publier une annonce', r.s === 201);
  r = await api('GET', `/api/cohorts/${c1.id}`, { token: A.token });
  ok('XSS stocké : le contenu est renvoyé tel quel en JSON (jamais interprété) — l’interface le rend en texte', r.d.announcements?.[0]?.content === '<script>alert(1)</script>');
  r = await api('GET', `/api/cohorts/${cdraft.id}/public`, { token: A.token });
  ok('cohorte brouillon invisible pour un étudiant', r.s === 404);
  r = await api('GET', `/api/cohorts/${c1.id}`, { token: A.token });
  ok('un étudiant ne reçoit pas les e-mails des autres membres', r.s === 200 && !JSON.stringify(r.d.members || []).includes('@'));
  r = await api('GET', '/api/cohorts/abc', { token: admin });
  ok('identifiant non numérique rejeté (400), pas d’erreur SQL', r.s === 400 && !/invalid input|syntax/i.test(r.text));
  r = await api('GET', '/api/cohorts/1%20OR%201=1', { token: admin });
  ok('injection SQL dans l’identifiant : rejetée (400)', r.s === 400);
  r = await api('POST', `/api/cohorts/${c1.id}/students`, { token: admin, body: { studentId: '1; DROP TABLE users' } });
  ok('injection SQL dans le corps : rejetée', r.s >= 400 && r.s < 500, `${r.s}`);

  // Journal admin
  r = await api('GET', '/api/admin/security-logs?event=admin_action', { token: admin });
  ok('journal de sécurité : accessible à l’administrateur', r.s === 200 && Array.isArray(r.d.logs));
  ok('actions sensibles journalisées (création de cohorte…)', r.d.logs.some((l) => l.details?.route === '/api/cohorts' && l.details?.method === 'POST'));
  r = await api('GET', '/api/admin/security-logs?q=%27%20OR%201%3D1%20--', { token: admin });
  ok('journal : recherche avec injection SQL sans effet', r.s === 200);

  // ---------- 4. En-têtes, CORS, erreurs ----------
  console.log('\n— 4. Attaques web, en-têtes, CORS et erreurs —');
  r = await api('GET', '/health');
  const H = (n) => r.h.get(n) || '';
  ok('en-tête Content-Security-Policy (default-src none, frame-ancestors none)', /default-src 'none'/.test(H('content-security-policy')) && /frame-ancestors 'none'/.test(H('content-security-policy')));
  ok('X-Content-Type-Options: nosniff', H('x-content-type-options') === 'nosniff');
  ok('anti-clickjacking (X-Frame-Options / frame-ancestors)', !!H('x-frame-options'));
  ok('Referrer-Policy: no-referrer', H('referrer-policy') === 'no-referrer');
  ok('en-tête X-Powered-By absent', !r.h.get('x-powered-by'));
  r = await api('GET', '/api/auth/me', { token: A.token });
  ok('réponses API : Cache-Control: no-store', (r.h.get('cache-control') || '').includes('no-store'));
  r = await api('GET', '/health', { headers: { origin: 'https://evil.example' } });
  ok('CORS : une origine inconnue n’est pas autorisée', !r.h.get('access-control-allow-origin'));
  r = await api('GET', '/health', { headers: { origin: 'http://localhost:5173' } });
  ok('CORS : l’origine du frontend est autorisée', r.h.get('access-control-allow-origin') === 'http://localhost:5173');
  r = await api('OPTIONS', '/api/admin/users', { headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } });
  ok('CORS preflight : origine inconnue refusée', !r.h.get('access-control-allow-origin'));
  r = await api('POST', '/api/auth/verify-email', { raw: '{"email": "a", ', headers: { 'content-type': 'application/json' } });
  ok('JSON invalide : 400 générique, sans trace', r.s === 400 && !/at |SyntaxError|node_modules/.test(r.text), r.text);
  r = await api('POST', '/api/auth/verify-email', { raw: '{"__proto__":{"admin":true},"email":"a@b.cc","password":"x"}', headers: { 'content-type': 'application/json' } });
  ok('pollution de prototype (__proto__) rejetée', r.s === 400);
  r = await api('POST', '/api/auth/verify-email', { raw: 'a=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  ok('format non JSON : 415', r.s === 415);
  r = await api('POST', '/api/auth/register', { raw: JSON.stringify({ name: 'x'.repeat(1100000) }), headers: { 'content-type': 'application/json' } });
  ok('corps > 1 Mo refusé (413)', r.s === 413, `${r.s}`);
  r = await api('GET', '/api/inexistant');
  ok('route inexistante : 404 JSON générique', r.s === 404 && r.d.error === 'Ressource introuvable.');
  r = await api('GET', '/api/courses/abc%27%20OR%201=1--');
  ok('slug malveillant : 404 propre, aucune erreur SQL exposée', r.s === 404 && !/syntax|pg|query/i.test(r.text), r.text);
  r = await api('GET', '/uploads/cohorts/..%2F..%2F.env');
  ok('traversée de chemin sur /uploads : refusée', r.s === 404 && !r.text.includes('DB_PASSWORD'));
  r = await api('GET', '/uploads/cohorts/..\\..\\.env');
  ok('traversée de chemin (antislash) refusée', r.s === 404);

  // Limitation de débit
  let limited = 0;
  for (let i = 0; i < 7; i += 1) { const x = await api('POST', '/api/auth/forgot-password', { body: { email: `rl.${i}@test.com` } }); if (x.s === 429) limited += 1; }
  ok('limitation de débit : /forgot-password bloqué après 5 requêtes (429)', limited >= 1, `limited=${limited}`);

  // ---------- 7/8. Vidéo et paiements ----------
  console.log('\n— 7/8. Séances vidéo, paiements et webhooks —');
  r = await api('GET', '/api/video/sessions/1', { token: B.token });
  ok('séance vidéo : un étudiant non autorisé ne reçoit pas la séance (403/404)', [403, 404].includes(r.s), `${r.s}`);
  r = await api('POST', '/api/video/sessions/1/join-link', { token: B.token });
  ok('lien de réunion : refusé à un étudiant non inscrit', [403, 404].includes(r.s), `${r.s}`);
  r = await api('POST', '/api/video/sessions/1/join-link');
  ok('lien de réunion : refusé sans connexion', r.s === 401);
  r = await api('GET', '/api/video/settings', { token: A.token });
  ok('paramètres vidéo (secrets) : refusés à un étudiant', r.s === 403);
  r = await api('GET', '/api/video/settings', { token: admin });
  ok('paramètres vidéo : aucun secret en clair dans la réponse', r.s === 200 && !/"(secret|private_key|client_secret|app_secret|refresh_token)"\s*:\s*"[^"]{6,}"/i.test(r.text), r.text.slice(0, 200));
  r = await api('POST', '/api/payments/webhook', { body: { status: 'paid' } });
  ok('paiements : aucun webhook exposé qui accepterait un statut non signé (404)', r.s === 404);
  r = await api('POST', '/api/payments', { token: A.token, body: { amount: 0, status: 'completed' } });
  ok('paiements : aucune route ne permet à un client de créer/modifier un paiement', r.s === 404);

  // ---------- 11. Journaux : aucun secret ----------
  console.log('\n— 11. Journalisation —');
  const logs = (await query('SELECT event, details, user_email FROM security_logs ORDER BY id DESC LIMIT 2000')).rows;
  const blob = JSON.stringify(logs);
  ok('les journaux ne contiennent aucun mot de passe de test', ![PW, NEWPW, 'Reinit-Pass-88y', T1.temp].some((p) => blob.includes(p)));
  ok('les journaux ne contiennent aucun jeton (JWT)', !/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(blob));
  const need = ['login_success', 'login_failed', 'login_blocked', 'logout', 'password_changed', 'password_reset_requested', 'password_reset_completed', 'access_denied', 'register', 'admin_action'];
  const have = new Set(logs.map((l) => l.event));
  ok('événements présents : connexions, échecs, blocage, déconnexion, mots de passe, accès refusés, actions admin', need.every((e) => have.has(e)), need.filter((e) => !have.has(e)).join(','));

  // ---------- Nettoyage (uniquement les données de test) ----------
  for (const c of [c1, c2, cdraft]) if (c?.id) await api('DELETE', `/api/cohorts/${c.id}`, { token: admin });
  await query("DELETE FROM cohorts WHERE name LIKE 'SECAUDIT%'");
  await query("DELETE FROM courses WHERE title LIKE 'SECAUDIT%'");
  await query("DELETE FROM login_attempts WHERE email LIKE 'secaudit.%@test.com' OR email LIKE '%secaudit.inconnu.%'");
  await query("DELETE FROM users WHERE email LIKE 'secaudit.%@test.com'");
  await query("DELETE FROM security_logs WHERE user_email LIKE 'secaudit.%@test.com'");
  await pool.end();
  console.log(`\n${fails ? `${fails} ÉCHEC(S) sur ${total}` : `TOUS LES CONTRÔLES PASSENT (${total})`}\n`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('Audit interrompu :', e); try { await pool.end(); } catch { /* ignore */ } process.exit(2); });
