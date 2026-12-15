const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/env');
const { VideoError } = require('./video/errors');

// Fichiers importés : stockés HORS de tout dossier public (Backend/storage/recordings), nom aléatoire, jamais servis sans contrôle d'accès.
const DIR = path.join(__dirname, '..', '..', 'storage', 'recordings');
const MAX_BYTES = Math.max(1, Number(process.env.RECORDING_MAX_MB) || 2048) * 1024 * 1024;
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm' };

// Type RÉEL d'après les premiers octets (le nom et le type MIME envoyés par le client ne comptent pas).
function sniff(head) {
  if (head.length >= 12 && head.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm';
  return null;
}

const safeName = (s) => String(s || '').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120) || 'enregistrement';
const fullPath = (name) => path.join(DIR, path.basename(name));
const removeFile = (name) => { if (name) fs.promises.unlink(fullPath(name)).catch(() => {}); };

// Reçoit le flux du fichier, le vérifie, puis le range sous un nom aléatoire. Renvoie { file_name, mime, size, original }.
async function store(part) {
  const ext = path.extname(part.filename || '').slice(1).toLowerCase();
  if (!TYPES[ext]) throw new VideoError(400, 'INVALID_FILE', 'Format refusé : seuls les fichiers MP4 et WebM sont acceptés.');
  if (part.mimetype && !/^video\/(mp4|webm|x-m4v)$/.test(part.mimetype)) throw new VideoError(400, 'INVALID_FILE', "Le type du fichier n'est pas une vidéo MP4 ou WebM.");
  await fs.promises.mkdir(DIR, { recursive: true });
  const base = crypto.randomBytes(16).toString('hex');
  const tmp = `${base}.part`;
  try {
    await pipeline(part.file, fs.createWriteStream(fullPath(tmp), { flags: 'wx', mode: 0o600 }));
    if (part.file.truncated) throw new VideoError(413, 'FILE_TOO_LARGE', `Fichier trop volumineux (${Math.round(MAX_BYTES / 1048576)} Mo maximum).`);
    const fd = await fs.promises.open(fullPath(tmp), 'r');
    const head = Buffer.alloc(16);
    const { bytesRead } = await fd.read(head, 0, 16, 0);
    await fd.close();
    const kind = sniff(head.subarray(0, bytesRead));
    if (!kind) throw new VideoError(400, 'INVALID_FILE', "Le contenu du fichier n'est pas une vidéo MP4 ou WebM valide.");
    const finalName = `${base}.${kind}`;
    await fs.promises.rename(fullPath(tmp), fullPath(finalName));
    const { size } = await fs.promises.stat(fullPath(finalName));
    return { file_name: finalName, mime: TYPES[kind], size, original: safeName(path.basename(part.filename, path.extname(part.filename))) };
  } catch (error) {
    removeFile(tmp);
    throw error;
  }
}

// Jeton de lecture de courte durée (le lecteur vidéo ne peut pas envoyer d'en-tête Authorization) : lié à UN enregistrement et UN utilisateur.
const signStreamToken = (recordingId, userId) => jwt.sign({ rid: recordingId, uid: userId }, getJwtSecret(), { algorithm: 'HS256', audience: 'recording-stream', expiresIn: '10m' });
function verifyStreamToken(token) {
  try { return jwt.verify(String(token || ''), getJwtSecret(), { algorithms: ['HS256'], audience: 'recording-stream' }); } catch { return null; }
}

// Envoi du fichier avec prise en charge des plages (lecture / avance rapide).
function send(req, reply, file_name, mime, size) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  let start = 0; let end = size - 1; let status = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(Number(range[2]), size - 1); } else { start = Math.max(0, size - Number(range[2])); }
    if (!(start <= end) || start >= size) return reply.code(416).header('Content-Range', `bytes */${size}`).send();
    status = 206;
  }
  reply.code(status).headers({
    'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'private, no-store',
    'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'cross-origin',
    ...(status === 206 ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
  });
  return reply.send(fs.createReadStream(fullPath(file_name), { start, end }));
}

// Fichiers sans enregistrement en base (séance ou cohorte supprimée, envoi interrompu) depuis plus d'une heure : nettoyés.
async function sweepOrphans(referenced) {
  let names = [];
  try { names = await fs.promises.readdir(DIR); } catch { return 0; }
  let n = 0;
  for (const name of names) {
    if (referenced.has(name)) continue;
    try {
      const st = await fs.promises.stat(fullPath(name));
      if (Date.now() - st.mtimeMs > 3600 * 1000) { await fs.promises.unlink(fullPath(name)); n += 1; }
    } catch { /* déjà supprimé */ }
  }
  return n;
}

module.exports = { sweepOrphans, MAX_BYTES, store, removeFile, signStreamToken, verifyStreamToken, send };
