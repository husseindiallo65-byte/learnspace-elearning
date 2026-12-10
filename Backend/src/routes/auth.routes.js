const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');

async function authRoutes(fastify, options) {
  fastify.post('/register', authController.register);
  fastify.post('/login', authController.login);
  fastify.get('/me', { preHandler: authenticate }, authController.getMe);
}

module.exports = authRoutes;
