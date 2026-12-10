// Crée (ou promeut) un compte administrateur : npm run create-admin -- "Nom" email@x.com MotDePasse
const bcrypt = require('bcrypt');
const { query, pool } = require('../../src/config/database');
const { runMigrations } = require('../migrations/runMigrations');

async function main() {
  const [name, rawEmail, password] = process.argv.slice(2);
  const email = String(rawEmail || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pwd = password || process.env.ADMIN_PASSWORD;
  const adminName = name || process.env.ADMIN_NAME || 'Administrateur';
  if (!email || !pwd || pwd.length < 8) {
    console.error('Usage: npm run create-admin -- "Nom" email motdepasse(8+ caractères)');
    process.exit(1);
  }
  await runMigrations();
  const hash = await bcrypt.hash(pwd, 10);
  await query(
    `INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password = EXCLUDED.password, name = EXCLUDED.name`,
    [adminName, email, hash]
  );
  console.log(`Compte administrateur prêt : ${email}`);
  if (pool && pool.end) await pool.end();
}

main().catch((error) => { console.error(error); process.exit(1); });
