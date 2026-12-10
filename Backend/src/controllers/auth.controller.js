const bcrypt = require('bcrypt');
const { query } = require('../config/database');
const { generateToken } = require('../middleware/auth.middleware');
const { ROLES, serializeUser } = require('../config/roles');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const register = async (req, reply) => {
  try {
    // Le rôle n'est JAMAIS lu depuis la requête : l'inscription publique crée uniquement des étudiants.
    const { name, password } = req.body || {};
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!name || !email || !password) {
      return reply.code(400).send({ error: 'Tous les champs obligatoires doivent être remplis.' });
    }

    if (!EMAIL_REGEX.test(email)) {
      return reply.code(400).send({ error: 'Adresse email invalide.' });
    }
    if (String(password).length < 8) {
      return reply.code(400).send({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
    }

    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return reply.code(409).send({ error: 'Cet email est déjà utilisé.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await query(
      `INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, avatar, bio, created_at`,
      [String(name).trim(), email, hashedPassword, ROLES.STUDENT]
    );

    const user = result.rows[0];
    const token = generateToken(user);

    return reply.code(201).send({
      message: 'Inscription réussie',
      token,
      user: serializeUser(user)
    });
  } catch (error) {
    console.error('Register error:', error);
    return reply.code(500).send({ error: 'Erreur serveur lors de l\'inscription.' });
  }
};

const login = async (req, reply) => {
  try {
    const { password } = req.body || {};
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!email || !password) {
      return reply.code(400).send({ error: 'Email et mot de passe requis.' });
    }

    const result = await query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return reply.code(401).send({ error: 'Email ou mot de passe incorrect.' });
    }

    const user = result.rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return reply.code(401).send({ error: 'Email ou mot de passe incorrect.' });
    }

    const token = generateToken(user);

    return reply.send({
      message: 'Connexion réussie',
      token,
      user: serializeUser(user)
    });
  } catch (error) {
    console.error('Login error:', error);
    return reply.code(500).send({ error: 'Erreur serveur lors de la connexion.' });
  }
};

const getMe = async (req, reply) => {
  try {
    const result = await query('SELECT id, name, email, role, avatar, bio, created_at FROM users WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'Utilisateur non trouvé.' });
    }
    return reply.send({ user: serializeUser(result.rows[0]) });
  } catch (error) {
    console.error('GetMe error:', error);
    return reply.code(500).send({ error: 'Erreur serveur.' });
  }
};

module.exports = {
  register,
  login,
  getMe
};
