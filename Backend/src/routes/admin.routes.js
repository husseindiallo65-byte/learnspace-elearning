const adminController = require('../controllers/admin.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

// Toutes les routes admin exigent un token valide ET le rôle admin.
async function adminRoutes(fastify) {
  fastify.addHook('preHandler', authenticate);
  fastify.addHook('preHandler', authorizeRoles('admin'));

  fastify.get('/users', adminController.listUsers);
  fastify.get('/enrollments', adminController.listEnrollments);
  fastify.delete('/enrollments/:id', adminController.deleteEnrollment);
  fastify.get('/stats', adminController.getStats);
  fastify.get('/payments', adminController.listPayments);
  fastify.get('/security-logs', adminController.listSecurityLogs);
  fastify.get('/quiz-results', adminController.listQuizResults);
  fastify.post('/teachers', adminController.addTeacher);
  fastify.post('/teachers/import', adminController.importTeachers);
  fastify.delete('/teachers/:id', adminController.deleteTeacher);
}

module.exports = adminRoutes;
