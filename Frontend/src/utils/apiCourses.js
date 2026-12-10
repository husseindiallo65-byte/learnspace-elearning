const API_URL = 'http://localhost:5000/api';

const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...options.headers
  };

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Erreur ${response.status}`);
  }

  return response.json();
};

export const getCoursesApi = () => apiFetch('/courses');
export const getCourseDetailApi = (identifier) => apiFetch(`/courses/${identifier}`);
export const getEnrollmentsApi = () => apiFetch('/enrollments');
export const enrollCourseApi = (courseId) => apiFetch('/enrollments', {
  method: 'POST',
  body: JSON.stringify({ course_id: courseId })
});
export const removeEnrollmentApi = (id) => apiFetch(`/enrollments/${id}`, { method: 'DELETE' });
export const getQuizResultsApi = () => apiFetch('/quiz-results');
export const saveQuizResultsApi = (results) => apiFetch('/quiz-results', {
  method: 'POST',
  body: JSON.stringify(results),
  headers: { 'Content-Type': 'application/json' }
});

// Progress API
export const getProgressApi = () => apiFetch('/progress');
export const saveProgressApi = (progress) => apiFetch('/progress', {
  method: 'POST',
  body: JSON.stringify(progress),
  headers: { 'Content-Type': 'application/json' }
});
export const completeLessonApi = (lessonId) => apiFetch('/progress/lesson', {
  method: 'POST',
  body: JSON.stringify({ lesson_id: lessonId }),
  headers: { 'Content-Type': 'application/json' }
});

// Favorites API
export const getFavoritesApi = () => apiFetch('/favorites');
export const toggleFavoriteApi = (courseId) => apiFetch('/favorites', {
  method: 'POST',
  body: JSON.stringify({ course_id: courseId }),
  headers: { 'Content-Type': 'application/json' }
});

// Last chapter API
export const getLastChapterApi = (courseId) => apiFetch(`/courses/${courseId}/last-chapter`);
export const saveLastChapterApi = (courseId, chapterId) => apiFetch(`/courses/${courseId}/last-chapter`, {
  method: 'POST',
  body: JSON.stringify({ chapter_id: chapterId }),
  headers: { 'Content-Type': 'application/json' }
});

// Resource downloads API
export const getResourceDownloadsApi = () => apiFetch('/resource-downloads');
export const saveResourceDownloadApi = (download) => apiFetch('/resource-downloads', {
  method: 'POST',
  body: JSON.stringify(download),
  headers: { 'Content-Type': 'application/json' }
});
