import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'mindora_auth_token';

const baseURL = import.meta.env?.VITE_API_URL || '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function normalizeApiError(error) {
  if (error?.response) {
    const { status, data } = error.response;
    return {
      status,
      code: data?.error || 'API_ERROR',
      message:
        data?.message ||
        (status === 503
          ? 'Service is temporarily unavailable. Check backend database or AI configuration.'
          : 'The request could not be completed.'),
      details: data?.details || null,
    };
  }

  if (error?.request) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the MINDORA server. Confirm the backend is running.',
      details: null,
    };
  }

  return {
    status: 0,
    code: 'CLIENT_ERROR',
    message: error?.message || 'An unexpected error occurred.',
    details: null,
  };
}

export const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = error?.config?.url || '';
    const isAuthAttempt = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register');

    if (status === 401 && !isAuthAttempt && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler(normalizeApiError(error));
    }

    return Promise.reject(normalizeApiError(error));
  }
);
