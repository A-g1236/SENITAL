import axios, { AxiosInstance } from 'axios';

// All admin requests go through `/api/sentinel/v1/*` to stay aligned with the
// Flask backend in `backend/app/api/`. The dev server proxies this prefix; in
// prod the dashboard is served from the same origin as the API.
export const API_PREFIX = '/api/sentinel/v1';
export const AUTH_PREFIX = '/api/sentinel/auth';

const api: AxiosInstance = axios.create({
  baseURL: '',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('sentinel_token');
  if (token && cfg.headers) {
    cfg.headers.Authorization = `Bearer ${token}`;
  }
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err?.response?.status === 401) {
      localStorage.removeItem('sentinel_token');
    }
    return Promise.reject(err);
  },
);

export default api;
