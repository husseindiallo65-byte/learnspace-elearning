/**
 * Restauration d'une sauvegarde créée par backup-db.js.
 *   node scripts/restore-db.js backups/<fichier>.json.gz            (simulation : ne modifie rien)
 *   node scripts/restore-db.js backups/<fichier>.json.gz --confirm  (restauration réelle)
 * ATTENTION : avec --confirm, les tables présentes dans la sauvegarde sont REMPLACÉES par leur contenu sauvegardé.
 * L'opération se déroule dans une transaction : en cas d'erreur, rien n'est modifié.
 */
const fs = require('fs');
const zlib = require('zlib');
const { pool } = require('../src/config/database');

async function main() {
  const file = process.argv[2];
  if (!file || file.startsWith('--')) throw new Error('Usage : node scripts/restore-db.js <fichier.json.gz> [--confirm]');
  const dump = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  const names = Object.keys(dump.tables);
  console.log(`Sauvegarde du ${dump.createdAt} : ${names.length} tables, ${names.reduce((n, t) => n + dump.tables[t].length, 0)} lignes.`);
  if (!process.argv.includes('--confirm')) { console.log('Simulation : ajoute --confirm pour restaurer.'); return; }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`TRUNCATE ${names.map((n) => `"${n.replace(/"/g, '""')}"`).join(', ')} RESTART IDENTITY CASCADE`);
    for (const t of names) {
      for (const row of dump.tables[t]) {
        const cols = Object.keys(row);
        if (!cols.length) continue;
        const values = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]));
        await client.query(`INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, values);
      }
      const seq = await client.query('SELECT pg_get_serial_sequence($1, $2) AS s', [`"${t}"`, 'id']);
      if (seq.rows[0]?.s) await client.query('SELECT setval($1, COALESCE((SELECT MAX(id) FROM ' + `"${t}"` + '), 1))', [seq.rows[0].s]);
    }
    await client.query('COMMIT');
    console.log('Restauration terminée.');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}
main().then(() => pool.end()).catch((e) => { console.error('Échec :', e.message); process.exit(1); });
