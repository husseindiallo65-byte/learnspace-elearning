const fs = require('fs');
const path = require('path');
const { query, pool } = require('../config/database');
const { normalizeRole } = require('../config/roles');
const videoManager = require('../services/video/VideoConferenceManager');
const { VideoError } = require('../services/video/errors');
const { notifyCohort } = require('../services/notifications');

const TYPES = ['fixed', 'permanent'];
const STATUSES = ['brouillon', 'ouverte', 'en_cours', 'terminee', 'archivee'];
const JOIN_MODES = ['direct', 'validation'];
const ENROLL_STATUSES = ['en_attente', 'confirmee', 'refusee', 'annulee'];
const SESSION_TYPES = ['live', 'formation', 'tp', 'examen', 'devoir'];
const RESOURCE_TYPES = ['cours', 'ressource', 'devoir', 'quiz'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'cohorts');
const MAX_COVER_BYTES = 3 * 1024 * 1024;
const COVER_FILE_RE = /^cohort-\d+-\d+\.(jpg|png|webp)$/;

class HttpError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

// Une cohorte avec son formateur responsable, ses co-formateurs et ses compteurs (étudiants confirmés / demandes en attente).
const COHORT_COLS = `
  c.id, c.name, c.description, c.type, c.course_key, c.course_title, c.teacher_id,
  tu.name AS teacher_name,
  COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY u.name)
              FROM cohort_teachers ct JOIN users u ON u.id = ct.teacher_id WHERE ct.cohort_id = c.id), '[]'::json) AS co_teachers,
  to_char(c.start_date, 'YYYY-MM-DD') AS start_date,
  to_char(c.end_date, 'YYYY-MM-DD') AS end_date,
  c.capacity, c.status, c.registrations_open, c.auto_close_registrations,
  to_char(c.registration_deadline, 'YYYY-MM-DD') AS registration_deadline,
  c.cover_url, c.join_mode, c.price::float AS price, c.program, c.conditions,
  c.created_at,
  (SELECT COUNT(*) FROM cohort_students s WHERE s.cohort_id = c.id AND s.status = 'confirmee')::int AS student_count,
  (SELECT COUNT(*) FROM cohort_students s WHERE s.cohort_id = c.id AND s.status = 'en_attente')::int AS pending_count`;
const COHORT_FROM = `
  FROM cohorts c
  LEFT JOIN users tu ON tu.id = c.teacher_id`;
const COHORT_SELECT = `${COHORT_COLS}${COHORT_FROM}`;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Statut affiché sur les cartes : ouverte, complète, en cours, clôturée, archivée (ou brouillon).
const displayStatus = (row, placesLeft) => {
  if (row.status === 'archivee') return 'archivee';
  if (row.status === 'terminee') return 'cloturee';
  if (row.status === 'brouillon') return 'brouillon';
  if (placesLeft === 0) return 'complete';
  return row.status === 'en_cours' ? 'en_cours' : 'ouverte';
};

// Les inscriptions sont réellement ouvertes si : case cochée, statut compatible, échéance non dépassée, places restantes.
const shapeCohort = (row) => {
  const placesLeft = Math.max(0, row.capacity - row.student_count);
  const deadlinePassed = row.auto_close_registrations && row.registration_deadline && row.registration_deadline < today();
  const effective = row.registrations_open
    && ['ouverte', 'en_cours'].includes(row.status)
    && !deadlinePassed
    && placesLeft > 0;
  return {
    ...row,
    places_left: placesLeft,
    registrations_effective: Boolean(effective),
    display_status: displayStatus(row, placesLeft),
    needs_validation: row.join_mode === 'validation' || row.price > 0,
  };
};

// Règles automatiques : fin d'une cohorte à durée déterminée, fermeture des inscriptions à l'échéance.
const refreshStates = async () => {
  await query(`UPDATE cohorts SET status = 'terminee', registrations_open = false, updated_at = NOW()
                WHERE type = 'fixed' AND end_date < CURRENT_DATE AND status IN ('ouverte', 'en_cours')`);
  await query(`UPDATE cohorts SET registrations_open = false, updated_at = NOW()
                WHERE auto_close_registrations AND registration_deadline < CURRENT_DATE AND registrations_open`);
};

const send = (reply, error, label) => {
  if (error instanceof VideoError) return reply.code(error.status).send({ error: error.message, code: error.videoCode });
  if (error instanceof HttpError) return reply.code(error.code).send({ error: error.message });
  if (error && error.code === '23505') return reply.code(409).send({ error: 'Cet élément existe déjà.' });
  if (error && ['23514', '22007', '22008', '22P02'].includes(error.code)) {
    return reply.code(400).send({ error: 'Données invalides (vérifie les dates et les valeurs saisies).' });
  }
  console.error(label, error);
  return reply.code(500).send({ error: 'Erreur serveur. Réessaie dans un instant.' });
};

const toId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Identifiant invalide.');
  return id;
};
const text = (value, max, label, { required = false } = {}) => {
  const v = String(value ?? '').trim();
  if (required && !v) throw new HttpError(400, `${label} est obligatoire.`);
  if (v.length > max) throw new HttpError(400, `${label} est trop long (${max} caractères max).`);
  return v || null;
};
const date = (value, label, { required = false } = {}) => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${label} est obligatoire.`);
    return null;
  }
  if (!DATE_RE.test(String(value)) || Number.isNaN(Date.parse(value))) throw new HttpError(400, `${label} : date invalide.`);
  return String(value);
};
const time = (value, label) => {
  if (value === undefined || value === null || value === '') return null;
  if (!TIME_RE.test(String(value))) throw new HttpError(400, `${label} : heure invalide (HH:MM).`);
  return String(value);
};
const url = (value, label) => {
  const v = text(value, 500, label);
  if (v && !/^https?:\/\//i.test(v)) throw new HttpError(400, `${label} doit commencer par http:// ou https://.`);
  return v;
};

const isAdmin = (req) => normalizeRole(req.user.role) === 'admin';
const isTeacher = (req) => normalizeRole(req.user.role) === 'teacher';
const isStudent = (req) => normalizeRole(req.user.role) === 'student';

const teacherOwns = (row, userId) => row.teacher_id === userId || (row.co_teachers || []).some((t) => t.id === userId);

