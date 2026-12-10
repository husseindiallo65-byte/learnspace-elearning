const lastChapterController = require('../controllers/lastChapter.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function lastChapterRoutes(fastify, options) {
  fastify.get('/:id/last-chapter', { preHandler: authenticate }, lastChapterController.getLastChapter);
  fastify.post('/:id/last-chapter', { preHandler: authenticate }, lastChapterController.saveLastChapter);
}

module.exports = lastChapterRoutes;