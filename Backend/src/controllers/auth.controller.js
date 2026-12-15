const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { query } = require('../config/database');
const { generateToken } = require('../middleware/auth.middleware');
const { ROLES, serializeUser } = require('../config/roles');
const { passwordError } = require('../security/passwordPolicy');
const { logSecurity, clientIp } = require('../security/audit');
const { sendMail, resetLink, verifyLink } = require('../security/mailer');

const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const BCRYPT_COST = Number(process.env.BCRYPT_COST || 12);
// Hash factice : un e-mail inconnu coûte le même temps de calcul qu'un mot de passe erroné (pas d'énumération par le temps).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_COST);

const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 30;
const LOCK_WINDOW_MINUTES = 15;
const RESET_TTL_MINUTES = 30;
const VERIFY_TTL_HOURS = 48;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const USER_COLUMNS = 'id, name, email, role, avatar, bio, created_at, token_version, email_verified';

const requireVerification = () => process.env.REQUIRE_EMAIL_VERIFICATION === 'true';

async function issueAuthToken(userId, type, ttlMs) {
  const token = crypto.randomBytes(32).toString('base64url');
  // Un seul jeton actif par type : les précédents sont invalidés.
  await query("UPDATE auth_tokens SET used_at = NOW() WHERE user_id = $1 AND type = $2 AND used_at IS NULL", [userId, type]);
  await query(
    'INSERT INTO auth_tokens (user_id, type, token_hash, expires_at) VALUES ($1, $2, $3, $4)',
    [userId, type, sha256(token), new Date(Date.now() + ttlMs)]
  );
  return token;
}

// Consomme un jeton à usage unique ; retourne l'identifiant de l'utilisateur ou null.
async function consumeAuthToken(token, type) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
  const { rows } = await query(
    `UPDATE auth_tokens SET used_at = NOW()
      WHERE token_hash = $1 AND type = $2 AND used_at IS NULL AND expires_at > NOW()
      RETURNING user_id`,
    [sha256(token), type]
  );
  return rows[0]?.user_id ?? null;
}

async function sendVerificationEmail(user) {
  const token = await issueAuthToken(user.id, 'verify', VERIFY_TTL_HOURS * 3600 * 1000);
  const link = verifyLink(token);
  await sendMail({ to: user.email, subject: 'Confirme ton adresse e-mail — Zion Académie', text: `Bonjour ${user.name},\n\nConfirme ton adresse e-mail en ouvrant ce lien (valable ${VERIFY_TTL_HOURS} h) :\n${link}\n\nSi tu n'es pas à l'origine de cette inscription, ignore ce message.`, link });
}

const register = async (req, reply) => {
  const name = str(req.body?.name, 100).trim();
  const email = str(req.body?.email, 254).trim().toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  // Le rôle n'est JAMAIS lu depuis la requête : l'inscription publique crée uniquement des étudiants.
  if (!name || !email || !password) return reply.code(400).send({ error: 'Tous les champs obligatoires doivent être remplis.' });
  if (!EMAIL_REGEX.test(email)) return reply.code(400).send({ error: 'Adresse email invalide.' });
  const weak = passwordError(password, { email, name });
  if (weak) return reply.code(400).send({ error: weak });

  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length > 0) return reply.code(409).send({ error: 'Cet email est déjà utilisé.' });

  const hashed = await bcrypt.hash(password, BCRYPT_COST);
  const result = await query(
    `INSERT INTO users (name, email, password, role, password_changed_at) VALUES ($1, $2, $3, $4, NOW())
     RETURNING ${USER_COLUMNS}`,
    [name, email, hashed, ROLES.STUDENT]
  );
  const user = result.rows[0];
  await logSecurity(req, 'register', { userId: user.id, email });
  sendVerificationEmail(user).catch((e) => req.log.warn({ err: e.message }, 'verification email'));
  return reply.code(201).send({ message: 'Inscription réussie', token: generateToken(user), user: serializeUser(user) });
};

