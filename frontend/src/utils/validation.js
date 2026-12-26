/**
 * Client-side validation helpers mirroring existing FastAPI constraints.
 */

export const ALLOWED_EEG_EXTENSIONS = [".bdf", ".edf", ".fif"];
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

/**
 * Return the lowercase file extension including the leading dot.
 */
export function getFileExtension(filename = "") {
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index).toLowerCase() : "";
}

/**
 * Basic email syntax check for immediate form feedback.
 */
export function isValidEmail(email = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Validate EEG recording and optional/required channels.tsv before upload.
 * Mirrors the exact backend checks in ``app/api/datasets.py``.
 */
export function validateDatasetUpload(eegFile, channelsFile) {
  if (!eegFile) {
    return "Please select an EEG recording file (.bdf, .edf, or .fif).";
  }

  const ext = getFileExtension(eegFile.name);
  if (!ALLOWED_EEG_EXTENSIONS.includes(ext)) {
    return `Unsupported file format "${ext || "unknown"}". Allowed formats: .bdf, .edf, .fif.`;
  }

  if (eegFile.size === 0) {
    return "The selected EEG file is empty.";
  }

  if (eegFile.size > MAX_UPLOAD_BYTES) {
    return "The selected EEG file exceeds the 100 MB upload limit.";
  }

  if (ext === ".bdf") {
    if (!channelsFile) {
      return "BDF recordings require a matching channels.tsv metadata file.";
    }
    if (getFileExtension(channelsFile.name) !== ".tsv") {
      return "Channel metadata must be a .tsv file.";
    }
    if (channelsFile.size === 0) {
      return "The selected channels.tsv file is empty.";
    }
    if (channelsFile.size > MAX_UPLOAD_BYTES) {
      return "The channels.tsv file exceeds the 100 MB upload limit.";
    }
  } else if (channelsFile) {
    return "channels.tsv is currently accepted only with BDF recordings.";
  }

  return null;
}

/**
 * Validate an ML model registration payload before submitting to the backend.
 */
export function validateModelForm({ model_name, version, model_path }) {
  if (!model_name || model_name.trim().length < 2) {
    return "Model name must be at least 2 characters.";
  }
  if (!version || version.trim().length < 1) {
    return "Model version is required.";
  }
  if (!model_path || model_path.trim().length < 1) {
    return "Model artifact path is required.";
  }
  const normalizedParts = model_path.replace(/\\/g, "/").split("/");
  if (normalizedParts.includes("..")) {
    return "Model path must not contain '..' traversal segments.";
  }
  return null;
}
