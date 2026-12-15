const multipart = require('@fastify/multipart');
const hub = require('../services/liveHub');
const notifications = require('../services/notifications');
const files = require('../services/recordingFiles');
const { VideoError } = require('../services/video/errors');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');
const { logSecurity } = require('../security/audit');

const positiveId = (v) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new VideoError(400, 'INVALID_ID', 'Identifiant invalide.'); return n; };
const fail = (reply, error, label) => {
  if (error instanceof VideoError) return reply.code(error.status).send({ error: error.message, code: error.videoCode });
  if (error?.code === 'FST_REQ_FILE_TOO_LARGE' || error?.statusCode === 413) return reply.code(413).send({ error: 'Fichier trop volumineux.', code: 'FILE_TOO_LARGE' });
  console.error(label, error);
  return reply.code(500).send({ error: 'Erreur serveur. Réessaie dans un instant.' });
};
const wrap = (label, fn) => async (req, reply) => {
  try { return reply.send(await fn(req)); } catch (error) { return fail(reply, error, label); }
};

// /api/live : séances en direct + replays (étudiant : ses cohortes confirmées ; formateur : les siennes ; admin : tout)
async function liveRoutes(fastify) {
  // Lecture d'un fichier importé : le lecteur vidéo ne peut pas envoyer de Bearer → jeton court lié à l'enregistrement,
  // autorisation revérifiée à chaque requête (donc hors du hook d'authentification ci-dessous).
  fastify.get('/recordings/:id/file', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (req, reply) => {
    try {
      const claims = files.verifyStreamToken(req.query?.t);
      if (!claims || claims.rid !== positiveId(req.params.id)) throw new VideoError(401, 'INVALID_TOKEN', 'Lien de lecture expiré. Relance la lecture depuis la page des replays.');
      const r = await hub.fileForStream(req.query.t);
      return files.send(req, reply, r.file_name, r.mime, Number(r.size_bytes));
    } catch (error) { return fail(reply, error, 'live file:'); }
  });

  fastify.register(async (secured) => {
    secured.addHook('preHandler', authenticate);
    const staff = { preHandler: authorizeRoles('admin', 'teacher') };

    secured.get('/sessions', wrap('live sessions:', async (req) => ({ sessions: await hub.listSessions(req.user, req.query || {}) })));
    secured.get('/replays', wrap('live replays:', async (req) => ({ replays: await hub.listReplays(req.user) })));

    secured.post('/recordings/:id/play', wrap('live play:', async (req) => {
      const out = await hub.playbackFor(req.user, positiveId(req.params.id));
      logSecurity(req, 'replay_access', { details: { recording: Number(req.params.id) } });
      return out;
    }));

    // Vérification immédiate des enregistrements d'une séance (formateur propriétaire ou administrateur).
    secured.post('/sessions/:id/sync-recordings', staff, wrap('live sync:', async (req) => {
      const id = positiveId(req.params.id);
      const own = (await hub.listSessions(req.user)).some((s) => s.id === id);
      if (!own) throw new VideoError(404, 'NOT_FOUND', 'Séance introuvable.');
      const r = await hub.syncRecordings(id);
      return { ok: true, ...r };
    }));

    // Import manuel d'un enregistrement (séances sans API : Jitsi, lien externe, autre outil) rattaché à une séance.
    secured.register(async (up) => {
      await up.register(multipart, { limits: { fileSize: files.MAX_BYTES, files: 1, fields: 5, fieldSize: 2000, parts: 8 } });
      up.post('/sessions/:id/recordings', {
        preHandler: authorizeRoles('admin', 'teacher'),
        bodyLimit: files.MAX_BYTES + 1024 * 1024,
        config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
      }, async (req, reply) => {
        try {
          const sessionId = positiveId(req.params.id);
          const part = await req.file();
          if (!part) throw new VideoError(400, 'INVALID_FILE', 'Aucun fichier reçu.');
          // Autorisation AVANT d'écrire quoi que ce soit sur le disque.
          await hub.assertCanManage(req.user, sessionId);
          const val = (k) => (part.fields?.[k] && typeof part.fields[k].value === 'string' ? part.fields[k].value : '');
          const stored = await files.store(part);
          try {
            const out = await hub.addUpload(req.user, sessionId, stored, { title: val('title').trim().slice(0, 255), durationSeconds: Number(val('duration_seconds')) });
            logSecurity(req, 'recording_uploaded', { details: { session: sessionId, size: stored.size, type: stored.mime } });
            return reply.code(201).send(out);
          } catch (e) { files.removeFile(stored.file_name); throw e; }
        } catch (error) { return fail(reply, error, 'live upload:'); }
      });
    });

    secured.delete('/recordings/:id', staff, wrap('live delete recording:', async (req) => {
      await hub.deleteUpload(req.user, positiveId(req.params.id));
      logSecurity(req, 'recording_deleted', { details: { recording: Number(req.params.id) } });
      return { ok: true };
    }));

    secured.get('/notifications', wrap('notifications:', async (req) => ({ notifications: await notifications.list(req.user.id) })));
    secured.post('/notifications/read', wrap('notifications read:', async (req) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200) : null;
      await notifications.markRead(req.user.id, ids);
      return { ok: true };
    }));
  });
}

module.exports = liveRoutes;
