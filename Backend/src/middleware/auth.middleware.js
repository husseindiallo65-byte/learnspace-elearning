const jwt = require('jsonwebtoken');
require('dotenv').config();
const { normalizeRole } = require('../config/roles');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_learnspace_jwt_key_2026_secure';

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

const authenticate = async (req, reply) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Accès non autorisé. Token manquant.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) {
      return reply.code(401).send({ error: 'Token invalide ou expiré.' });
    }
    req.user = decoded;
  } catch (error) {
    return reply.code(401).send({ error: 'Erreur d\'authentification.' });
  }
};

const authorizeRoles = (...roles) => {
  const allowed = roles.map(normalizeRole);
  return async (req, reply) => {
    if (!req.user || !allowed.includes(normalizeRole(req.user.role))) {
      return reply.code(403).send({ error: 'Accès refusé. Privilèges insuffisants.' });
    }
  };
};

module.exports = {
  generateToken,
  verifyToken,
  authenticate,
  authorizeRoles
};
