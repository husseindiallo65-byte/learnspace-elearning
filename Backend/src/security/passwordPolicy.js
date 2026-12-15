const MIN_LENGTH = 10;
const MAX_BYTES = 72; // limite de bcrypt : au-delà, le mot de passe serait tronqué

const COMMON = new Set([
  'password', 'password1', 'password123', 'motdepasse', 'azerty', 'azertyuiop', 'qwerty', 'qwertyuiop', '123456', '1234567',
  '12345678', '123456789', '1234567890', 'iloveyou', 'admin', 'administrator', 'letmein', 'welcome', 'abc123', 'learnspace',
  'zionacademie', 'bonjour', 'soleil', 'doudou', 'football',
]);

const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Politique de mot de passe : 10 à 72 octets, minuscule + majuscule + chiffre, ni mot de passe courant,
 * ni dérivé de l'adresse e-mail ou du nom. Retourne la liste des problèmes (vide = valide).
 */
function checkPassword(password, { email, name } = {}) {
  const pw = String(password ?? '');
  const problems = [];
  if (pw.length < MIN_LENGTH) problems.push(`contenir au moins ${MIN_LENGTH} caractères`);
  if (Buffer.byteLength(pw, 'utf8') > MAX_BYTES) problems.push(`faire ${MAX_BYTES} octets au maximum`);
  if (!/[a-zà-ÿ]/.test(pw)) problems.push('contenir une lettre minuscule');
  if (!/[A-ZÀ-ß]/.test(pw)) problems.push('contenir une lettre majuscule');
  if (!/[0-9]/.test(pw)) problems.push('contenir un chiffre');
  const flat = normalize(pw);
  if (COMMON.has(flat) || COMMON.has(flat.replace(/\d+$/, ''))) problems.push('ne pas être un mot de passe courant');
  const local = normalize(String(email || '').split('@')[0]);
  if (local.length >= 4 && flat.includes(local)) problems.push('ne pas contenir votre adresse e-mail');
  for (const part of String(name || '').split(/\s+/).map(normalize)) {
    if (part.length >= 4 && flat.includes(part)) { problems.push('ne pas contenir votre nom'); break; }
  }
  return problems;
}

/** Message d'erreur lisible, ou null si le mot de passe est valide. */
function passwordError(password, context) {
  const problems = checkPassword(password, context);
  return problems.length ? `Mot de passe trop faible : il doit ${problems.join(', ')}.` : null;
}

module.exports = { checkPassword, passwordError, MIN_LENGTH };
