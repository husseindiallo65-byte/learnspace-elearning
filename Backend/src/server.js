const Fastify = require('fastify');
const cors = require('@fastify/cors');
const helmet = require('@fastify/helmet');
const rateLimit = require('@fastify/rate-limit');
require('dotenv').config();
const { getJwtSecret, getCorsOrigins, isProduction } = require('./config/env');
const { logSecurity } = require('./security/audit');
const { runSecurityMigrations } = require('../database/migrations/securityMigrations');

// Sécurité : le serveur refuse de démarrer sans secret JWT robuste.
getJwtSecret();

const adminRoutes = require('./routes/admin.routes');
const teacherRoutes = require('./routes/teacher.routes');
const cohortRoutes = require('./routes/cohorts.routes');
const { runCohortMigrations } = require('../database/migrations/cohortMigrations');
const videoRoutes = require('./routes/video.routes');
const liveRoutes = require('./routes/live.routes');
const { runLiveMigrations } = require('../database/migrations/liveMigrations');
const { startBackgroundJobs } = require('./services/liveHub');
const { runVideoMigrations } = require('../database/migrations/videoMigrations');
const quizResultsRoutes = require('./routes/quizResults.routes');
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/courses.routes');
const enrollmentRoutes = require('./routes/enrollments.routes');
const progressRoutes = require('./routes/progress.routes');
const favoritesRoutes = require('./routes/favorites.routes');
const lastChapterRoutes = require('./routes/lastChapter.routes');
const resourceDownloadsRoutes = require('./routes/resourceDownloads.routes');

const server = Fastify({
  // Les jetons et cookies ne sont jamais écrits dans les journaux techniques.
  logger: { redact: { paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'], censor: '[masqué]' } },
  trustProxy: process.env.TRUST_PROXY === 'true', // à activer derrière un proxy HTTPS (nginx, Caddy, Render…)
  bodyLimit: 1024 * 1024,
});

// JSON : un corps vide est accepté ({}), les clés __proto__ / constructor sont refusées (pollution de prototype).
const defaultJsonParser = server.getDefaultJsonParser('error', 'error');
server.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  if (!body || !body.trim()) return done(null, {});
  defaultJsonParser(req, body, (error, parsed) => { if (error) error.statusCode = 400; done(error, parsed); });
});

// HTTPS obligatoire en production (derrière un proxy qui envoie X-Forwarded-Proto).
server.addHook('onRequest', async (req, reply) => {
  if (isProduction() && process.env.FORCE_HTTPS !== 'false' && req.headers['x-forwarded-proto'] === 'http') {
    return reply.redirect(`https://${req.headers.host}${req.url}`, 308);
  }
});

// En-têtes de sécurité (API pure : aucune ressource active n'est autorisée, aucune page ne peut être intégrée dans un cadre).
server.register(helmet, {
  contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: isProduction() ? { maxAge: 31536000, includeSubDomains: true } : false,
});

// CORS : liste blanche d'origines (CORS_ORIGINS / FRONTEND_URL), jamais « toutes les origines ».
const allowedOrigins = getCorsOrigins();
server.register(cors, {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
});

// Limitation globale du débit par adresse IP (des limites plus strictes s'appliquent aux routes d'authentification).
server.register(rateLimit, {
  global: true,
  max: Number(process.env.RATE_LIMIT_MAX || 300),
  timeWindow: '1 minute',
  allowList: [],
  errorResponseBuilder: (req, context) => ({ statusCode: 429, error: `Trop de requêtes. Réessaie dans ${Math.ceil(context.ttl / 1000)} s.` }),
  onExceeded: (req) => { logSecurity(req, 'rate_limit_exceeded', { severity: 'warning', details: { route: req.routeOptions?.url, method: req.method } }); },
});

// Identifiants de ressources : uniquement des entiers (rejette tout le reste avant d'atteindre un contrôleur).
server.addHook('preValidation', async (req, reply) => {
  for (const [key, value] of Object.entries(req.params || {})) {
    if ((key === 'id' || /Id$/.test(key)) && !/^\d{1,10}$/.test(String(value))) {
      return reply.code(400).send({ error: 'Identifiant invalide.' });
    }
  }
});

