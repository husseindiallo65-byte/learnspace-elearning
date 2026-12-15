const { query } = require('../config/database');

const getEnrollments = async (req, reply) => {
  try {
    const userId = req.user.id;
    const result = await query(`
      SELECT e.*, c.title as course_title, c.image as course_image, c.slug as course_slug
      FROM enrollments e
      JOIN courses c ON e.course_id = c.id
      WHERE e.user_id = $1
    `, [userId]);

    return reply.send({ enrollments: result.rows });
  } catch (error) {
    console.error('Get enrollments error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération des inscriptions.' });
  }
};

const enrollCourse = async (req, reply) => {
  try {
    const userId = req.user.id;
    const course_id = Number(req.body?.course_id);

    if (!Number.isInteger(course_id) || course_id <= 0) {
      return reply.code(400).send({ error: 'ID du cours requis.' });
    }
    // Le cours doit exister et être publié (les brouillons ne sont pas ouverts à l'inscription).
    const course = await query('SELECT id FROM courses WHERE id = $1 AND published IS NOT FALSE', [course_id]);
    if (!course.rows.length) return reply.code(404).send({ error: 'Cours introuvable.' });

    const existing = await query(
      'SELECT id FROM enrollments WHERE user_id = $1 AND course_id = $2',
      [userId, course_id]
    );

    if (existing.rows.length > 0) {
      return reply.code(409).send({ error: 'Vous êtes déjà inscrit à ce cours.' });
    }

    const result = await query(
      'INSERT INTO enrollments (user_id, course_id, progress, completed) VALUES ($1, $2, $3, $4) RETURNING *',
      [userId, course_id, 0, false]
    );

    return reply.code(201).send({ message: 'Inscription réussie', enrollment: result.rows[0] });
  } catch (error) {
    console.error('Enroll error:', error);
    return reply.code(500).send({ error: 'Erreur lors de l\'inscription au cours.' });
  }
};

const removeEnrollment = async (req, reply) => {
  try {
    const result = await query(
      'DELETE FROM enrollments WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Inscription introuvable.' });
    }
    return reply.send({ message: 'Inscription retirée.' });
  } catch (error) {
    console.error('Remove enrollment error:', error);
    return reply.code(500).send({ error: "Erreur lors de la suppression de l'inscription." });
  }
};

module.exports = {
  getEnrollments,
  enrollCourse,
  removeEnrollment
};
