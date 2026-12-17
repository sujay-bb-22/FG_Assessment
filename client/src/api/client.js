import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({ baseURL, timeout: 8_000, headers: { Accept: 'application/json' } });

let accessToken = null;
let onUnauthorized = () => {};
export function setAccessToken(token) { accessToken = token; }
export function setUnauthorizedHandler(handler) { onUnauthorized = handler; }

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !/\/auth\/(login|register)$/.test(error.config?.url || '')) onUnauthorized();
    const message = error.response?.data?.error?.message
      || (error.code === 'ECONNABORTED' ? 'The API request timed out.' : 'FlowGate API is unavailable. Start the backend and try again.');
    return Promise.reject(new Error(message, { cause: error }));
  },
);

export function getApiBaseUrl() {
  return baseURL;
}
