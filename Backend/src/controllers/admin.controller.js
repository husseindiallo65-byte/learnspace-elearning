const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { query } = require('../config/database');
const { ROLES, serializeUser } = require('../config/roles');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_IMPORT = 500;

const { passwordError } = require('../security/passwordPolicy');
const BCRYPT_COST = Number(process.env.BCRYPT_COST || 12);

// Mot de passe temporaire : 14 caractères aléatoires (CSPRNG) contenant forcément minuscule, majuscule et chiffre.
const generatePassword = () => {
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const lower = 'abcdefghjkmnpqrstuvwxyz', upper = 'ABCDEFGHJKMNPQRSTUVWXYZ', digits = '23456789';
  const chars = [pick(lower), pick(upper), pick(digits), ...Array.from({ length: 11 }, () => pick(lower + upper + digits))];
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
};

// Crée un professeur. Retourne { user, password, generated } ou lève une erreur { status, message }.
async function createTeacher({ name, email, password, bio }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanName || !EMAIL_REGEX.test(cleanEmail)) {
    throw { status: 400, message: 'Nom et adresse email valides requis.' };
  }
  const generated = !password;
  const plain = generated ? generatePassword() : String(password);
  const weak = generated ? null : passwordError(plain, { email: cleanEmail, name: cleanName });
  if (weak) throw { status: 400, message: weak };
  const existing = await query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (existing.rows.length > 0) {
    throw { status: 409, message: 'Cet email est déjà utilisé.' };
  }
  const hash = await bcrypt.hash(plain, BCRYPT_COST);
  const result = await query(
    `INSERT INTO users (name, email, password, role, bio) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, avatar, bio, created_at`,
    [cleanName.slice(0, 100), cleanEmail, hash, ROLES.TEACHER, bio ? String(bio).slice(0, 2000) : null]
  );
  return { user: serializeUser(result.rows[0]), password: plain, generated };
}

const handleError = (reply, error, fallback) => {
  if (error && error.status) return reply.code(error.status).send({ error: error.message });
  console.error(fallback, error);
  return reply.code(500).send({ error: 'Erreur serveur.' });
};

const listUsers = async (req, reply) => {
  try {
    const role = String(req.query?.role || '').toLowerCase();
    const result = role
      ? await query('SELECT id, name, email, role, avatar, bio, created_at FROM users WHERE role = $1 ORDER BY created_at DESC', [role])
      : await query('SELECT id, name, email, role, avatar, bio, created_at FROM users ORDER BY created_at DESC');
    return reply.send({ users: result.rows.map(serializeUser) });
  } catch (error) {
    return handleError(reply, error, 'listUsers error:');
  }
};

const listEnrollments = async (req, reply) => {
  try {
    const result = await query(`
      SELECT e.id, e.user_id, e.course_id, e.progress, e.completed, e.enrolled_at,
             u.name AS student_name, u.email AS student_email, c.title AS course_title
      FROM enrollments e
      JOIN users u ON u.id = e.user_id
      JOIN courses c ON c.id = e.course_id
      ORDER BY e.enrolled_at DESC
    `);
    return reply.send({ enrollments: result.rows });
  } catch (error) {
    return handleError(reply, error, 'listEnrollments error:');
  }
};

const getStats = async (req, reply) => {
  try {
    const PASS_SCORE = 70; // seuil de réussite par défaut des quiz (cf. passingScore côté formations)
    const [quiz, quizScores, downloads, certificates, payments] = await Promise.all([
      query("SELECT COALESCE(SUM(jsonb_array_length(results)), 0)::int AS attempts, COUNT(*)::int AS students FROM student_quiz_results"),
      query(`
        WITH scores AS (
          SELECT CASE WHEN (r.value->>'score') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (r.value->>'score')::numeric END AS score
          FROM student_quiz_results q, jsonb_array_elements(q.results) AS r(value)
        )
        SELECT COUNT(score)::int AS attempts,
               COUNT(*) FILTER (WHERE score >= $1)::int AS passed,
               COALESCE(AVG(score), 0)::float AS avg_score
        FROM scores`, [PASS_SCORE]),
      query("SELECT COALESCE(SUM(download_count), 0)::int AS total FROM resource_downloads"),
      query("SELECT COUNT(*)::int AS total FROM certificates"),
      query("SELECT COUNT(*)::int AS total, COALESCE(SUM(amount), 0)::float AS amount FROM payments WHERE status = 'completed'"),
    ]);
    return reply.send({
      quizAttempts: quiz.rows[0].attempts,
      quizStudents: quiz.rows[0].students,
      quizPassScore: PASS_SCORE,
      quizPassRate: quizScores.rows[0].attempts ? Math.round((quizScores.rows[0].passed / quizScores.rows[0].attempts) * 100) : null,
      quizAvgScore: quizScores.rows[0].attempts ? Math.round(quizScores.rows[0].avg_score) : null,
      resourceDownloads: downloads.rows[0].total,
      certificates: certificates.rows[0].total,
      payments: payments.rows[0].total,
      paymentsAmount: payments.rows[0].amount,
    });
  } catch (error) {
    return handleError(reply, error, 'getStats error:');
  }
};

