/**
 * Shared Axios client for communicating with the NeuroClass FastAPI backend.
 *
 * Security design:
 * - Short-lived JWT access tokens live strictly in memory (never localStorage),
 *   preventing persistent token theft via XSS.
 * - Long-lived refresh tokens travel via the backend's HttpOnly, SameSite=Lax
 *   cookie when ``withCredentials: true`` is enabled.
 * - Concurrent 401 responses share a single in-flight refresh call so rotated
 *   refresh tokens never race and revoke each other.
 */

import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
});

// In-memory access token storage controlled by AuthContext.
let accessToken = null;
let refreshPromise = null;
let onUnauthorizedCallback = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

/**
 * Request a fresh access token using the HttpOnly refresh cookie.
 * Uses a plain axios call so this request never loops through the interceptor.
 */
export async function requestTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(
        `${API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true, timeout: 10000 }
      )
      .then((response) => {
        const newToken = response.data?.access_token || null;
        setAccessToken(newToken);
        return newToken;
      })
      .catch((error) => {
        setAccessToken(null);
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// Attach the in-memory Bearer token to every outgoing API request.
api.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Automatically refresh once on 401 responses for protected endpoints.
const AUTH_BYPASS_PATHS = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || "";
    const shouldBypass = AUTH_BYPASS_PATHS.some((path) => url.includes(path));

    if (status === 401 && !shouldBypass && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const newToken = await requestTokenRefresh();
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        }
      } catch {
        if (typeof onUnauthorizedCallback === "function") {
          onUnauthorizedCallback();
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
