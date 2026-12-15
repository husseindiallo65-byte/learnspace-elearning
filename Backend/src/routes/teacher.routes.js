const teacherController = require('../controllers/teacher.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

// Espace enseignant : token valide ET rôle enseignant (ou administrateur).
async function teacherRoutes(fastify) {
  fastify.addHook('preHandler', authenticate);
  fastify.addHook('preHandler', authorizeRoles('teacher', 'admin'));

  fastify.get('/overview', teacherController.getOverview);
}

module.exports = teacherRoutes;
