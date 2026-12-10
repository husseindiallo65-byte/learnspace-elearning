const { query } = require('../config/database');

const getLastChapter = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { id: courseId } = req.params;

    const result = await query(`
      SELECT e.last_chapter_id
      FROM enrollments e
      WHERE e.user_id = $1 AND e.course_id = $2
    `, [userId, courseId]);

    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Inscription non trouvée.' });
    }

    return reply.send({ last_chapter_id: result.rows[0].last_chapter_id });
  } catch (error) {
    console.error('Get last chapter error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération du dernier chapitre.' });
  }
};

const saveLastChapter = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { id: courseId } = req.params;
    const { chapter_id } = req.body;

    if (!chapter_id) {
      return reply.code(400).send({ error: 'ID du chapitre requis.' });
    }

    // Check if enrollment exists
    const enrollmentRes = await query(
      'SELECT id FROM enrollments WHERE user_id = $1 AND course_id = $2',
      [userId, courseId]
    );

    if (enrollmentRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Inscription non trouvée.' });
    }

    await query(
      'UPDATE enrollments SET last_chapter_id = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2 AND course_id = $3',
      [chapter_id, userId, courseId]
    );

    return reply.send({ message: 'Dernier chapitre mis à jour.', last_chapter_id: chapter_id });
  } catch (error) {
    console.error('Save last chapter error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la sauvegarde du dernier chapitre.' });
  }
};

module.exports = {
  getLastChapter,
  saveLastChapter
};