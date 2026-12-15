const { query } = require('../config/database');

const MAX_QUIZ_ROWS = 500;

// Aperçu de l'espace enseignant : ses cours (base de données), leurs inscrits
// et les résultats de quiz des étudiants pour ses cours.
// `courseIds` (liste séparée par des virgules) permet d'ajouter des formations du
// catalogue local (identifiants texte) dont l'enseignant est le formateur.
const getOverview = async (req, reply) => {
  try {
    const teacherId = req.user.id;

    const coursesRes = await query(
      `SELECT c.id, c.title, c.slug, c.description, c.level, c.image, c.published, c.created_at,
              cat.name AS category_name
         FROM courses c
         LEFT JOIN categories cat ON cat.id = c.category_id
        WHERE c.teacher_id = $1
        ORDER BY c.created_at DESC`,
      [teacherId]
    );
    const courses = coursesRes.rows;
    const dbIds = courses.map((course) => course.id);

    let enrollments = [];
    if (dbIds.length) {
      const enrRes = await query(
        `SELECT e.id, e.course_id, e.progress, e.completed, e.enrolled_at,
                u.id AS student_id, u.name AS student_name, u.email AS student_email
           FROM enrollments e
           JOIN users u ON u.id = e.user_id
          WHERE e.course_id = ANY($1::int[])
          ORDER BY e.enrolled_at DESC`,
        [dbIds]
      );
      enrollments = enrRes.rows;
    }

    const extraIds = String(req.query?.courseIds || '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => /^[\w-]{1,80}$/.test(id))
      .slice(0, 50);
    const wanted = new Set([
      ...extraIds,
      ...courses.map((course) => course.slug),
      ...courses.map((course) => String(course.id)),
    ]);

    const quizRes = await query(
      `SELECT q.user_id, u.name, u.email, q.results
         FROM student_quiz_results q
         JOIN users u ON u.id = q.user_id
        WHERE u.role = 'student'`
    );
    const quizResults = [];
    for (const row of quizRes.rows) {
      for (const result of Array.isArray(row.results) ? row.results : []) {
        if (!wanted.has(String(result.courseId))) continue;
        quizResults.push({
          studentId: row.user_id,
          studentName: row.name,
          studentEmail: row.email,
          courseId: String(result.courseId),
          courseTitle: result.courseTitle || '',
          quizTitle: result.quizTitle || '',
          score: Number(result.score) || 0,
          correct: Number(result.correct) || 0,
          total: Number(result.total) || 0,
          date: result.date || null,
        });
      }
    }
    quizResults.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    return reply.send({ courses, enrollments, quizResults: quizResults.slice(0, MAX_QUIZ_ROWS) });
  } catch (error) {
    console.error('Teacher overview error:', error);
    return reply.code(500).send({ error: "Erreur lors de la récupération de l'espace enseignant." });
  }
};

module.exports = { getOverview };
