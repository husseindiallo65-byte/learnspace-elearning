const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');

// Limitation de débit par adresse IP, plus stricte que la limite globale sur les routes sensibles.
const limit = (max, timeWindow) => ({ config: { rateLimit: { max, timeWindow } } });

async function authRoutes(fastify) {
  fastify.post('/register', limit(10, '1 hour'), authController.register);
  fastify.post('/login', limit(20, '15 minutes'), authController.login);
  fastify.post('/forgot-password', limit(5, '15 minutes'), authController.forgotPassword);
  fastify.post('/reset-password', limit(10, '15 minutes'), authController.resetPassword);
  fastify.post('/verify-email', limit(20, '15 minutes'), authController.verifyEmail);

  fastify.get('/me', { preHandler: authenticate }, authController.getMe);
  fastify.post('/logout', { preHandler: authenticate }, authController.logout);
  fastify.post('/logout-all', { preHandler: authenticate }, authController.logoutAll);
  fastify.put('/password', { preHandler: authenticate, ...limit(10, '15 minutes') }, authController.changePassword);
  fastify.post('/send-verification', { preHandler: authenticate, ...limit(5, '1 hour') }, authController.sendVerification);
}

module.exports = authRoutes;
