const resourceDownloadsController = require('../controllers/resourceDownloads.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function resourceDownloadsRoutes(fastify, options) {
  fastify.get('/', { preHandler: authenticate }, resourceDownloadsController.getResourceDownloads);
  fastify.post('/', { preHandler: authenticate }, resourceDownloadsController.saveResourceDownload);
}

module.exports = resourceDownloadsRoutes;