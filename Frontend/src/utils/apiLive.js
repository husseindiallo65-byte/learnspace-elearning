const API_URL = 'http://localhost:5000/api/live';

// Séances en direct, replays et notifications. Les droits sont revérifiés par le serveur à chaque appel.
const liveFetch = async (endpoint, { method = 'GET', body } = {}) => {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Erreur ${response.status}`);
    error.code = data.code;
    throw error;
  }
  return data;
};

const qs = (filters = {}) => {
  const p = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
  return p.toString() ? `?${p}` : '';
};

export const listLiveSessionsApi = (filters) => liveFetch(`/sessions${qs(filters)}`);
export const listReplaysApi = () => liveFetch('/replays');
export const playReplayApi = (id) => liveFetch(`/recordings/${id}/play`, { method: 'POST' });
export const syncRecordingsApi = (sessionId) => liveFetch(`/sessions/${sessionId}/sync-recordings`, { method: 'POST' });
export const listNotificationsApi = () => liveFetch('/notifications');
export const markNotificationsReadApi = (ids) => liveFetch('/notifications/read', { method: 'POST', body: { ids } });

export const API_ORIGIN = 'http://localhost:5000';
export const deleteRecordingApi = (id) => liveFetch(`/recordings/${id}`, { method: 'DELETE' });

// Import d'un enregistrement vidéo (XMLHttpRequest pour suivre la progression). Les champs texte doivent précéder le fichier.
export const uploadRecordingApi = (sessionId, { file, title, durationSeconds }, onProgress) => new Promise((resolve, reject) => {
  const form = new FormData();
  if (title) form.append('title', title);
  if (durationSeconds) form.append('duration_seconds', String(Math.round(durationSeconds)));
  form.append('file', file);
  const xhr = new XMLHttpRequest();
  xhr.open('POST', `${API_URL}/sessions/${sessionId}/recordings`);
  const token = localStorage.getItem('token');
  if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
  xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
  xhr.onerror = () => reject(new Error('Connexion au serveur impossible pendant l’envoi.'));
  xhr.onload = () => {
    let data = {};
    try { data = JSON.parse(xhr.responseText); } catch { /* réponse non JSON */ }
    if (xhr.status >= 200 && xhr.status < 300) resolve(data);
    else { const e = new Error(data.error || `Erreur ${xhr.status}`); e.code = data.code; reject(e); }
  };
  xhr.send(form);
});
