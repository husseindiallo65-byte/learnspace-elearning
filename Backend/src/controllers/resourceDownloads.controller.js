const { query } = require('../config/database');

const getResourceDownloads = async (req, reply) => {
  try {
    const userId = req.user.id;
    const result = await query(`
      SELECT rd.*, c.title as course_title, m.title as module_title, l.title as lesson_title
      FROM resource_downloads rd
      JOIN courses c ON rd.course_id = c.id
      JOIN modules m ON rd.module_id = m.id
      LEFT JOIN lessons l ON rd.lesson_id = l.id
      WHERE rd.user_id = $1
      ORDER BY rd.downloaded_at DESC
    `, [userId]);

    return reply.send({ downloads: result.rows });
  } catch (error) {
    console.error('Get resource downloads error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération des téléchargements.' });
  }
};

const saveResourceDownload = async (req, reply) => {
  try {
    const userId = req.user.id;
    const { course_id, module_id, resource_id, lesson_id } = req.body;

    if (!course_id || !module_id || !resource_id) {
      return reply.code(400).send({ error: 'course_id, module_id et resource_id sont requis.' });
    }

    // Check if already downloaded
    const existing = await query(
      `SELECT id FROM resource_downloads
       WHERE user_id = $1 AND course_id = $2 AND module_id = $3 AND resource_id = $4`,
      [userId, course_id, module_id, resource_id]
    );

    if (existing.rows.length > 0) {
      // Update download count and timestamp
      await query(
        `UPDATE resource_downloads
         SET download_count = download_count + 1, downloaded_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [existing.rows[0].id]
      );
      return reply.send({ message: 'Téléchargement enregistré (compteur mis à jour).' });
    }

    await query(
      `INSERT INTO resource_downloads (user_id, course_id, module_id, resource_id, lesson_id, download_count)
       VALUES ($1, $2, $3, $4, $5, 1)`,
      [userId, course_id, module_id, resource_id, lesson_id || null]
    );

    return reply.code(201).send({ message: 'Téléchargement enregistré.' });
  } catch (error) {
    console.error('Save resource download error:', error);
    return reply.code(500).send({ error: 'Erreur lors de l\'enregistrement du téléchargement.' });
  }
};

module.exports = {
  getResourceDownloads,
  saveResourceDownload
};