// Les réponses de l'API ne doivent jamais être mises en cache (données personnelles).
server.addHook('onSend', async (req, reply, payload) => {
  if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  return payload;
});

// Journal des opérations sensibles : toute écriture réussie faite par un administrateur ou un formateur.
const AUDITED = /^\/api\/(admin|cohorts|courses|video|teacher)/;
server.addHook('onResponse', async (req, reply) => {
  if (!req.user || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) || reply.statusCode >= 400) return;
  const route = req.routeOptions?.url || req.url;
  if (!AUDITED.test(route) || !['admin', 'teacher'].includes(String(req.user.role).toLowerCase())) return;
  await logSecurity(req, 'admin_action', { details: { method: req.method, route, params: req.params, status: reply.statusCode, role: req.user.role } });
});

// Erreurs : jamais de trace, de requête SQL ni de détail interne dans les réponses.
server.setErrorHandler((error, req, reply) => {
  const status = error.statusCode || error.status || 500;
  if (status === 429) return reply.code(429).send({ error: error.error || error.message || 'Trop de requêtes.' });
  if (status >= 500) {
    req.log.error({ err: error }, 'Erreur serveur');
    logSecurity(req, 'server_error', { severity: 'warning', details: { route: req.routeOptions?.url, code: error.code } });
    return reply.code(500).send({ error: 'Erreur serveur.' });
  }
  const messages = { 400: 'Requête invalide.', 401: 'Accès non autorisé.', 403: 'Accès refusé.', 404: 'Ressource introuvable.', 413: 'Données trop volumineuses.', 415: 'Format de données non pris en charge.' };
  return reply.code(status).send({ error: messages[status] || 'Requête invalide.' });
});
server.setNotFoundHandler((req, reply) => reply.code(404).send({ error: 'Ressource introuvable.' }));

// Health check route
server.get('/health', async (request, reply) => {
  return { status: 'OK', message: 'Zion Académie Backend API is running successfully with Fastify, PostgreSQL & Redis' };
});

// Images de couverture des cohortes (publiques : les <img> n'envoient pas de jeton).
server.get('/uploads/cohorts/:file', require('./controllers/cohorts.controller').serveCover);

// Register API Routes
server.register(authRoutes, { prefix: '/api/auth' });
server.register(adminRoutes, { prefix: '/api/admin' });
server.register(teacherRoutes, { prefix: '/api/teacher' });
server.register(cohortRoutes, { prefix: '/api/cohorts' });
server.register(videoRoutes, { prefix: '/api/video' });
server.register(liveRoutes, { prefix: '/api/live' });
server.register(quizResultsRoutes, { prefix: '/api/quiz-results' });
server.register(courseRoutes, { prefix: '/api/courses' });
server.register(enrollmentRoutes, { prefix: '/api/enrollments' });
server.register(progressRoutes, { prefix: '/api/progress' });
server.register(favoritesRoutes, { prefix: '/api/favorites' });
server.register(lastChapterRoutes, { prefix: '/api/courses' });
server.register(resourceDownloadsRoutes, { prefix: '/api/resource-downloads' });

const start = async () => {
  try {
    // Sécurité : colonnes de session, jetons, tentatives de connexion et journal (idempotent, sans suppression).
    await runSecurityMigrations();
    // Crée les tables des cohortes si elles n'existent pas encore (idempotent).
    try {
      await runCohortMigrations();
    } catch (migrationError) {
      server.log.warn({ err: migrationError }, 'Migrations des cohortes non appliquées (base non initialisée ? lance le seed).');
    }
    try {
      await runVideoMigrations();
    } catch (migrationError) {
      server.log.warn({ err: migrationError }, 'Migrations de la visioconférence non appliquées.');
    }
    try {
      await runLiveMigrations();
    } catch (migrationError) {
      server.log.warn({ err: migrationError }, 'Migrations des séances en direct / replays non appliquées.');
    }
    const port = process.env.PORT || 5000;
    const host = process.env.HOST || '0.0.0.0';
    await server.listen({ port, host });
    console.log(`Server listening on http://${host}:${port}`);
    startBackgroundJobs(server.log);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

start();
