const { isProduction } = require('../config/env');

/**
 * Envoi d'e-mails transactionnels (réinitialisation du mot de passe, vérification d'adresse).
 * - SMTP configuré (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM) : envoi réel via nodemailer.
 * - Sinon, en développement : le lien est affiché dans la console du serveur (jamais renvoyé par l'API).
 * - Sinon, en production : rien n'est envoyé et un avertissement est journalisé (sans le lien).
 */
let transport;
function getTransport() {
  if (transport !== undefined) return transport;
  if (!process.env.SMTP_HOST) { transport = null; return transport; }
  const nodemailer = require('nodemailer');
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    requireTLS: process.env.SMTP_SECURE !== 'true' && isProduction(),
  });
  return transport;
}

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');

async function sendMail({ to, subject, text, link }) {
  const t = getTransport();
  if (t) {
    await t.sendMail({ from: process.env.MAIL_FROM || 'Zion Académie <no-reply@localhost>', to, subject, text });
    return { sent: true };
  }
  if (!isProduction()) {
    console.log(`\n[MAIL DE DÉVELOPPEMENT] À : ${to}\n${subject}\n${link || text}\n`);
    return { sent: false, dev: true };
  }
  console.warn('SMTP non configuré : e-mail non envoyé (', subject, ')');
  return { sent: false };
}

const resetLink = (token) => `${frontendUrl()}/reinitialiser-mot-de-passe?token=${encodeURIComponent(token)}`;
const verifyLink = (token) => `${frontendUrl()}/verifier-email?token=${encodeURIComponent(token)}`;

module.exports = { sendMail, resetLink, verifyLink };
