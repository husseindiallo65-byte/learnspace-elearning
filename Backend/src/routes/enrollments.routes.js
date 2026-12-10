const enrollmentController = require('../controllers/enrollments.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function enrollmentRoutes(fastify, options) {
  fastify.get('/', { preHandler: authenticate }, enrollmentController.getEnrollments);
  fastify.post('/', { preHandler: authenticate }, enrollmentController.enrollCourse);
  fastify.delete('/:id', { preHandler: authenticate }, enrollmentController.removeEnrollment);
}

module.exports = enrollmentRoutes;