// Nombre d'échecs récents pour cet e-mail (depuis le dernier succès) et pour cette adresse IP.
async function failureCounts(email, ip) {
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*) FROM login_attempts WHERE email = $1 AND success = false
          AND created_at > NOW() - make_interval(mins => $3)
          AND created_at > COALESCE((SELECT MAX(created_at) FROM login_attempts WHERE email = $1 AND success = true), '-infinity'))::int AS by_email,
       (SELECT COUNT(*) FROM login_attempts WHERE ip = $2 AND success = false AND created_at > NOW() - make_interval(mins => $3))::int AS by_ip`,
    [email, ip, LOCK_WINDOW_MINUTES]
  );
  return rows[0];
}

const login = async (req, reply) => {
  const email = str(req.body?.email, 254).trim().toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
  if (!email || !password) return reply.code(400).send({ error: 'Email et mot de passe requis.' });
  const ip = clientIp(req);

  const counts = await failureCounts(email, ip);
  if (counts.by_email >= MAX_FAILS_PER_EMAIL || counts.by_ip >= MAX_FAILS_PER_IP) {
    await logSecurity(req, 'login_blocked', { severity: 'warning', email, details: { reason: counts.by_email >= MAX_FAILS_PER_EMAIL ? 'email' : 'ip' } });
    reply.header('Retry-After', String(LOCK_WINDOW_MINUTES * 60));
    return reply.code(429).send({ error: `Trop de tentatives échouées. Réessaie dans ${LOCK_WINDOW_MINUTES} minutes.` });
  }

  const result = await query(`SELECT ${USER_COLUMNS}, password FROM users WHERE email = $1`, [email]);
  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  if (!user || !valid) {
    await query('INSERT INTO login_attempts (email, ip, success) VALUES ($1, $2, false)', [email, ip]);
    const fails = counts.by_email + 1;
    await logSecurity(req, 'login_failed', { severity: fails >= MAX_FAILS_PER_EMAIL ? 'warning' : 'info', email, userId: user?.id, details: { attempt: fails } });
    return reply.code(401).send({ error: 'Email ou mot de passe incorrect.' });
  }
  if (requireVerification() && !user.email_verified) {
    return reply.code(403).send({ error: 'Confirme ton adresse e-mail avant de te connecter (lien envoyé à l’inscription).', code: 'EMAIL_NOT_VERIFIED' });
  }

  await query('INSERT INTO login_attempts (email, ip, success) VALUES ($1, $2, true)', [email, ip]);
  // Mise à niveau transparente du coût de hachage.
  const rounds = bcrypt.getRounds(user.password);
  const upgrade = rounds < BCRYPT_COST ? await bcrypt.hash(password, BCRYPT_COST) : null;
  await query('UPDATE users SET last_login_at = NOW()' + (upgrade ? ', password = $2' : '') + ' WHERE id = $1', upgrade ? [user.id, upgrade] : [user.id]);
  await logSecurity(req, 'login_success', { userId: user.id, email });
  return reply.send({ message: 'Connexion réussie', token: generateToken(user), user: serializeUser(user) });
};

const getMe = async (req, reply) => {
  const result = await query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [req.user.id]);
  if (result.rows.length === 0) return reply.code(404).send({ error: 'Utilisateur non trouvé.' });
  return reply.send({ user: { ...serializeUser(result.rows[0]), emailVerified: result.rows[0].email_verified } });
};

// Déconnexion : le jeton courant est révoqué côté serveur (inutilisable même s'il est volé).
const logout = async (req, reply) => {
  await query('INSERT INTO revoked_tokens (jti, user_id, expires_at) VALUES ($1, $2, to_timestamp($3)) ON CONFLICT DO NOTHING', [req.user.jti, req.user.id, req.user.exp]);
  await query('DELETE FROM revoked_tokens WHERE expires_at < NOW()');
  await logSecurity(req, 'logout');
  return reply.send({ message: 'Déconnexion réussie.' });
};

// Déconnecte toutes les sessions de l'utilisateur (nouvelle version de session).
const logoutAll = async (req, reply) => {
  await query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [req.user.id]);
  await logSecurity(req, 'logout_all');
  return reply.send({ message: 'Toutes les sessions ont été fermées.' });
};

const changePassword = async (req, reply) => {
  const current = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.slice(0, 200) : '';
  const next = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!current || !next) return reply.code(400).send({ error: 'Mot de passe actuel et nouveau mot de passe requis.' });
  const { rows } = await query(`SELECT ${USER_COLUMNS}, password FROM users WHERE id = $1`, [req.user.id]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(current, user.password))) {
    await logSecurity(req, 'password_change_failed', { severity: 'warning' });
    return reply.code(400).send({ error: 'Le mot de passe actuel est incorrect.' });
  }
  if (current === next) return reply.code(400).send({ error: 'Le nouveau mot de passe doit être différent de l’ancien.' });
  const weak = passwordError(next, { email: user.email, name: user.name });
  if (weak) return reply.code(400).send({ error: weak });
  const updated = await query(
    'UPDATE users SET password = $2, password_changed_at = NOW(), token_version = token_version + 1 WHERE id = $1 RETURNING token_version',
    [user.id, await bcrypt.hash(next, BCRYPT_COST)]
  );
  await logSecurity(req, 'password_changed');
  // Les autres sessions sont fermées ; la session courante reçoit un nouveau jeton.
  return reply.send({ message: 'Mot de passe modifié. Les autres sessions ont été déconnectées.', token: generateToken({ ...user, token_version: updated.rows[0].token_version }) });
};

// Réponse identique que le compte existe ou non (pas d'énumération des comptes).
const forgotPassword = async (req, reply) => {
  const email = str(req.body?.email, 254).trim().toLowerCase();
  const generic = { message: 'Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être envoyé.' };
  if (!EMAIL_REGEX.test(email)) return reply.code(202).send(generic);
  const { rows } = await query('SELECT id, name, email FROM users WHERE email = $1', [email]);
  if (rows[0]) {
    try {
      const token = await issueAuthToken(rows[0].id, 'reset', RESET_TTL_MINUTES * 60 * 1000);
      const link = resetLink(token);
      await sendMail({ to: rows[0].email, subject: 'Réinitialisation de ton mot de passe — Zion Académie', text: `Bonjour ${rows[0].name},\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable ${RESET_TTL_MINUTES} minutes, usage unique) :\n${link}\n\nSi tu n'as rien demandé, ignore ce message : ton mot de passe reste inchangé.`, link });
    } catch (e) { req.log.error({ err: e.message }, 'forgot-password'); }
  }
  await logSecurity(req, 'password_reset_requested', { email, userId: rows[0]?.id });
  return reply.code(202).send(generic);
};

