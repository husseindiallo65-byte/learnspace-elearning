/**
 * Sauvegarde logique de la base PostgreSQL (sans dépendre de pg_dump) : un fichier JSON compressé par sauvegarde.
 *   node scripts/backup-db.js            -> backups/learnspace-AAAAMMJJ_HHMMSS.json.gz
 * Les sauvegardes contiennent des données personnelles et des empreintes de mots de passe :
 * le dossier backups/ est ignoré par Git. Conserve une copie chiffrée hors du serveur (voir SECURITY.md).
 * La rotation (suppression des anciennes sauvegardes) est volontairement manuelle : voir SECURITY.md.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { query, pool } = require('../src/config/database');

const DIR = path.join(__dirname, '..', 'backups');

async function backup() {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const tables = (await query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1")).rows.map((r) => r.table_name);
  const dump = { version: 1, createdAt: new Date().toISOString(), tables: {} };
  for (const t of tables) {
    dump.tables[t] = (await query(`SELECT * FROM "${t.replace(/"/g, '""')}"`)).rows;
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  const file = path.join(DIR, `learnspace-${stamp}.json.gz`);
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(dump)), { mode: 0o600 });
  return { file, tables: tables.length, rows: Object.values(dump.tables).reduce((n, r) => n + r.length, 0) };
}

if (require.main === module) {
  backup().then((r) => { console.log(`Sauvegarde créée : ${r.file} (${r.tables} tables, ${r.rows} lignes)`); return pool.end(); })
    .catch((e) => { console.error('Échec de la sauvegarde :', e.message); process.exit(1); });
}
module.exports = { backup };