const myEnrollmentStatus = async (cohortId, studentId) => {
  const res = await query('SELECT status FROM cohort_students WHERE cohort_id = $1 AND student_id = $2', [cohortId, studentId]);
  return res.rows[0]?.status || null;
};

// Accès à l'espace PRIVÉ d'une cohorte : administrateur, formateur affecté, étudiant dont l'inscription est confirmée.
// Sinon 404 (on ne révèle pas l'existence de l'espace privé).
const loadAccess = async (req, id) => {
  const res = await query(`SELECT ${COHORT_SELECT} WHERE c.id = $1`, [id]);
  const row = res.rows[0];
  if (!row) throw new HttpError(404, 'Cohorte introuvable.');
  const cohort = shapeCohort(row);
  if (isAdmin(req)) return { cohort, as: 'admin', canManage: true };
  if (isTeacher(req) && teacherOwns(row, req.user.id)) return { cohort, as: 'teacher', canManage: true };
  if (isStudent(req) && (await myEnrollmentStatus(id, req.user.id)) === 'confirmee') return { cohort, as: 'student', canManage: false };
  throw new HttpError(404, 'Cohorte introuvable.');
};

const requireManage = async (req) => {
  const access = await loadAccess(req, toId(req.params.id));
  if (!access.canManage) throw new HttpError(403, 'Accès refusé. Privilèges insuffisants.');
  return access;
};

// ---------- Lecture ----------

const nextSessionsFor = async (cohortIds) => {
  const map = new Map();
  if (!cohortIds.length) return map;
  const res = await query(
    `SELECT cohort_id, id, title, type, to_char(session_date, 'YYYY-MM-DD') AS session_date,
            to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, video_platform, video_status
       FROM cohort_sessions WHERE cohort_id = ANY($1::int[]) AND session_date >= CURRENT_DATE
      ORDER BY session_date, start_time NULLS FIRST`, [cohortIds]);
  for (const row of res.rows) {
    if (!map.has(row.cohort_id)) map.set(row.cohort_id, []);
    if (map.get(row.cohort_id).length < 2) map.get(row.cohort_id).push(row);
  }
  return map;
};

// « Mes cohortes » : admin = toutes, formateur = les siennes, étudiant = ses inscriptions (tous statuts, avec progression et prochaines séances).
const listCohorts = async (req, reply) => {
  try {
    await refreshStates();
    if (isAdmin(req)) {
      const res = await query(`SELECT ${COHORT_SELECT} ORDER BY c.created_at DESC`);
      return reply.send({ cohorts: res.rows.map(shapeCohort) });
    }
    if (isTeacher(req)) {
      const res = await query(
        `SELECT ${COHORT_SELECT}
          WHERE c.teacher_id = $1 OR EXISTS (SELECT 1 FROM cohort_teachers x WHERE x.cohort_id = c.id AND x.teacher_id = $1)
          ORDER BY c.created_at DESC`, [req.user.id]);
      return reply.send({ cohorts: res.rows.map(shapeCohort) });
    }
    const res = await query(
      `SELECT ${COHORT_COLS}, ms.status AS enrollment_status, cp.progress AS my_progress ${COHORT_FROM}
         JOIN cohort_students ms ON ms.cohort_id = c.id AND ms.student_id = $1
         LEFT JOIN cohort_progress cp ON cp.cohort_id = c.id AND cp.student_id = $1
        ORDER BY (ms.status = 'confirmee') DESC, (ms.status = 'en_attente') DESC, c.start_date DESC`, [req.user.id]);
    const sessions = await nextSessionsFor(res.rows.filter((r) => r.enrollment_status === 'confirmee').map((r) => r.id));
    return reply.send({
      cohorts: res.rows.map((r) => ({ ...shapeCohort(r), next_sessions: sessions.get(r.id) || [] })),
    });
  } catch (error) { return send(reply, error, 'listCohorts error:'); }
};

// « Cohortes disponibles » : toutes les cohortes publiées (hors brouillon), visibles par tous les étudiants.
const listAvailable = async (req, reply) => {
  try {
    await refreshStates();
    const res = await query(
      `SELECT ${COHORT_COLS}, ms.status AS enrollment_status ${COHORT_FROM}
         LEFT JOIN cohort_students ms ON ms.cohort_id = c.id AND ms.student_id = $1
        WHERE c.status <> 'brouillon'
        ORDER BY (c.status IN ('ouverte', 'en_cours')) DESC, c.start_date ASC`, [req.user.id]);
    return reply.send({ cohorts: res.rows.map(shapeCohort) });
  } catch (error) { return send(reply, error, 'listAvailable error:'); }
};

// Raison pour laquelle un étudiant ne peut pas (ou plus) rejoindre la cohorte, sinon null.
const joinBlockedReason = (cohort, enrollmentStatus) => {
  if (enrollmentStatus === 'confirmee') return 'Tu es déjà inscrit à cette cohorte.';
  if (enrollmentStatus === 'en_attente') return 'Ta demande est en attente de validation.';
  if (enrollmentStatus === 'refusee') return 'Ta demande d’inscription a été refusée.';
  if (cohort.status === 'archivee') return 'Cette cohorte est archivée.';
  if (cohort.status === 'terminee') return 'Cette cohorte est clôturée.';
  if (cohort.status === 'brouillon') return 'Cette cohorte n’est pas encore ouverte.';
  if (cohort.places_left === 0) return 'Cette cohorte est complète.';
  if (!cohort.registrations_effective) return 'Les inscriptions sont fermées.';
  return null;
};

// Détails publics (page « Voir la cohorte ») : aucune donnée privée (ni membres, ni contenus).
const getPublicCohort = async (req, reply) => {
  try {
    await refreshStates();
    const id = toId(req.params.id);
    const res = await query(`SELECT ${COHORT_SELECT} WHERE c.id = $1`, [id]);
    const row = res.rows[0];
    if (!row || (row.status === 'brouillon' && !isAdmin(req))) throw new HttpError(404, 'Cohorte introuvable.');
    const cohort = shapeCohort(row);
    const enrollmentStatus = isStudent(req) ? await myEnrollmentStatus(id, req.user.id) : null;
    const blocked = isStudent(req) ? joinBlockedReason(cohort, enrollmentStatus) : 'Seuls les étudiants peuvent rejoindre une cohorte.';
    const { rows: [counts] } = await query('SELECT COUNT(*)::int AS n FROM cohort_sessions WHERE cohort_id = $1', [id]);
    return reply.send({
      cohort, enrollment_status: enrollmentStatus,
      can_join: !blocked, join_blocked_reason: blocked,
      sessions_count: counts.n,
      has_private_access: enrollmentStatus === 'confirmee',
    });
  } catch (error) { return send(reply, error, 'getPublicCohort error:'); }
};

