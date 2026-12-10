const { query } = require('../config/database');

const MAX_RESULTS = 100;

const getQuizResults = async (req, reply) => {
  try {
    const result = await query('SELECT results FROM student_quiz_results WHERE user_id = $1', [req.user.id]);
    return reply.send(result.rows[0]?.results || []);
  } catch (error) {
    console.error('Get quiz results error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération des résultats.' });
  }
};

const saveQuizResults = async (req, reply) => {
  try {
    const results = req.body;
    if (!Array.isArray(results)) {
      return reply.code(400).send({ error: 'Format de résultats invalide.' });
    }
    const clean = results.slice(0, MAX_RESULTS);
    await query(
      `INSERT INTO student_quiz_results (user_id, results) VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET results = EXCLUDED.results, updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, JSON.stringify(clean)]
    );
    return reply.send({ message: 'Résultats sauvegardés.' });
  } catch (error) {
    console.error('Save quiz results error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la sauvegarde des résultats.' });
  }
};

module.exports = { getQuizResults, saveQuizResults };
