const Fastify = require('fastify');
const cors = require('@fastify/cors');
require('dotenv').config();

const adminRoutes = require('./routes/admin.routes');
const teacherRoutes = require('./routes/teacher.routes');
const cohortRoutes = require('./routes/cohorts.routes');
const { runCohortMigrations } = require('../database/migrations/cohortMigrations');
const quizResultsRoutes = require('./routes/quizResults.routes');
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/courses.routes');
const enrollmentRoutes = require('./routes/enrollments.routes');
const progressRoutes = require('./routes/progress.routes');
const favoritesRoutes = require('./routes/favorites.routes');
const lastChapterRoutes = require('./routes/lastChapter.routes');
const resourceDownloadsRoutes = require('./routes/resourceDownloads.routes');

const server = Fastify({ logger: true });

// Register CORS
server.register(cors, {
  origin: true,
  credentials: true
});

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
server.register(quizResultsRoutes, { prefix: '/api/quiz-results' });
server.register(courseRoutes, { prefix: '/api/courses' });
server.register(enrollmentRoutes, { prefix: '/api/enrollments' });
server.register(progressRoutes, { prefix: '/api/progress' });
server.register(favoritesRoutes, { prefix: '/api/favorites' });
server.register(lastChapterRoutes, { prefix: '/api/courses' });
server.register(resourceDownloadsRoutes, { prefix: '/api/resource-downloads' });

const start = async () => {
  try {
    // Crée les tables des cohortes si elles n'existent pas encore (idempotent).
    try {
      await runCohortMigrations();
    } catch (migrationError) {
      server.log.warn({ err: migrationError }, 'Migrations des cohortes non appliquées (base non initialisée ? lance le seed).');
    }
    const port = process.env.PORT || 5000;
    const host = process.env.HOST || '0.0.0.0';
    await server.listen({ port, host });
    console.log(`Server listening on http://${host}:${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

start();
