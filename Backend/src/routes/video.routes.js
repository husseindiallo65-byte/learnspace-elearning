const c = require('../controllers/video.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

async function videoRoutes(fastify) {
  // Retour OAuth de Google : navigation du navigateur sans jeton Bearer. Protégé par le `state` signé (voir contrôleur).
  fastify.get('/google/callback', c.googleCallback);

  fastify.register(async (secured) => {
    secured.addHook('preHandler', authenticate);
    const admin = { preHandler: authorizeRoles('admin') };
    const staff = { preHandler: authorizeRoles('admin', 'teacher') };

    // Paramètres des plateformes (administrateur) — les secrets ne sont jamais renvoyés.
    secured.get('/settings', admin, c.getSettings);
    secured.put('/settings/default', admin, c.setDefault);
    secured.put('/settings/:platform', admin, c.updateSettings);
    secured.post('/settings/:platform/test', admin, c.testConnection);
    secured.get('/google/auth-url', admin, c.googleAuthUrl);
    secured.delete('/google/connection', admin, c.googleDisconnect);

    // Réunions : les droits (modérateur / participant inscrit) sont revérifiés pour chaque séance.
    secured.get('/available', staff, c.available);
    secured.post('/meetings', staff, c.createMeeting);
    secured.get('/sessions/:sessionId', c.getMeeting);
    secured.post('/sessions/:sessionId/join-link', c.joinLink);
    secured.post('/sessions/:sessionId/start', staff, c.startMeeting);
    secured.post('/sessions/:sessionId/end', staff, c.endMeeting);
    secured.get('/sessions/:sessionId/recordings', c.getRecordings);
    secured.post('/sessions/:sessionId/sync', staff, c.syncMeeting);
  });
}

module.exports = videoRoutes;
