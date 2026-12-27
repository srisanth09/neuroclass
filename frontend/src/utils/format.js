/**
 * Formatting helpers for file sizes, timestamps, probabilities, and API errors.
 */

/**
 * Convert a byte count into a human-readable string (e.g. "2.4 MB").
 */
export function formatBytes(bytes) {
  if (bytes == null || Number.isNaN(Number(bytes))) return "—";
  const value = Number(bytes);
  if (value === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const scaled = value / 1024 ** index;
  return `${scaled.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

/**
 * Format an ISO timestamp into a concise local date/time label.
 */
export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Format an ISO timestamp as a short calendar date (e.g. "Dec 26, 2026").
 */
export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Format a [0, 1] probability score as a percentage string.
 */
export function formatPercent(probability, decimals = 1) {
  if (probability == null || Number.isNaN(Number(probability))) return "—";
  return `${(Number(probability) * 100).toFixed(decimals)}%`;
}

/**
 * Extract a user-friendly error message from an Axios/FastAPI error object.
 * Handles both string ``detail`` values and Pydantic validation error lists.
 */
export function extractErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;

  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "";
        return field ? `${field}: ${item.msg}` : item.msg;
      })
      .join(" ");
  }

  if (error?.message === "Network Error") {
    return "Cannot reach the NeuroClass backend server. Please verify it is running.";
  }

  return error?.message || fallback;
}

/**
 * Map a numeric role_id to a role name only as a fallback when role_name is absent.
 */
export function resolveRoleName(user) {
  if (!user) return "User";
  if (user.role_name) return user.role_name;
  const fallback = { 1: "Admin", 2: "Researcher", 3: "User" };
  return fallback[user.role_id] || "User";
}

/**
 * Normalize model class labels (including legacy class_0/class_1) to display names.
 */
export function formatClassLabel(value) {
  if (!value) return "—";
  const normalized = String(value).toLowerCase();
  if (normalized === "class_0" || normalized === "healthy") return "Healthy";
  if (normalized === "class_1" || normalized === "adhd") return "ADHD";
  return value;
}