const quizSummaryByStudent = async (studentIds, courseKey) => {
  const map = new Map();
  if (!studentIds.length || !courseKey) return map;
  const res = await query('SELECT user_id, results FROM student_quiz_results WHERE user_id = ANY($1::int[])', [studentIds]);
  for (const row of res.rows) {
    const list = (Array.isArray(row.results) ? row.results : []).filter((r) => String(r.courseId) === String(courseKey));
    if (!list.length) continue;
    const scores = list.map((r) => Number(r.score) || 0);
    map.set(row.user_id, {
      quiz_count: list.length,
      quiz_avg: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      quiz_results: list.slice(0, 20).map((r) => ({ quizTitle: r.quizTitle || '', score: Number(r.score) || 0, date: r.date || null })),
    });
  }
  return map;
};

// Espace privé d'une cohorte.
const getCohort = async (req, reply) => {
  try {
    await refreshStates();
    const { cohort, as, canManage } = await loadAccess(req, toId(req.params.id));
    const id = cohort.id;

    const [sessions, announcements, resources] = await Promise.all([
      query(
        `SELECT id, title, description, type, to_char(session_date, 'YYYY-MM-DD') AS session_date,
                to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, video_url, video_platform, video_status, cancelled_at
           FROM cohort_sessions WHERE cohort_id = $1 ORDER BY session_date, start_time NULLS FIRST`, [id]),
      query(
        `SELECT a.id, a.title, a.content, a.created_at, u.name AS author_name
           FROM cohort_announcements a LEFT JOIN users u ON u.id = a.author_id
          WHERE a.cohort_id = $1 ORDER BY a.created_at DESC LIMIT 100`, [id]),
      query(
        `SELECT id, type, title, description, url, to_char(due_date, 'YYYY-MM-DD') AS due_date, created_at
           FROM cohort_resources WHERE cohort_id = $1 ORDER BY created_at DESC LIMIT 200`, [id]),
    ]);

    const payload = {
      cohort, access: as, canManage,
      sessions: sessions.rows, announcements: announcements.rows, resources: resources.rows,
    };

    if (canManage) {
      const studentsRes = await query(
        `SELECT u.id, u.name, u.email, u.avatar, cs.status, cs.enrolled_at, cs.removed_at, cs.decided_at,
                cp.progress AS progress, cp.note
           FROM cohort_students cs
           JOIN users u ON u.id = cs.student_id
           LEFT JOIN cohort_progress cp ON cp.cohort_id = cs.cohort_id AND cp.student_id = cs.student_id
          WHERE cs.cohort_id = $1
          ORDER BY (cs.status = 'en_attente') DESC, (cs.status = 'confirmee') DESC, u.name`, [id]);
      const quiz = await quizSummaryByStudent(studentsRes.rows.map((s) => s.id), cohort.course_key);
      payload.students = studentsRes.rows.map((s) => ({ ...s, quiz_count: 0, quiz_avg: null, quiz_results: [], ...(quiz.get(s.id) || {}) }));
    } else {
      // Étudiant : les autres membres sans e-mail ni résultats (confidentialité) + sa propre progression.
      const members = await query(
        `SELECT u.id, u.name, u.avatar FROM cohort_students cs JOIN users u ON u.id = cs.student_id
          WHERE cs.cohort_id = $1 AND cs.status = 'confirmee' ORDER BY u.name`, [id]);
      payload.members = members.rows;
      const mine = await query('SELECT progress, note FROM cohort_progress WHERE cohort_id = $1 AND student_id = $2', [id, req.user.id]);
      const quiz = await quizSummaryByStudent([req.user.id], cohort.course_key);
      payload.me = { progress: mine.rows[0]?.progress ?? null, note: mine.rows[0]?.note ?? null, ...(quiz.get(req.user.id) || { quiz_count: 0, quiz_avg: null, quiz_results: [] }) };
    }
    return reply.send(payload);
  } catch (error) { return send(reply, error, 'getCohort error:'); }
};

// ---------- Création / modification (administrateur) ----------

const parseCohortBody = async (body, existing) => {
  const b = body || {};
  const pick = (key, fallback) => (b[key] !== undefined ? b[key] : fallback);
  const type = pick('type', existing?.type);
  if (!TYPES.includes(type)) throw new HttpError(400, 'Type de cohorte invalide (durée déterminée ou permanente).');
  const status = pick('status', existing?.status || 'brouillon');
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Statut invalide.');
  const joinMode = pick('join_mode', existing?.join_mode || 'direct');
  if (!JOIN_MODES.includes(joinMode)) throw new HttpError(400, "Mode d'inscription invalide.");

  const startDate = date(pick('start_date', existing?.start_date), 'La date de début', { required: true });
  let endDate = date(pick('end_date', existing?.end_date), 'La date de fin');
  if (type === 'fixed') {
    if (!endDate) throw new HttpError(400, 'La date de fin est obligatoire pour une cohorte à durée déterminée.');
    if (endDate < startDate) throw new HttpError(400, 'La date de fin doit être postérieure à la date de début.');
  } else {
    endDate = null; // une cohorte permanente n'a pas de date de fin
  }

  const capacity = Number(pick('capacity', existing?.capacity));
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) throw new HttpError(400, 'La capacité doit être un entier entre 1 et 10000.');
  const price = Number(pick('price', existing?.price ?? 0));
  if (!Number.isFinite(price) || price < 0 || price > 1000000) throw new HttpError(400, 'Le tarif doit être un nombre positif ou nul.');

  let teacherId = pick('teacher_id', existing?.teacher_id ?? null);
  teacherId = teacherId === '' || teacherId === null ? null : toId(teacherId);
  const teacherIds = b.teacher_ids !== undefined
    ? [...new Set((Array.isArray(b.teacher_ids) ? b.teacher_ids : []).map(toId))].filter((t) => t !== teacherId)
    : null; // null : liste des co-formateurs inchangée
  const toCheck = [...(teacherId ? [teacherId] : []), ...(teacherIds || [])];
  if (toCheck.length) {
    const t = await query("SELECT id FROM users WHERE id = ANY($1::int[]) AND role = 'teacher'", [toCheck]);
    if (t.rowCount !== toCheck.length) throw new HttpError(400, 'Un des formateurs choisis est introuvable.');
  }

  const auto = Boolean(pick('auto_close_registrations', existing?.auto_close_registrations ?? false));
  const deadline = date(pick('registration_deadline', existing?.registration_deadline), "L'échéance des inscriptions");
  if (auto && !deadline) throw new HttpError(400, "Indique l'échéance de fermeture automatique des inscriptions.");

  return {
    name: text(pick('name', existing?.name), 255, 'Le nom', { required: true }),
    description: text(pick('description', existing?.description), 5000, 'La description'),
    program: text(pick('program', existing?.program), 5000, 'Le programme'),
    conditions: text(pick('conditions', existing?.conditions), 3000, "Les conditions d'inscription"),
    type, status, teacherId, teacherIds, startDate, endDate, capacity, price, joinMode,
    courseKey: text(pick('course_key', existing?.course_key), 120, 'La formation'),
    courseTitle: text(pick('course_title', existing?.course_title), 255, 'Le titre de la formation'),
    registrationsOpen: Boolean(pick('registrations_open', existing?.registrations_open ?? true)),
    auto, deadline,
  };
};

