const c = require('../controllers/cohorts.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

// Cohortes : l'authentification est obligatoire ; chaque route précise les rôles autorisés.
// L'accès à l'espace privé d'une cohorte (formateur affecté, étudiant confirmé) est revérifié dans le contrôleur.
async function cohortRoutes(fastify) {
  fastify.addHook('preHandler', authenticate);

  const admin = { preHandler: authorizeRoles('admin') };
  const staff = { preHandler: authorizeRoles('admin', 'teacher') };
  const student = { preHandler: authorizeRoles('student') };
  const anyRole = { preHandler: authorizeRoles('admin', 'teacher', 'student') };

  fastify.get('/', c.listCohorts);
  fastify.get('/stats', admin, c.getStats);
  fastify.get('/available', student, c.listAvailable);
  fastify.get('/memberships', admin, c.listMemberships);
  fastify.get('/calendar', admin, c.listCalendar);
  fastify.get('/announcements', admin, c.listAllAnnouncements);
  fastify.get('/resources', admin, c.listAllResources);
  fastify.post('/', admin, c.createCohort);

  fastify.get('/:id', c.getCohort);
  fastify.get('/:id/public', anyRole, c.getPublicCohort);
  fastify.put('/:id', admin, c.updateCohort);
  fastify.delete('/:id', admin, c.deleteCohort);

  // Image de couverture : 4 Mo de corps max (image recadrée envoyée en base64).
  fastify.put('/:id/cover', { ...admin, bodyLimit: 4 * 1024 * 1024 }, c.setCover);
  fastify.delete('/:id/cover', admin, c.deleteCover);

  fastify.post('/:id/join', student, c.joinCohort);
  fastify.delete('/:id/join', student, c.cancelJoin);
  fastify.post('/:id/students', admin, c.addStudent);
  fastify.put('/:id/students/:studentId/status', admin, c.setEnrollmentStatus);
  fastify.delete('/:id/students/:studentId', admin, c.removeStudent);
  fastify.put('/:id/students/:studentId/progress', staff, c.setProgress);

  fastify.post('/:id/sessions', staff, c.createSession);
  fastify.put('/:id/sessions/:itemId', staff, c.updateSession);
  fastify.post('/:id/sessions/:itemId/cancel', staff, c.cancelSession);
  fastify.delete('/:id/sessions/:itemId', staff, c.deleteSession);
  fastify.post('/:id/announcements', staff, c.createAnnouncement);
  fastify.delete('/:id/announcements/:itemId', staff, c.deleteAnnouncement);
  fastify.post('/:id/resources', staff, c.createResource);
  fastify.delete('/:id/resources/:itemId', staff, c.deleteResource);
}

module.exports = cohortRoutes;
