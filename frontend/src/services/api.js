import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const api = axios.create({
  baseURL: configuredApiUrl ? configuredApiUrl.replace(/\/+$/, '') : '/api'
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('invoiceguard.token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, (error) => {
  const isLoginRequest = error.config?.url?.endsWith('/auth/login');
  if (error.response?.status === 401 && !isLoginRequest && sessionStorage.getItem('invoiceguard.token')) {
    sessionStorage.removeItem('invoiceguard.token');
    window.dispatchEvent(new Event('invoiceguard:unauthorized'));
  }
  return Promise.reject(error);
});

export default api;