const saveCoTeachers = async (client, cohortId, ids) => {
  if (ids === null) return;
  await client.query('DELETE FROM cohort_teachers WHERE cohort_id = $1', [cohortId]);
  for (const teacherId of ids) {
    await client.query('INSERT INTO cohort_teachers (cohort_id, teacher_id) VALUES ($1, $2)', [cohortId, teacherId]);
  }
};

const createCohort = async (req, reply) => {
  const client = await pool.connect();
  try {
    const c = await parseCohortBody(req.body, null);
    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO cohorts (name, description, type, course_key, course_title, teacher_id, start_date, end_date,
                            capacity, status, registrations_open, auto_close_registrations, registration_deadline,
                            join_mode, price, program, conditions, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
      [c.name, c.description, c.type, c.courseKey, c.courseTitle, c.teacherId, c.startDate, c.endDate,
       c.capacity, c.status, c.registrationsOpen, c.auto, c.deadline, c.joinMode, c.price, c.program, c.conditions, req.user.id]
    );
    await saveCoTeachers(client, res.rows[0].id, c.teacherIds);
    await client.query('COMMIT');
    const full = await query(`SELECT ${COHORT_SELECT} WHERE c.id = $1`, [res.rows[0].id]);
    return reply.code(201).send({ cohort: shapeCohort(full.rows[0]) });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return send(reply, error, 'createCohort error:');
  } finally { client.release(); }
};

const updateCohort = async (req, reply) => {
  const client = await pool.connect();
  try {
    const id = toId(req.params.id);
    const existingRes = await query(`SELECT ${COHORT_SELECT} WHERE c.id = $1`, [id]);
    if (!existingRes.rowCount) throw new HttpError(404, 'Cohorte introuvable.');
    const existing = existingRes.rows[0];
    const c = await parseCohortBody(req.body, existing);
    if (c.capacity < existing.student_count) {
      throw new HttpError(409, `La capacité ne peut pas être inférieure au nombre d'étudiants inscrits (${existing.student_count}).`);
    }
    await client.query('BEGIN');
    await client.query(
      `UPDATE cohorts SET name=$1, description=$2, type=$3, course_key=$4, course_title=$5, teacher_id=$6, start_date=$7,
              end_date=$8, capacity=$9, status=$10, registrations_open=$11, auto_close_registrations=$12,
              registration_deadline=$13, join_mode=$14, price=$15, program=$16, conditions=$17, updated_at=NOW() WHERE id=$18`,
      [c.name, c.description, c.type, c.courseKey, c.courseTitle, c.teacherId, c.startDate, c.endDate,
       c.capacity, c.status, c.registrationsOpen, c.auto, c.deadline, c.joinMode, c.price, c.program, c.conditions, id]
    );
    await saveCoTeachers(client, id, c.teacherIds);
    await client.query('COMMIT');
    const full = await query(`SELECT ${COHORT_SELECT} WHERE c.id = $1`, [id]);
    return reply.send({ cohort: shapeCohort(full.rows[0]) });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return send(reply, error, 'updateCohort error:');
  } finally { client.release(); }
};

const removeCoverFile = (coverUrl) => {
  const name = path.basename(String(coverUrl || ''));
  if (!COVER_FILE_RE.test(name)) return;
  fs.promises.unlink(path.join(UPLOAD_DIR, name)).catch(() => {});
};

const deleteCohort = async (req, reply) => {
  try {
    const res = await query('DELETE FROM cohorts WHERE id = $1 RETURNING cover_url', [toId(req.params.id)]);
    if (!res.rowCount) throw new HttpError(404, 'Cohorte introuvable.');
    removeCoverFile(res.rows[0].cover_url);
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'deleteCohort error:'); }
};

// ---------- Image de couverture (fichier stocké dans Backend/uploads/cohorts, chemin en base) ----------

const detectImage = (buffer) => {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg' };
  if (buffer.length > 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png' };
  if (buffer.length > 12 && buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WEBP') return { ext: 'webp' };
  return null;
};

const setCover = async (req, reply) => {
  try {
    const id = toId(req.params.id);
    const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || ''));
    if (!match) throw new HttpError(400, 'Image invalide : formats acceptés JPEG, PNG ou WebP.');
    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length > MAX_COVER_BYTES) throw new HttpError(400, 'Image trop lourde (3 Mo maximum).');
    const kind = detectImage(buffer);
    if (!kind) throw new HttpError(400, "Le fichier n'est pas une image valide (JPEG, PNG ou WebP).");

    const current = await query('SELECT cover_url FROM cohorts WHERE id = $1', [id]);
    if (!current.rowCount) throw new HttpError(404, 'Cohorte introuvable.');

    await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
    const fileName = `cohort-${id}-${Date.now()}.${kind.ext}`;
    await fs.promises.writeFile(path.join(UPLOAD_DIR, fileName), buffer);
    const coverUrl = `/uploads/cohorts/${fileName}`;
    await query('UPDATE cohorts SET cover_url = $1, updated_at = NOW() WHERE id = $2', [coverUrl, id]);
    removeCoverFile(current.rows[0].cover_url);
    return reply.send({ cover_url: coverUrl });
  } catch (error) { return send(reply, error, 'setCover error:'); }
};

