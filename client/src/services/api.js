import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 45000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('asistencia_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (
      err.response &&
      err.response.status === 401 &&
      !window.location.pathname.startsWith('/a/') &&
      !window.location.pathname.startsWith('/login')
    ) {
      localStorage.removeItem('asistencia_token');
      localStorage.removeItem('asistencia_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export function buildDocumentUrl(eventoId, type, { inline = false } = {}) {
  const token = localStorage.getItem('asistencia_token') || '';
  const q = new URLSearchParams();
  if (token) q.set('token', token);
  if (inline) q.set('inline', '1');
  return `/api/eventos/${eventoId}/download/${type}?${q.toString()}`;
}

export function buildPublicAttendanceUrl(slug, publicBaseUrl = '') {
  const base = (publicBaseUrl || window.location.origin).replace(/\/+$/, '');
  return `${base}/a/${slug}`;
}

export default api;
