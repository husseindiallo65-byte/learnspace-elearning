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
  localStorage.setItem('user', JSON.stringify(data.user));
  return data.user;
};

export const registerApi = async (userData) => {
  const data = await authFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData)
  });
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
  return data.user;
};

export const getMeApi = async () => {
  const data = await authFetch('/auth/me');
  localStorage.setItem('user', JSON.stringify(data.user));
  return data.user;
};

export const logoutApi = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};