const deleteCover = async (req, reply) => {
  try {
    const id = toId(req.params.id);
    const current = await query('SELECT cover_url FROM cohorts WHERE id = $1', [id]);
    if (!current.rowCount) throw new HttpError(404, 'Cohorte introuvable.');
    await query('UPDATE cohorts SET cover_url = NULL, updated_at = NOW() WHERE id = $1', [id]);
    removeCoverFile(current.rows[0].cover_url);
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'deleteCover error:'); }
};

// Sert une image de couverture (route publique : les <img> n'envoient pas de jeton).
const serveCover = async (req, reply) => {
  const name = String(req.params.file || '');
  if (!COVER_FILE_RE.test(name)) return reply.code(404).send({ error: 'Image introuvable.' });
  const file = path.join(UPLOAD_DIR, name);
  try {
    await fs.promises.access(file);
  } catch {
    return reply.code(404).send({ error: 'Image introuvable.' });
  }
  const ext = name.split('.').pop();
  const type = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  return reply
    .header('Content-Type', type)
    .header('Cache-Control', 'public, max-age=31536000, immutable')
    .header('Cross-Origin-Resource-Policy', 'cross-origin')
    .send(fs.createReadStream(file));
};

// ---------- Inscriptions ----------

// Inscription transactionnelle : verrou sur la cohorte, pas de doublon, capacité respectée.
// mode « self » : demande de l'étudiant (statut en_attente si validation ou paiement requis, sinon confirmee).
// mode « admin » : inscription directe confirmée par l'administrateur.
const enrollStudent = async ({ cohortId, studentId, by, mode }) => {
  await refreshStates();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cohortRes = await client.query(
      "SELECT *, to_char(registration_deadline, 'YYYY-MM-DD') AS deadline_str, price::float AS price_n FROM cohorts WHERE id = $1 FOR UPDATE", [cohortId]);
    const cohort = cohortRes.rows[0];
    if (!cohort) throw new HttpError(404, 'Cohorte introuvable.');
    if (['archivee', 'terminee'].includes(cohort.status)) throw new HttpError(409, 'Cette cohorte est clôturée ou archivée.');
    if (cohort.status === 'brouillon' && mode === 'self') throw new HttpError(409, "Cette cohorte n'est pas encore ouverte.");
    if (mode === 'self') {
      const closedByDeadline = cohort.auto_close_registrations && cohort.deadline_str && cohort.deadline_str < today();
      if (!cohort.registrations_open || closedByDeadline || !['ouverte', 'en_cours'].includes(cohort.status)) {
        throw new HttpError(409, 'Les inscriptions à cette cohorte sont fermées.');
      }
    }
    const student = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'student'", [studentId]);
    if (!student.rowCount) throw new HttpError(400, 'Étudiant introuvable.');

    const existing = (await client.query('SELECT status FROM cohort_students WHERE cohort_id = $1 AND student_id = $2', [cohortId, studentId])).rows[0];
    if (existing?.status === 'confirmee') throw new HttpError(409, 'Cet étudiant est déjà inscrit à cette cohorte.');
    if (mode === 'self') {
      if (existing?.status === 'en_attente') throw new HttpError(409, 'Ta demande est déjà en attente de validation.');
      if (existing?.status === 'refusee') throw new HttpError(409, 'Ta demande d’inscription a été refusée par l’administration.');
    }

    const count = await client.query("SELECT COUNT(*)::int AS n FROM cohort_students WHERE cohort_id = $1 AND status = 'confirmee'", [cohortId]);
    if (count.rows[0].n >= cohort.capacity) throw new HttpError(409, 'La cohorte est complète.');

    const needsValidation = mode === 'self' && (cohort.join_mode === 'validation' || cohort.price_n > 0);
    const status = needsValidation ? 'en_attente' : 'confirmee';
    await client.query(
      `INSERT INTO cohort_students (cohort_id, student_id, status, enrolled_by, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (cohort_id, student_id)
       DO UPDATE SET status = EXCLUDED.status, removed_at = NULL, enrolled_at = NOW(),
                     enrolled_by = EXCLUDED.enrolled_by, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at`,
      [cohortId, studentId, status, by, needsValidation ? null : by, needsValidation ? null : new Date()]
    );
    await client.query('COMMIT');
    return { status, paid: cohort.price_n > 0 };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

const addStudent = async (req, reply) => {
  try {
    await enrollStudent({ cohortId: toId(req.params.id), studentId: toId(req.body?.studentId), by: req.user.id, mode: 'admin' });
    return reply.code(201).send({ ok: true });
  } catch (error) { return send(reply, error, 'addStudent error:'); }
};

const joinCohort = async (req, reply) => {
  try {
    const result = await enrollStudent({ cohortId: toId(req.params.id), studentId: req.user.id, by: req.user.id, mode: 'self' });
    const message = result.status === 'confirmee'
      ? 'Inscription confirmée : tu fais maintenant partie de la cohorte.'
      : result.paid
        ? 'Demande envoyée : ton inscription sera confirmée après validation du paiement par l’administration.'
        : 'Demande envoyée : ton inscription est en attente de validation par l’administration.';
    return reply.code(201).send({ status: result.status, message });
  } catch (error) { return send(reply, error, 'joinCohort error:'); }
};

// L'étudiant annule sa demande ou son inscription (la ligne est conservée : historique).
const cancelJoin = async (req, reply) => {
  try {
    const res = await query(
      `UPDATE cohort_students SET status = 'annulee', removed_at = NOW()
        WHERE cohort_id = $1 AND student_id = $2 AND status IN ('en_attente', 'confirmee')`,
      [toId(req.params.id), req.user.id]
    );
    if (!res.rowCount) throw new HttpError(404, 'Aucune inscription à annuler.');
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'cancelJoin error:'); }
};

