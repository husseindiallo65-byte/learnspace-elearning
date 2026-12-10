const progressController = require('../controllers/progress.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function progressRoutes(fastify, options) {
  fastify.get('/', { preHandler: authenticate }, progressController.getProgress);
  fastify.post('/', { preHandler: authenticate }, progressController.saveProgress);
  fastify.post('/lesson', { preHandler: authenticate }, progressController.completeLesson);
}

module.exports = progressRoutes;