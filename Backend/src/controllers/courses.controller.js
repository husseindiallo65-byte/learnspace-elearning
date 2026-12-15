const { query } = require('../config/database');
const redisClient = require('../config/redis');
const { normalizeRole } = require('../config/roles');

const isStaff = (user) => ['admin', 'teacher'].includes(normalizeRole(user?.role));
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : null);
const LEVELS = ['Débutant', 'Intermédiaire', 'Avancé', 'beginner', 'intermediate', 'advanced'];

const getCourses = async (req, reply) => {
  try {
    // Le public ne voit que les formations publiées ; les brouillons sont réservés au personnel (cache séparé).
    const staff = isStaff(req.user);
    const cacheKey = staff ? 'courses:all' : 'courses:public';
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
      ${staff ? '' : 'WHERE c.published IS NOT FALSE'}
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
    const isNum = /^\d{1,10}$/.test(identifier);

    const courseQuery = isNum
      ? 'SELECT c.*, cat.name as category_name, u.name as teacher_name FROM courses c LEFT JOIN categories cat ON c.category_id = cat.id LEFT JOIN users u ON c.teacher_id = u.id WHERE c.id = $1'
      : 'SELECT c.*, cat.name as category_name, u.name as teacher_name FROM courses c LEFT JOIN categories cat ON c.category_id = cat.id LEFT JOIN users u ON c.teacher_id = u.id WHERE c.slug = $1';

    const courseRes = await query(courseQuery, [identifier]);
    if (courseRes.rows.length === 0) {
      return reply.code(404).send({ error: 'Cours non trouvé.' });
    }

    const course = courseRes.rows[0];
    // Brouillon : visible uniquement par l'administrateur et par le formateur propriétaire.
    if (course.published === false && !(normalizeRole(req.user?.role) === 'admin' || (isStaff(req.user) && course.teacher_id === req.user.id))) {
      return reply.code(404).send({ error: 'Cours non trouvé.' });
    }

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
    const b = req.body || {};
    const title = text(b.title, 200);
    const slug = text(b.slug, 120);
    const { description, level, category_id, image } = b;
    const price = Number(b.price || 0);
    const teacher_id = req.user.id;

    if (!title || !slug) {
      return reply.code(400).send({ error: 'Titre et slug sont obligatoires.' });
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return reply.code(400).send({ error: 'Slug invalide (lettres minuscules, chiffres et tirets).' });
    if (!Number.isFinite(price) || price < 0 || price > 100000) return reply.code(400).send({ error: 'Prix invalide.' });
    if (level != null && !LEVELS.includes(level)) return reply.code(400).send({ error: 'Niveau invalide.' });
    if (category_id != null && !Number.isInteger(category_id)) return reply.code(400).send({ error: 'Catégorie invalide.' });
    if (image != null && (typeof image !== 'string' || image.length > 2000 || !/^(https?:\/\/|\/)/i.test(image))) return reply.code(400).send({ error: 'Image invalide (URL http(s) requise).' });

    const result = await query(
      `INSERT INTO courses (title, slug, description, level, category_id, teacher_id, price, image)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, slug, text(description, 5000), level ?? null, category_id ?? null, teacher_id, price, image ?? null]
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
    const b = req.body || {};
    const title = b.title == null ? null : text(b.title, 200);
    const description = b.description == null ? null : text(b.description, 5000);
    const { level, published, image } = b;
    const price = b.price == null ? null : Number(b.price);
    if (b.title != null && !title) return reply.code(400).send({ error: 'Titre invalide.' });
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) return reply.code(400).send({ error: 'Prix invalide.' });
    if (level != null && !LEVELS.includes(level)) return reply.code(400).send({ error: 'Niveau invalide.' });
    if (published != null && typeof published !== 'boolean') return reply.code(400).send({ error: 'Statut de publication invalide.' });
    if (image != null && (typeof image !== 'string' || image.length > 2000 || !/^(https?:\/\/|\/)/i.test(image))) return reply.code(400).send({ error: 'Image invalide (URL http(s) requise).' });

    // Un formateur ne peut modifier que SES formations ; l'administrateur peut tout modifier.
    if (normalizeRole(req.user.role) !== 'admin') {
      const owner = await query('SELECT teacher_id FROM courses WHERE id = $1', [id]);
      if (!owner.rows.length) return reply.code(404).send({ error: 'Cours non trouvé.' });
      if (owner.rows[0].teacher_id !== req.user.id) return reply.code(403).send({ error: 'Accès refusé. Cette formation ne vous est pas attribuée.' });
    }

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