// Administrateur : valider (confirmee), refuser (refusee) ou annuler (annulee) une inscription.
const setEnrollmentStatus = async (req, reply) => {
  const client = await pool.connect();
  try {
    const cohortId = toId(req.params.id);
    const studentId = toId(req.params.studentId);
    const status = req.body?.status;
    if (!['confirmee', 'refusee', 'annulee'].includes(status)) throw new HttpError(400, 'Statut invalide.');
    await refreshStates();
    await client.query('BEGIN');
    const cohort = (await client.query('SELECT capacity, status FROM cohorts WHERE id = $1 FOR UPDATE', [cohortId])).rows[0];
    if (!cohort) throw new HttpError(404, 'Cohorte introuvable.');
    const row = (await client.query('SELECT status FROM cohort_students WHERE cohort_id = $1 AND student_id = $2', [cohortId, studentId])).rows[0];
    if (!row) throw new HttpError(404, 'Inscription introuvable.');
    if (status === 'confirmee' && row.status !== 'confirmee') {
      if (['archivee', 'terminee'].includes(cohort.status)) throw new HttpError(409, 'Cette cohorte est clôturée ou archivée.');
      const n = (await client.query("SELECT COUNT(*)::int AS n FROM cohort_students WHERE cohort_id = $1 AND status = 'confirmee'", [cohortId])).rows[0].n;
      if (n >= cohort.capacity) throw new HttpError(409, 'La capacité maximale de la cohorte est atteinte.');
    }
    await client.query(
      `UPDATE cohort_students SET status = $3::varchar, decided_by = $4, decided_at = NOW(),
              removed_at = CASE WHEN $3::varchar = 'confirmee' THEN NULL ELSE COALESCE(removed_at, NOW()) END
        WHERE cohort_id = $1 AND student_id = $2`,
      [cohortId, studentId, status, req.user.id]
    );
    await client.query('COMMIT');
    return reply.send({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return send(reply, error, 'setEnrollmentStatus error:');
  } finally { client.release(); }
};

// Retrait par l'administrateur : statut « annulee » (historique conservé).
const removeStudent = async (req, reply) => {
  try {
    const res = await query(
      `UPDATE cohort_students SET status = 'annulee', removed_at = NOW(), decided_by = $3, decided_at = NOW()
        WHERE cohort_id = $1 AND student_id = $2 AND status IN ('en_attente', 'confirmee')`,
      [toId(req.params.id), toId(req.params.studentId), req.user.id]
    );
    if (!res.rowCount) throw new HttpError(404, 'Inscription introuvable.');
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'removeStudent error:'); }
};

const setProgress = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const studentId = toId(req.params.studentId);
    const progress = Number(req.body?.progress);
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) throw new HttpError(400, 'La progression doit être un entier entre 0 et 100.');
    const member = await query("SELECT 1 FROM cohort_students WHERE cohort_id = $1 AND student_id = $2 AND status = 'confirmee'", [cohort.id, studentId]);
    if (!member.rowCount) throw new HttpError(404, 'Cet étudiant ne fait pas partie de la cohorte.');
    await query(
      `INSERT INTO cohort_progress (cohort_id, student_id, progress, note, updated_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (cohort_id, student_id)
       DO UPDATE SET progress = EXCLUDED.progress, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [cohort.id, studentId, progress, text(req.body?.note, 1000, 'La remarque'), req.user.id]
    );
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'setProgress error:'); }
};

// ---------- Séances, annonces, ressources (administrateur ou formateur affecté) ----------

const createSession = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const b = req.body || {};
    const type = SESSION_TYPES.includes(b.type) ? b.type : 'live';
    const start = time(b.start_time, "L'heure de début");
    const end = time(b.end_time, "L'heure de fin");
    if (start && end && end <= start) throw new HttpError(400, "L'heure de fin doit être postérieure à l'heure de début.");
    const sessionDate = date(b.session_date, 'La date', { required: true });
    if (cohort.type === 'fixed' && (sessionDate < cohort.start_date || sessionDate > cohort.end_date)) {
      throw new HttpError(400, 'La séance doit avoir lieu pendant la période de la cohorte.');
    }
    const platform = String(b.video_platform || '').trim();
    const useApi = Boolean(platform) && platform !== 'external';
    if (useApi && !videoManager.isPlatform(platform)) throw new HttpError(400, 'Plateforme de visioconférence inconnue.');
    // Un lien saisi à la main n'est conservé que sans plateforme API : jamais mélangé avec une réunion créée par API.
    const manualUrl = useApi ? null : url(b.video_url, 'Le lien de visioconférence');
    const res = await query(
      `INSERT INTO cohort_sessions (cohort_id, title, description, type, session_date, start_time, end_time, video_url, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, title`,
      [cohort.id, text(b.title, 255, 'Le titre', { required: true }), text(b.description, 3000, 'La description'),
       type, sessionDate, start, end, manualUrl, req.user.id]
    );
    const created = { ...res.rows[0], start_time: start, end_time: end };
    if (useApi) {
      try {
        await videoManager.provision(created, platform);
      } catch (videoError) {
        // La plateforme a échoué : la séance n'est PAS créée (aucune séance fantôme, aucun faux lien).
        await query('DELETE FROM cohort_sessions WHERE id = $1', [created.id]);
        throw videoError;
      }
    }
    notifyCohort(cohort.id, { type: 'session_new', title: 'Nouvelle séance programmée', body: `« ${created.title} » le ${sessionDate}${start ? ` à ${start}` : ''} (${cohort.name}).`, link: '/dashboard/student/seances', sessionId: created.id });
    return reply.code(201).send({ id: created.id, video_platform: useApi ? platform : null });
  } catch (error) { return send(reply, error, 'createSession error:'); }
};

const deleteSession = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const res = await query('DELETE FROM cohort_sessions WHERE id = $1 AND cohort_id = $2 RETURNING title, cancelled_at', [toId(req.params.itemId), cohort.id]);
    if (!res.rowCount) throw new HttpError(404, 'Séance introuvable.');
    // Une séance supprimée est signalée comme annulée (sauf si elle l'était déjà).
    const gone = res.rows[0];
    if (!gone.cancelled_at) notifyCohort(cohort.id, { type: 'session_cancelled', title: 'Séance annulée', body: `La séance « ${gone.title} » (${cohort.name}) a été annulée.` });
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'deleteSession error:'); }
};

// Modification d'une séance : notifie les étudiants confirmés si le titre, la date ou l'horaire change.
const updateSession = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const id = toId(req.params.itemId);
    const { rows: [cur] } = await query(
      `SELECT title, description, to_char(session_date, 'YYYY-MM-DD') AS session_date, to_char(start_time, 'HH24:MI') AS start_time,
              to_char(end_time, 'HH24:MI') AS end_time, cancelled_at FROM cohort_sessions WHERE id = $1 AND cohort_id = $2`, [id, cohort.id]);
    if (!cur) throw new HttpError(404, 'Séance introuvable.');
    if (cur.cancelled_at) throw new HttpError(409, 'Une séance annulée ne peut plus être modifiée.');
    const b = req.body || {};
    const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
    const title = has('title') ? text(b.title, 255, 'Le titre', { required: true }) : cur.title;
    const description = has('description') ? text(b.description, 3000, 'La description') : cur.description;
    const sessionDate = has('session_date') ? date(b.session_date, 'La date', { required: true }) : cur.session_date;
    const start = has('start_time') ? time(b.start_time, "L'heure de début") : cur.start_time;
    const end = has('end_time') ? time(b.end_time, "L'heure de fin") : cur.end_time;
    if (start && end && end <= start) throw new HttpError(400, "L'heure de fin doit être postérieure à l'heure de début.");
    if (cohort.type === 'fixed' && (sessionDate < cohort.start_date || sessionDate > cohort.end_date)) throw new HttpError(400, 'La séance doit avoir lieu pendant la période de la cohorte.');
    const changedWhen = sessionDate !== cur.session_date || (start || '') !== (cur.start_time || '');
    await query(
      'UPDATE cohort_sessions SET title = $1, description = $2, session_date = $3, start_time = $4, end_time = $5, reminder_sent_at = CASE WHEN $6 THEN NULL ELSE reminder_sent_at END WHERE id = $7',
      [title, description, sessionDate, start, end, changedWhen, id]);
    if (title !== cur.title || changedWhen || (end || '') !== (cur.end_time || '')) {
      notifyCohort(cohort.id, { type: 'session_updated', title: 'Séance modifiée', body: `« ${title} » : ${sessionDate}${start ? ` à ${start}` : ''} (${cohort.name}).`, link: '/dashboard/student/seances', sessionId: id });
    }
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'updateSession error:'); }
};

// Annulation : la séance reste dans l'historique, mais plus aucun lien de connexion n'est délivré.
const cancelSession = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const id = toId(req.params.itemId);
    const res = await query('UPDATE cohort_sessions SET cancelled_at = NOW() WHERE id = $1 AND cohort_id = $2 AND cancelled_at IS NULL RETURNING title', [id, cohort.id]);
    if (!res.rowCount) throw new HttpError(404, 'Séance introuvable ou déjà annulée.');
    notifyCohort(cohort.id, { type: 'session_cancelled', title: 'Séance annulée', body: `La séance « ${res.rows[0].title} » (${cohort.name}) a été annulée.`, link: '/dashboard/student/seances', sessionId: id });
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'cancelSession error:'); }
};

const createAnnouncement = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const b = req.body || {};
    const res = await query(
      'INSERT INTO cohort_announcements (cohort_id, author_id, title, content) VALUES ($1,$2,$3,$4) RETURNING id',
      [cohort.id, req.user.id, text(b.title, 255, 'Le titre', { required: true }), text(b.content, 5000, 'Le message', { required: true })]
    );
    return reply.code(201).send({ id: res.rows[0].id });
  } catch (error) { return send(reply, error, 'createAnnouncement error:'); }
};

const deleteAnnouncement = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const res = await query('DELETE FROM cohort_announcements WHERE id = $1 AND cohort_id = $2', [toId(req.params.itemId), cohort.id]);
    if (!res.rowCount) throw new HttpError(404, 'Annonce introuvable.');
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'deleteAnnouncement error:'); }
};

const createResource = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const b = req.body || {};
    const type = RESOURCE_TYPES.includes(b.type) ? b.type : 'cours';
    const res = await query(
      `INSERT INTO cohort_resources (cohort_id, type, title, description, url, due_date, author_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [cohort.id, type, text(b.title, 255, 'Le titre', { required: true }), text(b.description, 3000, 'La description'),
       url(b.url, 'Le lien'), date(b.due_date, 'La date limite'), req.user.id]
    );
    return reply.code(201).send({ id: res.rows[0].id });
  } catch (error) { return send(reply, error, 'createResource error:'); }
};

