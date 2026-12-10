const favoritesController = require('../controllers/favorites.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function favoritesRoutes(fastify, options) {
  fastify.get('/', { preHandler: authenticate }, favoritesController.getFavorites);
  fastify.post('/', { preHandler: authenticate }, favoritesController.toggleFavorite);
}

module.exports = favoritesRoutes;