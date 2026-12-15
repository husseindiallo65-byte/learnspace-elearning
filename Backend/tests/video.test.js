const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { encrypt, decrypt } = require('../src/services/video/secretStore');
const BigBlueButtonService = require('../src/services/video/BigBlueButtonService');
const JitsiService = require('../src/services/video/JitsiService');

const bbb = (extra = {}) => new BigBlueButtonService({ config: { url: 'https://bbb.test/bigbluebutton/', checksum_algorithm: 'sha1', ...extra }, secrets: { secret: '639259d4-9dd8-4b25-bf01-95f9567eaf4b' }, missing: [] });

test('les secrets sont chiffrés puis déchiffrés, et une altération est rejetée', () => {
  const c = encrypt('mon-secret');
  assert.ok(!c.includes('mon-secret'));
  assert.strictEqual(decrypt(c), 'mon-secret');
  assert.strictEqual(decrypt(c.slice(0, -4) + 'AAAA'), null);
});

test('BBB : checksum = hash(appel + paramètres + secret) (exemple de la documentation officielle)', () => {
  const url = bbb().signedUrl('getMeetings');
  assert.strictEqual(url, 'https://bbb.test/bigbluebutton/api/getMeetings?checksum=' + crypto.createHash('sha1').update('getMeetings639259d4-9dd8-4b25-bf01-95f9567eaf4b').digest('hex'));
});

test('BBB : une URL non configurée donne « Configuration requise »', () => {
  const s = new BigBlueButtonService({ config: {}, secrets: {}, missing: ['URL du serveur'] });
  assert.throws(() => s.ensureConfigured(), (e) => e.videoCode === 'CONFIG_REQUIRED' && /Configuration requise/.test(e.message));
});

test('BBB : lien individuel avec rôle et mot de passe adaptés', () => {
  const meta = { attendeePW: 'att', moderatorPW: 'mod' };
  const p = (moderator) => new URL(bbb().joinUrl({ meetingId: 'm1', meta, user: { id: 4, name: 'Ada' }, moderator })).searchParams;
  assert.strictEqual(p(true).get('password'), 'mod');
  assert.strictEqual(p(true).get('role'), 'MODERATOR');
  assert.strictEqual(p(false).get('password'), 'att');
  assert.strictEqual(p(false).get('userID'), 'learnspace-4');
});

test('Jitsi : JWT personnel limité à la salle, rôle modérateur correct', async () => {
  const j = new JitsiService({ config: { url: 'https://meet.test', app_id: 'app' }, secrets: { app_secret: 'k' }, missing: [] });
  const { externalId } = await j.createMeeting({ sessionId: 9 });
  const claims = (moderator) => jwt.verify(new URL(j.joinUrl({ meetingId: externalId, user: { id: 1, name: 'A', email: 'a@x' }, moderator })).searchParams.get('jwt'), 'k');
  assert.strictEqual(claims(false).room, externalId);
  assert.strictEqual(claims(false).moderator, false);
  assert.strictEqual(claims(true).moderator, true);
});
