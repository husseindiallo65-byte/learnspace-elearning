const API_URL = 'http://localhost:5000/api';

/** Cours de l'enseignant, inscrits et résultats de quiz (réservé aux enseignants). */
export const getTeacherOverviewApi = async (courseIds = []) => {
  const token = localStorage.getItem('token');
  const qs = courseIds.length ? `?courseIds=${encodeURIComponent(courseIds.join(','))}` : '';
  const response = await fetch(`${API_URL}/teacher/overview${qs}`, {
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erreur ${response.status}`);
  return data;
};
