const { query } = require('../config/database');

// Crée des notifications en base. Ne lève jamais d'erreur : une notification manquée ne doit pas casser l'action métier.
async function notifyUsers(userIds, { type, title, body = null, link = null, sessionId = null }) {
  const ids = [...new Set((userIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return 0;
  try {
    await query(
      `INSERT INTO user_notifications (user_id, type, title, body, link, session_id)
       SELECT u, $2, $3, $4, $5, $6 FROM unnest($1::int[]) AS u`,
      [ids, type, String(title).slice(0, 255), body ? String(body).slice(0, 1000) : null, link, sessionId]);
    return ids.length;
  } catch (error) {
    console.error('notifyUsers error:', error.message);
    return 0;
  }
}

// Étudiants dont l'inscription est CONFIRMÉE (jamais les demandes en attente) + formateurs de la cohorte (optionnel).
async function cohortRecipients(cohortId, { students = true, teachers = false } = {}) {
  const ids = [];
  if (students) {
    const { rows } = await query("SELECT student_id FROM cohort_students WHERE cohort_id = $1 AND status = 'confirmee'", [cohortId]);
    ids.push(...rows.map((r) => r.student_id));
  }
  if (teachers) {
    const { rows } = await query(
      `SELECT teacher_id AS id FROM cohorts WHERE id = $1 AND teacher_id IS NOT NULL
       UNION SELECT teacher_id FROM cohort_teachers WHERE cohort_id = $1`, [cohortId]);
    ids.push(...rows.map((r) => r.id));
  }
  return ids;
}

const notifyCohort = async (cohortId, payload, opts) => notifyUsers(await cohortRecipients(cohortId, opts), payload);

const list = async (userId, limit = 30) => (await query(
  `SELECT id, type, title, body, link, session_id, created_at, read_at FROM user_notifications
    WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`, [userId, limit])).rows;

const markRead = (userId, ids) => query(
  `UPDATE user_notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL AND ($2::int[] IS NULL OR id = ANY($2::int[]))`,
  [userId, ids && ids.length ? ids : null]);

module.exports = { notifyUsers, cohortRecipients, notifyCohort, list, markRead };
