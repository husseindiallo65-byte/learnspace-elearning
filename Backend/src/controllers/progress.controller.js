const { query } = require('../config/database');

const getProgress = async (req, reply) => {
  try {
    const userId = req.user.id;
    const result = await query(`
      SELECT e.course_id, e.progress, e.completed_chapters
      FROM enrollments e
      WHERE e.user_id = $1
    `, [userId]);

    // Transform to object keyed by course_id
    const progressMap = {};
    result.rows.forEach(row => {
      progressMap[row.course_id] = row.completed_chapters || [];
    });

    return reply.send({ progress: progressMap });
  } catch (error) {
    console.error('Get progress error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération de la progression.' });
  }
};

const saveProgress = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { progress } = req.body; // { courseId: [chapterIds] }

    if (!progress || typeof progress !== 'object') {
      return reply.code(400).send({ error: 'Format de progression invalide.' });
    }

    for (const [courseId, chapters] of Object.entries(progress)) {
      await query(
        `UPDATE enrollments SET completed_chapters = $1, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $2 AND course_id = $3`,
        [JSON.stringify(chapters), userId, courseId]
      );
    }

    return reply.send({ message: 'Progression sauvegardée.' });
  } catch (error) {
    console.error('Save progress error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la sauvegarde de la progression.' });
  }
};

const completeLesson = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { lesson_id } = req.body;

    if (!lesson_id) {
      return reply.code(400).send({ error: 'ID de leçon requis.' });
    }

    // Find the course and enrollment for this lesson
    const lessonRes = await query(
      `SELECT m.course_id FROM lessons l
       JOIN modules m ON l.module_id = m.id
       WHERE l.id = $1`,
      [lesson_id]
    );

    if (lessonRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Leçon non trouvée.' });
    }

    const courseId = lessonRes.rows[0].course_id;

    // Get current enrollment
    const enrollmentRes = await query(
      'SELECT completed_chapters FROM enrollments WHERE user_id = $1 AND course_id = $2',
      [userId, courseId]
    );

    if (enrollmentRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Inscription non trouvée.' });
    }

    const completedChapters = enrollmentRes.rows[0].completed_chapters || [];

    // Find the chapter containing this lesson
    const chapterRes = await query(
      'SELECT module_id FROM lessons WHERE id = $1',
      [lesson_id]
    );

    if (chapterRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Chapitre non trouvé pour cette leçon.' });
    }

    const moduleId = chapterRes.rows[0].module_id;

    // Add module/chapter to completed if not already there
    if (!completedChapters.includes(moduleId)) {
      completedChapters.push(moduleId);

      // Calculate progress percentage
      const totalModulesRes = await query(
        'SELECT COUNT(*) as count FROM modules WHERE course_id = $1',
        [courseId]
      );
      const totalModules = parseInt(totalModulesRes.rows[0].count);
      const progress = totalModules > 0 ? Math.round((completedChapters.length / totalModules) * 100) : 0;

      const completed = progress === 100;

      await query(
        `UPDATE enrollments SET completed_chapters = $1, progress = $2, completed = $3, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $4 AND course_id = $5`,
        [JSON.stringify(completedChapters), progress, completed, userId, courseId]
      );
    }

    return reply.send({ message: 'Leçon marquée comme terminée.', completedChapters });
  } catch (error) {
    console.error('Complete lesson error:', error);
    return reply.code(500).send({ error: 'Erreur lors du marquage de la leçon.' });
  }
};

module.exports = {
  getProgress,
  saveProgress,
  completeLesson
};