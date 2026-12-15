const API_URL = 'http://localhost:5000/api/video';

// Les erreurs portent le code stable du backend (CONFIG_REQUIRED, AUTH_FAILED, NOT_STARTED…).
const videoFetch = async (endpoint, { method = 'GET', body } = {}) => {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || data.message || `Erreur ${response.status}`);
    error.code = data.code;
    throw error;
  }
  return data;
};

// Administration (les secrets ne sont jamais renvoyés : seulement « configuré » ou non).
export const getVideoSettingsApi = () => videoFetch('/settings');
export const saveVideoPlatformApi = (platform, payload) => videoFetch(`/settings/${platform}`, { method: 'PUT', body: payload });
export const testVideoPlatformApi = (platform) => videoFetch(`/settings/${platform}/test`, { method: 'POST' });
export const setDefaultVideoPlatformApi = (platform) => videoFetch('/settings/default', { method: 'PUT', body: { platform } });
export const getGoogleAuthUrlApi = () => videoFetch('/google/auth-url');
export const disconnectGoogleApi = () => videoFetch('/google/connection', { method: 'DELETE' });

// Séances
export const listAvailableVideoPlatformsApi = () => videoFetch('/available');
export const getJoinLinkApi = (sessionId) => videoFetch(`/sessions/${sessionId}/join-link`, { method: 'POST' });
export const startMeetingApi = (sessionId) => videoFetch(`/sessions/${sessionId}/start`, { method: 'POST' });
export const endMeetingApi = (sessionId) => videoFetch(`/sessions/${sessionId}/end`, { method: 'POST' });
export const syncMeetingApi = (sessionId) => videoFetch(`/sessions/${sessionId}/sync`, { method: 'POST' });
export const getRecordingsApi = (sessionId) => videoFetch(`/sessions/${sessionId}/recordings`);
export const createMeetingApi = (sessionId, platform) => videoFetch('/meetings', { method: 'POST', body: { session_id: sessionId, platform } });
