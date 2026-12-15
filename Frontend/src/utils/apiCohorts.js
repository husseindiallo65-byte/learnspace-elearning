const API_ORIGIN = 'http://localhost:5000';
const API_URL = `${API_ORIGIN}/api`;

/** URL complète d'une image de couverture (le serveur renvoie un chemin /uploads/...). */
export const coverSrc = (url) => (!url ? null : /^(https?:|data:)/.test(url) ? url : `${API_ORIGIN}${url}`);

const cohortFetch = async (endpoint, { method = 'GET', body } = {}) => {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_URL}/cohorts${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    // Fastify refuse un POST JSON sans corps : on envoie toujours au moins {}.
    body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || `Erreur ${response.status}`);
  return data;
};

export const listCohortsApi = () => cohortFetch('');
export const listAvailableCohortsApi = () => cohortFetch('/available');
export const getPublicCohortApi = (id) => cohortFetch(`/${id}/public`);
export const getCohortStatsApi = () => cohortFetch('/stats');
export const listMembershipsApi = () => cohortFetch('/memberships');
export const listAllAnnouncementsApi = () => cohortFetch('/announcements');
export const listAllResourcesApi = () => cohortFetch('/resources');
export const getCohortCalendarApi = () => cohortFetch('/calendar');
export const getCohortApi = (id) => cohortFetch(`/${id}`);
export const createCohortApi = (cohort) => cohortFetch('', { method: 'POST', body: cohort });
export const updateCohortApi = (id, cohort) => cohortFetch(`/${id}`, { method: 'PUT', body: cohort });
export const deleteCohortApi = (id) => cohortFetch(`/${id}`, { method: 'DELETE' });
export const joinCohortApi = (id) => cohortFetch(`/${id}/join`, { method: 'POST' });
export const cancelJoinApi = (id) => cohortFetch(`/${id}/join`, { method: 'DELETE' });
export const setEnrollmentStatusApi = (id, studentId, status) =>
  cohortFetch(`/${id}/students/${studentId}/status`, { method: 'PUT', body: { status } });
export const uploadCoverApi = (id, image) => cohortFetch(`/${id}/cover`, { method: 'PUT', body: { image } });
export const deleteCoverApi = (id) => cohortFetch(`/${id}/cover`, { method: 'DELETE' });
export const addCohortStudentApi = (id, studentId) => cohortFetch(`/${id}/students`, { method: 'POST', body: { studentId } });
export const removeCohortStudentApi = (id, studentId) => cohortFetch(`/${id}/students/${studentId}`, { method: 'DELETE' });
export const setCohortProgressApi = (id, studentId, progress, note) =>
  cohortFetch(`/${id}/students/${studentId}/progress`, { method: 'PUT', body: { progress, note } });
export const createSessionApi = (id, session) => cohortFetch(`/${id}/sessions`, { method: 'POST', body: session });
export const cancelSessionApi = (id, itemId) => cohortFetch(`/${id}/sessions/${itemId}/cancel`, { method: 'POST' });
export const deleteSessionApi = (id, itemId) => cohortFetch(`/${id}/sessions/${itemId}`, { method: 'DELETE' });
export const createAnnouncementApi = (id, announcement) => cohortFetch(`/${id}/announcements`, { method: 'POST', body: announcement });
export const deleteAnnouncementApi = (id, itemId) => cohortFetch(`/${id}/announcements/${itemId}`, { method: 'DELETE' });
export const createResourceApi = (id, resource) => cohortFetch(`/${id}/resources`, { method: 'POST', body: resource });
export const deleteResourceApi = (id, itemId) => cohortFetch(`/${id}/resources/${itemId}`, { method: 'DELETE' });
