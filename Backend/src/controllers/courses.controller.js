const { query } = require('../config/database');
const redisClient = require('../config/redis');

const getCourses = async (req, reply) => {
  try {
    const cacheKey = 'courses:all';
    if (redisClient.isReady) {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return reply.send({ courses: JSON.parse(cached), cached: true });
      }
    }

    const result = await query(`
      SELECT c.*, cat.name as category_name, u.name as teacher_name
      FROM courses c
      LEFT JOIN categories cat ON c.category_id = cat.id
      LEFT JOIN users u ON c.teacher_id = u.id
      ORDER BY c.created_at DESC
    `);

    if (redisClient.isReady) {
      await redisClient.setEx(cacheKey, 300, JSON.stringify(result.rows)); // 5 min TTL
    }

    return reply.send({ courses: result.rows, cached: false });
  } catch (error) {
    console.error('Get courses error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération des cours.' });
  }
};

const getCourseBySlugOrId = async (req, reply) => {
  try {
    const { identifier } = req.params;
    const isNum = !isNaN(identifier);

    const courseQuery = isNum
      ? 'SELECT c.*, cat.name as category_name, u.name as teacher_name FROM courses c LEFT JOIN categories cat ON c.category_id = cat.id LEFT JOIN users u ON c.teacher_id = u.id WHERE c.id = $1'
      : 'SELECT c.*, cat.name as category_name, u.name as teacher_name FROM courses c LEFT JOIN categories cat ON c.category_id = cat.id LEFT JOIN users u ON c.teacher_id = u.id WHERE c.slug = $1';

    const courseRes = await query(courseQuery, [identifier]);
    if (courseRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Cours non trouvé.' });
    }

    const course = courseRes.rows[0];

    // Fetch modules & lessons
    const modulesRes = await query(
      'SELECT * FROM modules WHERE course_id = $1 ORDER BY "order" ASC',
      [course.id]
    );

    const modules = await Promise.all(
      modulesRes.rows.map(async (mod) => {
        const lessonsRes = await query(
          'SELECT * FROM lessons WHERE module_id = $1 ORDER BY "order" ASC',
          [mod.id]
        );
        return { ...mod, lessons: lessonsRes.rows };
      })
    );

    course.modules = modules;
    return reply.send({ course });
  } catch (error) {
    console.error('Get course detail error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la récupération du cours.' });
  }
};

const createCourse = async (req, reply) => {
  try {
    const { title, slug, description, level, category_id, price, image } = req.body;
    const teacher_id = req.user.id;

    if (!title || !slug) {
      return reply.code(400).send({ error: 'Titre et slug sont obligatoires.' });
    }

    const result = await query(
      `INSERT INTO courses (title, slug, description, level, category_id, teacher_id, price, image)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, slug, description, level, category_id, teacher_id, price || 0, image]
    );

    if (redisClient.isReady) {
      await redisClient.del('courses:all');
    }

    return reply.code(201).send({ course: result.rows[0] });
  } catch (error) {
    console.error('Create course error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la création du cours.' });
  }
};

const updateCourse = async (req, reply) => {
  try {
    const { id } = req.params;
    const { title, description, level, price, published, image } = req.body;

    const result = await query(
      `UPDATE courses SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        level = COALESCE($3, level),
        price = COALESCE($4, price),
        published = COALESCE($5, published),
        image = COALESCE($6, image),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $7 RETURNING *`,
      [title, description, level, price, published, image, id]
    );

    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Cours non trouvé.' });
    }

    if (redisClient.isReady) {
      await redisClient.del('courses:all');
    }

    return reply.send({ course: result.rows[0] });
  } catch (error) {
    console.error('Update course error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la modification du cours.' });
  }
};

const deleteCourse = async (req, reply) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM courses WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Cours non trouvé.' });
    }

    if (redisClient.isReady) {
      await redisClient.del('courses:all');
    }

    return reply.send({ message: 'Cours supprimé avec succès.' });
  } catch (error) {
    console.error('Delete course error:', error);
    return reply.code(500).send({ error: 'Erreur lors de la suppression du cours.' });
  }
};

module.exports = {
  getCourses,
  getCourseBySlugOrId,
  createCourse,
  updateCourse,
  deleteCourse
};