const deleteResource = async (req, reply) => {
  try {
    const { cohort } = await requireManage(req);
    const res = await query('DELETE FROM cohort_resources WHERE id = $1 AND cohort_id = $2', [toId(req.params.itemId), cohort.id]);
    if (!res.rowCount) throw new HttpError(404, 'Élément introuvable.');
    return reply.send({ ok: true });
  } catch (error) { return send(reply, error, 'deleteResource error:'); }
};

// ---------- Statistiques (administrateur) : uniquement des données réelles ----------

const getStats = async (req, reply) => {
  try {
    await refreshStates();
    const res = await query(
      `SELECT c.id, c.name, c.type, c.status, c.capacity, c.course_key,
              (SELECT COUNT(*) FROM cohort_students s WHERE s.cohort_id = c.id AND s.status = 'confirmee')::int AS student_count,
              (SELECT COUNT(*) FROM cohort_students s WHERE s.cohort_id = c.id AND s.status = 'en_attente')::int AS pending_count,
              (SELECT ROUND(AVG(p.progress))::int FROM cohort_progress p
                 JOIN cohort_students s ON s.cohort_id = p.cohort_id AND s.student_id = p.student_id AND s.status = 'confirmee'
                WHERE p.cohort_id = c.id) AS avg_progress,
              ((SELECT COUNT(*) FROM cohort_sessions x WHERE x.cohort_id = c.id)
               + (SELECT COUNT(*) FROM cohort_announcements x WHERE x.cohort_id = c.id)
               + (SELECT COUNT(*) FROM cohort_resources x WHERE x.cohort_id = c.id))::int AS activity
         FROM cohorts c`
    );
    const cohorts = res.rows;

    // Moyenne des quiz des membres sur la formation de la cohorte.
    const members = await query("SELECT cohort_id, student_id FROM cohort_students WHERE status = 'confirmee'");
    const byStudent = new Map();
    const quizRows = await query('SELECT user_id, results FROM student_quiz_results WHERE user_id = ANY($1::int[])', [[...new Set(members.rows.map((m) => m.student_id))]]);
    for (const row of quizRows.rows) byStudent.set(row.user_id, Array.isArray(row.results) ? row.results : []);
    const scoresByCohort = new Map();
    for (const m of members.rows) {
      const cohort = cohorts.find((c) => c.id === m.cohort_id);
      if (!cohort?.course_key) continue;
      for (const r of byStudent.get(m.student_id) || []) {
        if (String(r.courseId) !== String(cohort.course_key)) continue;
        if (!scoresByCohort.has(cohort.id)) scoresByCohort.set(cohort.id, []);
        scoresByCohort.get(cohort.id).push(Number(r.score) || 0);
      }
    }
    const perCohort = cohorts.map((c) => {
      const scores = scoresByCohort.get(c.id) || [];
      return { ...c, quiz_avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
    });

    const live = cohorts.filter((c) => ['ouverte', 'en_cours'].includes(c.status));
    const withProgress = cohorts.filter((c) => c.avg_progress !== null && c.student_count > 0);
    const totals = {
      total: cohorts.length,
      actives: live.length,
      en_cours: cohorts.filter((c) => c.status === 'en_cours').length,
      permanent: cohorts.filter((c) => c.type === 'permanent').length,
      fixed: cohorts.filter((c) => c.type === 'fixed').length,
      students: cohorts.reduce((sum, c) => sum + c.student_count, 0),
      pending: cohorts.reduce((sum, c) => sum + c.pending_count, 0),
      completes: live.filter((c) => c.student_count >= c.capacity).length,
      places_left: live.reduce((sum, c) => sum + Math.max(0, c.capacity - c.student_count), 0),
      avg_progress: withProgress.length
        ? Math.round(withProgress.reduce((sum, c) => sum + c.avg_progress * c.student_count, 0) / withProgress.reduce((sum, c) => sum + c.student_count, 0))
        : null,
    };
    // Évolution des demandes et des inscriptions confirmées sur 12 mois (dates réelles).
    const evo = await query(
      `SELECT to_char(date_trunc('month', enrolled_at), 'YYYY-MM') AS month,
              COUNT(*)::int AS requests,
              COUNT(*) FILTER (WHERE status = 'confirmee')::int AS confirmed
         FROM cohort_students
        WHERE enrolled_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
        GROUP BY 1 ORDER BY 1`
    );
    return reply.send({ totals, cohorts: perCohort, evolution: evo.rows });
  } catch (error) { return send(reply, error, 'cohort stats error:'); }
};

// Toutes les adhésions (demandes comprises) avec l'étudiant et la cohorte : pages « Demandes » et « Étudiants inscrits ».
const listMemberships = async (req, reply) => {
  try {
    await refreshStates();
    const res = await query(
      `SELECT cs.id, cs.cohort_id, cs.student_id, cs.status, cs.enrolled_at, cs.decided_at, cs.removed_at,
              u.name AS student_name, u.email AS student_email, u.avatar AS student_avatar,
              c.name AS cohort_name, c.status AS cohort_status, c.course_title,
              cp.progress
         FROM cohort_students cs
         JOIN users u ON u.id = cs.student_id
         JOIN cohorts c ON c.id = cs.cohort_id
         LEFT JOIN cohort_progress cp ON cp.cohort_id = cs.cohort_id AND cp.student_id = cs.student_id
        ORDER BY cs.enrolled_at DESC`
    );
    return reply.send({ memberships: res.rows });
  } catch (error) { return send(reply, error, 'list memberships error:'); }
};

// Séances de toutes les cohortes (calendrier administrateur).
const listCalendar = async (req, reply) => {
  try {
    const res = await query(
      `SELECT x.id, x.cohort_id, x.title, x.description, x.type, to_char(x.session_date, 'YYYY-MM-DD') AS session_date,
              to_char(x.start_time, 'HH24:MI') AS start_time, to_char(x.end_time, 'HH24:MI') AS end_time, x.video_url, x.video_platform, x.video_status,
              c.name AS cohort_name, c.teacher_id, t.name AS teacher_name
         FROM cohort_sessions x
         JOIN cohorts c ON c.id = x.cohort_id
         LEFT JOIN users t ON t.id = c.teacher_id
        ORDER BY x.session_date, x.start_time NULLS FIRST`
    );
    return reply.send({ sessions: res.rows });
  } catch (error) { return send(reply, error, 'cohort calendar error:'); }
};

// Annonces et devoirs/quiz de toutes les cohortes (administration : pages Communication et Évaluations).
const listAllAnnouncements = async (req, reply) => {
  try {
    const res = await query(
      `SELECT a.id, a.cohort_id, a.title, a.content, a.created_at, c.name AS cohort_name, u.name AS author_name
         FROM cohort_announcements a JOIN cohorts c ON c.id = a.cohort_id LEFT JOIN users u ON u.id = a.author_id
        ORDER BY a.created_at DESC LIMIT 200`
    );
    return reply.send({ announcements: res.rows });
  } catch (error) { return send(reply, error, 'list announcements error:'); }
};
const listAllResources = async (req, reply) => {
  try {
    const res = await query(
      `SELECT r.id, r.cohort_id, r.type, r.title, r.description, r.url, to_char(r.due_date, 'YYYY-MM-DD') AS due_date, r.created_at,
              c.name AS cohort_name, u.name AS author_name
         FROM cohort_resources r JOIN cohorts c ON c.id = r.cohort_id LEFT JOIN users u ON u.id = r.author_id
        ORDER BY r.created_at DESC LIMIT 300`
    );
    return reply.send({ resources: res.rows });
  } catch (error) { return send(reply, error, 'list resources error:'); }
};

module.exports = {
  listAllAnnouncements, listAllResources,
  listMemberships, listCalendar,
  listCohorts, listAvailable, getPublicCohort, getCohort, createCohort, updateCohort, deleteCohort,
  setCover, deleteCover, serveCover,
  addStudent, joinCohort, cancelJoin, setEnrollmentStatus, removeStudent, setProgress,
  createSession, updateSession, cancelSession, deleteSession, createAnnouncement, deleteAnnouncement, createResource, deleteResource,
  getStats,
};