const deleteEnrollment = async (req, reply) => {
  try {
    const result = await query('DELETE FROM enrollments WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return reply.code(404).send({ error: 'Inscription introuvable.' });
    return reply.send({ message: 'Inscription supprimée.' });
  } catch (error) {
    return handleError(reply, error, 'deleteEnrollment error:');
  }
};

const addTeacher = async (req, reply) => {
  try {
    const { user, password, generated } = await createTeacher(req.body || {});
    // Le mot de passe temporaire n'est renvoyé qu'une seule fois, à l'admin.
    return reply.code(201).send({ message: 'Compte professeur créé.', user, temporaryPassword: generated ? password : undefined });
  } catch (error) {
    return handleError(reply, error, 'addTeacher error:');
  }
};

const importTeachers = async (req, reply) => {
  try {
    const rows = req.body?.teachers;
    if (!Array.isArray(rows) || rows.length === 0) {
      return reply.code(400).send({ error: 'Aucun professeur à importer.' });
    }
    if (rows.length > MAX_IMPORT) {
      return reply.code(400).send({ error: `Maximum ${MAX_IMPORT} professeurs par import.` });
    }
    const created = [];
    const errors = [];
    for (let i = 0; i < rows.length; i += 1) {
      try {
        const { user, password, generated } = await createTeacher(rows[i] || {});
        created.push({ ...user, temporaryPassword: generated ? password : undefined });
      } catch (error) {
        if (!error.status) throw error;
        errors.push({ line: i + 1, email: rows[i]?.email || '', error: error.message });
      }
    }
    return reply.code(created.length ? 201 : 400).send({ created, errors });
  } catch (error) {
    return handleError(reply, error, 'importTeachers error:');
  }
};

const deleteTeacher = async (req, reply) => {
  try {
    const result = await query('DELETE FROM users WHERE id = $1 AND role = $2 RETURNING id', [req.params.id, ROLES.TEACHER]);
    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Professeur introuvable.' });
    }
    return reply.send({ message: 'Compte professeur supprimé.' });
  } catch (error) {
    return handleError(reply, error, 'deleteTeacher error:');
  }
};

// Paiements enregistrés (table payments) : lecture seule pour l'administration.
const listPayments = async (req, reply) => {
  try {
    const result = await query(
      `SELECT p.id, p.amount::float AS amount, p.currency, p.status, p.transaction_id, p.created_at,
              u.id AS user_id, u.name AS user_name, u.email AS user_email, c.title AS course_title
         FROM payments p
         LEFT JOIN users u ON u.id = p.user_id
         LEFT JOIN courses c ON c.id = p.course_id
        ORDER BY p.created_at DESC`
    );
    return reply.send({ payments: result.rows });
  } catch (error) {
    return handleError(reply, error, 'listPayments error:');
  }
};

// Résultats de quiz de tous les étudiants (un enregistrement par tentative conservée).
const listQuizResults = async (req, reply) => {
  try {
    const result = await query(
      `SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
              r.value->>'courseId' AS course_id, r.value->>'courseTitle' AS course_title,
              r.value->>'quizTitle' AS quiz_title, r.value->>'moduleTitle' AS module_title,
              CASE WHEN (r.value->>'score') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (r.value->>'score')::numeric END AS score,
              r.value->>'date' AS date
         FROM student_quiz_results q
         JOIN users u ON u.id = q.user_id
         CROSS JOIN LATERAL jsonb_array_elements(q.results) AS r(value)
        ORDER BY r.value->>'date' DESC NULLS LAST`
    );
    return reply.send({ results: result.rows.map((r) => ({ ...r, score: r.score === null ? null : Number(r.score) })) });
  } catch (error) {
    return handleError(reply, error, 'listQuizResults error:');
  }
};

// Journal de sécurité (administrateurs) : filtres par type, gravité, recherche et période ; pagination.
const listSecurityLogs = async (req, reply) => {
  try {
    const q = req.query || {};
    const where = [];
    const params = [];
    const add = (sql, value) => { params.push(value); where.push(sql.replace(/\?/g, `$${params.length}`)); };
    if (typeof q.event === 'string' && q.event) add('event = ?', q.event.slice(0, 60));
    if (['info', 'warning', 'critical'].includes(q.severity)) add('severity = ?', q.severity);
    if (typeof q.q === 'string' && q.q.trim()) add("(COALESCE(user_email, '') ILIKE ? OR COALESCE(ip, '') ILIKE ?)", `%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, '\\$&')}%`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '')) add('created_at >= ?', q.from);
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) add("created_at < (?::date + INTERVAL '1 day')", q.to);
    const page = Math.max(1, parseInt(q.page, 10) || 1);
    const size = 50;
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows, total, events] = await Promise.all([
      query(`SELECT id, created_at, event, severity, user_id, user_email, ip, user_agent, details FROM security_logs ${clause} ORDER BY created_at DESC, id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params),
      query(`SELECT COUNT(*)::int AS n FROM security_logs ${clause}`, params),
      query('SELECT event, COUNT(*)::int AS n FROM security_logs GROUP BY event ORDER BY event'),
    ]);
    return reply.send({ logs: rows.rows, total: total.rows[0].n, page, pageSize: size, events: events.rows });
  } catch (error) {
    return handleError(reply, error, 'listSecurityLogs error:');
  }
};

module.exports = { listSecurityLogs, listPayments, listQuizResults, listUsers, listEnrollments, getStats, deleteEnrollment, addTeacher, importTeachers, deleteTeacher };
