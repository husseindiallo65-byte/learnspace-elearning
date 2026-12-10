const courseController = require('../controllers/courses.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

async function courseRoutes(fastify, options) {
  fastify.get('/', courseController.getCourses);
  fastify.get('/:identifier', courseController.getCourseBySlugOrId);
  fastify.post('/', { preHandler: [authenticate, authorizeRoles('admin', 'teacher')] }, courseController.createCourse);
  fastify.put('/:id', { preHandler: [authenticate, authorizeRoles('admin', 'teacher')] }, courseController.updateCourse);
  fastify.delete('/:id', { preHandler: [authenticate, authorizeRoles('admin')] }, courseController.deleteCourse);
}

module.exports = courseRoutes;
