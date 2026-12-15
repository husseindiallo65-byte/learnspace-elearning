const API_URL = 'http://localhost:5000/api';

const authFetch = async (endpoint, options = {}) => {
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

export const loginApi = async (email, password) => {
  const data = await authFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  localStorage.setItem('token', data.token);
  return data.user;
};

export const registerApi = async (userData) => {
  const data = await authFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData)
  });
  localStorage.setItem('token', data.token);
  return data.user;
};

export const getMeApi = async () => {
  const data = await authFetch('/auth/me');
  return data.user;
};

// Déconnexion : le jeton est d'abord révoqué côté serveur (inutilisable même s'il a été copié), puis supprimé localement.
export const logoutApi = () => {
  const token = localStorage.getItem('token');
  if (token) {
    fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' }).catch(() => {});
  }
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

export const forgotPasswordApi = (email) => authFetch('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
export const resetPasswordApi = (token, password) => authFetch('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
export const verifyEmailApi = (token) => authFetch('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
export const changePasswordApi = async (currentPassword, newPassword) => {
  const data = await authFetch('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) });
  if (data.token) localStorage.setItem('token', data.token); // la session courante reste ouverte, les autres sont fermées
  return data;
};
export const logoutAllApi = () => authFetch('/auth/logout-all', { method: 'POST', body: '{}' });
