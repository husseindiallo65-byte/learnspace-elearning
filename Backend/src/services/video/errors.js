// Erreur métier de la visioconférence. `status` = code HTTP, `videoCode` = code stable pour le frontend.
class VideoError extends Error {
  constructor(status, videoCode, message) {
    super(message);
    this.status = status;
    this.videoCode = videoCode;
  }
}

const notConfigured = (label, missing = []) => new VideoError(
  409, 'CONFIG_REQUIRED',
  `Configuration requise : ${label} n'est pas configuré${missing.length ? ` (manquant : ${missing.join(', ')})` : ''}.`
);
const authFailed = (label, detail) => new VideoError(502, 'AUTH_FAILED', `Échec d'authentification auprès de ${label}${detail ? ` : ${detail}` : '.'}`);
const createFailed = (label, detail) => new VideoError(502, 'CREATE_FAILED', `La création de la réunion a échoué sur ${label}${detail ? ` : ${detail}` : '.'}`);
const linkFailed = (label, detail) => new VideoError(502, 'LINK_FAILED', `Le lien de connexion ne peut pas être généré (${label})${detail ? ` : ${detail}` : '.'}`);
const unavailable = (label, detail) => new VideoError(502, 'MEETING_UNAVAILABLE', `La réunion est indisponible sur ${label}${detail ? ` : ${detail}` : '.'}`);
const noRecording = (detail) => new VideoError(404, 'RECORDING_UNAVAILABLE', detail || "L'enregistrement n'est pas disponible.");

module.exports = { VideoError, notConfigured, authFailed, createFailed, linkFailed, unavailable, noRecording };
