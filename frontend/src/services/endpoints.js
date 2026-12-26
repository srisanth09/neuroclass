/**
 * Centralized API endpoint wrappers matching the existing FastAPI contracts.
 */

import api from "./api";

export const healthApi = {
  check: () => api.get("/health").then((r) => r.data),
};

export const authApi = {
  register: (payload) => api.post("/auth/register", payload).then((r) => r.data),
  login: (payload) => api.post("/auth/login", payload).then((r) => r.data),
  me: () => api.get("/auth/me").then((r) => r.data),
  logout: () => api.post("/auth/logout", {}).then((r) => r.data),
};

export const usersApi = {
  me: () => api.get("/users/me").then((r) => r.data),
  list: (skip = 0, limit = 50) =>
    api.get("/users/", { params: { skip, limit } }).then((r) => r.data),
  get: (userId) => api.get(`/users/${userId}`).then((r) => r.data),
  update: (userId, payload) =>
    api.put(`/users/${userId}`, payload).then((r) => r.data),
  updateStatus: (userId, is_active) =>
    api.patch(`/users/${userId}/status`, { is_active }).then((r) => r.data),
  updateRole: (userId, role_name) =>
    api.put(`/admin/users/${userId}/role`, { role_name }).then((r) => r.data),
};

export const datasetsApi = {
  list: () => api.get("/datasets/").then((r) => r.data),
  get: (datasetId) => api.get(`/datasets/${datasetId}`).then((r) => r.data),
  remove: (datasetId) => api.delete(`/datasets/${datasetId}`).then((r) => r.data),
  upload: (eegFile, channelsFile, onProgress) => {
    const formData = new FormData();
    formData.append("file", eegFile);
    if (channelsFile) {
      formData.append("channels_file", channelsFile);
    }

    return api
      .post("/datasets/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 180000,
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      })
      .then((r) => r.data);
  },
};

export const modelsApi = {
  list: () => api.get("/models/").then((r) => r.data),
  get: (modelId) => api.get(`/models/${modelId}`).then((r) => r.data),
  create: (payload) => api.post("/models/", payload).then((r) => r.data),
  activate: (modelId) =>
    api.patch(`/models/${modelId}/activate`).then((r) => r.data),
  remove: (modelId) => api.delete(`/models/${modelId}`).then((r) => r.data),
};

export const predictionsApi = {
  list: () => api.get("/predictions/").then((r) => r.data),
  get: (predictionId) => api.get(`/predictions/${predictionId}`).then((r) => r.data),
  // EEG preprocessing and CNN-Transformer inference can take longer than standard calls.
  create: (dataset_id) =>
    api
      .post("/predictions/", { dataset_id }, { timeout: 120000 })
      .then((r) => r.data),
};

export const auditApi = {
  list: ({ skip = 0, limit = 25, action } = {}) =>
    api
      .get("/audit-logs/", {
        params: {
          skip,
          limit,
          ...(action ? { action } : {}),
        },
      })
      .then((r) => r.data),
};
