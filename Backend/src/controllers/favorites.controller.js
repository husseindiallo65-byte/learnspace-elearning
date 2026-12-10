const { query } = require('../config/database');

const getFavorites = async (req, reply) => {
  try {
    const userId = req.user.id;
    const result = await query(`
      SELECT f.course_id
      FROM favorites f
      WHERE f.user_id = $1
    `, [userId]);

    return reply.send({ favorites: result.rows.map(row => row.course_id) });
  } catch (error) {
    console.error('Get favorites error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération des favoris.' });
  }
};

const toggleFavorite = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { course_id } = req.body;

    if (!course_id) {
      return reply.code(400).send({ error: 'ID du cours requis.' });
    }

    // Check if already favorited
    const existing = await query(
      'SELECT id FROM favorites WHERE user_id = $1 AND course_id = $2',
      [userId, course_id]
    );

    if (existing.rows.length > 0) {
      // Remove from favorites
      await query(
        'DELETE FROM favorites WHERE user_id = $1 AND course_id = $2',
        [userId, course_id]
      );
      return reply.send({ message: 'Retiré des favoris', favorited: false });
    } else {
      // Add to favorites
      await query(
        'INSERT INTO favorites (user_id, course_id) VALUES ($1, $2)',
        [userId, course_id]
      );
      return reply.code(201).send({ message: 'Ajouté aux favoris', favorited: true });
    }
  } catch (error) {
    console.error('Toggle favorite error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la modification des favoris.' });
  }
};

module.exports = {
  getFavorites,
  toggleFavorite
};