const resetPassword = async (req, reply) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const userId = await consumeAuthToken(req.body?.token, 'reset');
  if (!userId) {
    await logSecurity(req, 'password_reset_failed', { severity: 'warning' });
    return reply.code(400).send({ error: 'Lien invalide ou expiré. Refais une demande de réinitialisation.' });
  }
  const { rows } = await query('SELECT id, name, email FROM users WHERE id = $1', [userId]);
  const weak = passwordError(password, { email: rows[0]?.email, name: rows[0]?.name });
  if (weak) {
    // Le jeton a été consommé : on le recrée pour laisser l'utilisateur corriger son mot de passe.
    const fresh = await issueAuthToken(userId, 'reset', RESET_TTL_MINUTES * 60 * 1000);
    return reply.code(400).send({ error: weak, token: fresh });
  }
  await query('UPDATE users SET password = $2, password_changed_at = NOW(), token_version = token_version + 1 WHERE id = $1', [userId, await bcrypt.hash(password, BCRYPT_COST)]);
  await logSecurity(req, 'password_reset_completed', { userId, email: rows[0]?.email });
  return reply.send({ message: 'Mot de passe réinitialisé. Tu peux te connecter.' });
};

const sendVerification = async (req, reply) => {
  const { rows } = await query('SELECT id, name, email, email_verified FROM users WHERE id = $1', [req.user.id]);
  if (rows[0]?.email_verified) return reply.send({ message: 'Adresse déjà confirmée.' });
  await sendVerificationEmail(rows[0]);
  return reply.code(202).send({ message: 'E-mail de confirmation envoyé.' });
};

const verifyEmail = async (req, reply) => {
  const userId = await consumeAuthToken(req.body?.token, 'verify');
  if (!userId) return reply.code(400).send({ error: 'Lien invalide ou expiré.' });
  await query('UPDATE users SET email_verified = true WHERE id = $1', [userId]);
  await logSecurity(req, 'email_verified', { userId });
  return reply.send({ message: 'Adresse e-mail confirmée.' });
};

module.exports = { register, login, getMe, logout, logoutAll, changePassword, forgotPassword, resetPassword, sendVerification, verifyEmail };
