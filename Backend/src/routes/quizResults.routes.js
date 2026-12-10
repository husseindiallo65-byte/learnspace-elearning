const controller = require('../controllers/quizResults.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function quizResultsRoutes(fastify) {
  fastify.get('/', { preHandler: authenticate }, controller.getQuizResults);
  fastify.post('/', { preHandler: authenticate }, controller.saveQuizResults);
}

module.exports = quizResultsRoutes;
