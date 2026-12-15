// Définition des plateformes : champs de configuration (publics) et secrets (jamais renvoyés en clair),
// avec la variable d'environnement correspondante (utilisée si rien n'est enregistré en base).
const PLATFORMS = {
  bigbluebutton: {
    label: 'BigBlueButton',
    config: [
      { key: 'url', label: 'URL du serveur', env: 'BBB_URL', required: true, placeholder: 'https://bbb.exemple.com/bigbluebutton' },
      { key: 'checksum_algorithm', label: 'Algorithme de checksum', env: 'BBB_CHECKSUM_ALGORITHM', placeholder: 'sha256 (ou sha1)' },
    ],
    secrets: [{ key: 'secret', label: 'Secret partagé (BBB_SECRET)', env: 'BBB_SECRET', required: true }],
  },
  google_meet: {
    label: 'Google Meet',
    config: [
      { key: 'client_id', label: 'Client ID OAuth', env: 'GOOGLE_CLIENT_ID', required: true },
      { key: 'redirect_uri', label: 'URI de redirection OAuth', env: 'GOOGLE_REDIRECT_URI', placeholder: 'http://localhost:5000/api/video/google/callback' },
      { key: 'access_type', label: "Type d'accès à la réunion", env: 'GOOGLE_MEET_ACCESS_TYPE', placeholder: 'TRUSTED | RESTRICTED | OPEN' },
    ],
    secrets: [
      { key: 'client_secret', label: 'Client secret OAuth', env: 'GOOGLE_CLIENT_SECRET', required: true },
      // Renseigné automatiquement par le bouton « Connecter Google Meet » (ou via GOOGLE_REFRESH_TOKEN).
      { key: 'refresh_token', label: 'Jeton de rafraîchissement', env: 'GOOGLE_REFRESH_TOKEN', required: true, managed: true },
    ],
  },
  jitsi: {
    label: 'Jitsi Meet',
    config: [
      { key: 'url', label: 'URL du serveur Jitsi', env: 'JITSI_URL', required: true, placeholder: 'https://meet.exemple.com (ou https://8x8.vc)' },
      { key: 'app_id', label: 'Application ID (JWT)', env: 'JITSI_APP_ID', required: true },
      { key: 'key_id', label: 'Key ID (JaaS 8x8, RS256)', env: 'JITSI_KEY_ID' },
    ],
    secrets: [
      { key: 'app_secret', label: 'Secret JWT (instance auto-hébergée, HS256)', env: 'JITSI_APP_SECRET' },
      { key: 'private_key', label: 'Clé privée PEM (JaaS 8x8, RS256)', env: 'JITSI_PRIVATE_KEY' },
    ],
  },
};

const PLATFORM_IDS = Object.keys(PLATFORMS);

module.exports = { PLATFORMS, PLATFORM_IDS };
