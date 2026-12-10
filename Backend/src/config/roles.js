const ROLES = { STUDENT: 'student', TEACHER: 'teacher', ADMIN: 'admin' };

// Destination de chaque rôle après connexion (source unique côté backend).
const ROLE_DASHBOARDS = {
  student: '/dashboard/student',
  teacher: '/dashboard/teacher',
  admin: '/admin'
};

const normalizeRole = (role) => String(role || '').toLowerCase();

const getDashboardPath = (role) => ROLE_DASHBOARDS[normalizeRole(role)] || '/connexion';

// Forme publique d'un utilisateur : rôle en MAJUSCULES + chemin du dashboard.
const serializeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: normalizeRole(user.role).toUpperCase(),
  avatar: user.avatar ?? null,
  bio: user.bio ?? null,
  created_at: user.created_at,
  dashboardPath: getDashboardPath(user.role)
});

module.exports = { ROLES, ROLE_DASHBOARDS, normalizeRole, getDashboardPath, serializeUser };
