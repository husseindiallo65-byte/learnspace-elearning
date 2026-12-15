const API_URL = 'http://localhost:5000/api';

const adminFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_URL}/admin${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  const data = await response.json().catch(() => ({}));
  // L'import renvoie un 400 avec le détail des erreurs : on le laisse remonter.
  if (!response.ok && !data.errors) throw new Error(data.error || `Erreur ${response.status}`);
  return data;
};

export const listUsersApi = () => adminFetch('/users');
export const listEnrollmentsApi = () => adminFetch('/enrollments');
export const listSecurityLogsApi = (filters = {}) => {
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '' && v != null));
  return adminFetch(`/security-logs?${params}`);
};
export const listPaymentsApi = () => adminFetch('/payments');
export const listQuizResultsApi = () => adminFetch('/quiz-results');
export const getAdminStatsApi = () => adminFetch('/stats');
export const deleteEnrollmentApi = (id) => adminFetch(`/enrollments/${id}`, { method: 'DELETE' });
export const listTeachersApi = () => adminFetch('/users?role=teacher');
export const createTeacherApi = (teacher) => adminFetch('/teachers', { method: 'POST', body: JSON.stringify(teacher) });
export const importTeachersApi = (teachers) => adminFetch('/teachers/import', { method: 'POST', body: JSON.stringify({ teachers }) });
export const deleteTeacherApi = (id) => adminFetch(`/teachers/${id}`, { method: 'DELETE' });

/** Analyse un CSV/texte « nom, email[, mot de passe] » (séparateur , ou ;). L'en-tête est facultatif. */
export function parseTeachersCsv(text) {
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const rows = lines.map((line) => line.split(/[;,\t]/).map((cell) => cell.trim().replace(/^"|"$/g, '')));
  if (rows.length && /nom|name/i.test(rows[0][0]) && /mail/i.test(rows[0][1] || '')) rows.shift();
  return rows.map(([name, email, password]) => ({ name, email, password: password || undefined }));
}
