"""Singleton model loader and batched CPU inference for CNN-Transformer predictions."""

from pathlib import Path

import numpy as np
import torch

from ml_model.architecture import CNNTransformer

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "artifacts" / "cnn_transformer_bag_best.pth"
NORMALIZATION_PATH = BASE_DIR / "artifacts" / "normalization_stats.npz"

DEVICE = torch.device("cpu")
BATCH_SIZE = 32

EXPECTED_CHANNELS = 26
EXPECTED_SAMPLES = 1000

CLASS_LABELS = {
    0: "Healthy",
    1: "ADHD",
}

# Cached model and per-channel z-score stats loaded once per worker process.
_model = None
_channel_mean = None
_channel_std = None


def load_model() -> CNNTransformer:
    """Load trained CNN-Transformer weights and normalization stats lazily once.

    Uses ``weights_only=True`` with an explicit NumPy allowlist to guard against
    unsafe pickle deserialization while supporting trusted checkpoint scalars.
    """
    global _model, _channel_mean, _channel_std

    if _model is not None:
        return _model

    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model checkpoint not found: {MODEL_PATH}")

    if not NORMALIZATION_PATH.exists():
        raise FileNotFoundError(f"Normalization file not found: {NORMALIZATION_PATH}")

    with torch.serialization.safe_globals([
        np._core.multiarray.scalar,
        np.dtype,
        np.dtypes.Float64DType,
    ]):
        checkpoint = torch.load(
            MODEL_PATH,
            map_location=DEVICE,
            weights_only=True,
        )

    if "model_state_dict" not in checkpoint:
        raise ValueError("Checkpoint does not contain model_state_dict.")

    model = CNNTransformer().to(DEVICE)
    model.load_state_dict(checkpoint["model_state_dict"], strict=True)
    model.eval()

    with np.load(NORMALIZATION_PATH) as stats:
        channel_mean = stats["channel_mean"].astype(np.float32)
        channel_std = stats["channel_std"].astype(np.float32)

    if channel_mean.shape != (EXPECTED_CHANNELS,):
        raise ValueError("Invalid channel_mean shape.")

    if channel_std.shape != (EXPECTED_CHANNELS,):
        raise ValueError("Invalid channel_std shape.")

    if not np.isfinite(channel_mean).all():
        raise ValueError("channel_mean contains invalid values.")

    if not np.isfinite(channel_std).all():
        raise ValueError("channel_std contains invalid values.")

    if np.any(channel_std <= 0):
        raise ValueError("channel_std must contain positive values.")

    _model = model
    _channel_mean = channel_mean
    _channel_std = channel_std

    return _model


def predict_epochs(epochs: np.ndarray) -> dict:
    """Generate epoch-level and participant-level class probability predictions.

    Args:
        epochs: Float array of shape ``(num_epochs, 26, 1000)`` in microvolts.

    Returns:
        Dictionary with epoch count, per-epoch probabilities/predictions, averaged
        participant probabilities (``Healthy`` for class 0 and ``ADHD`` for
        class 1), argmax index, and mapped label.
    """
    model = load_model()
    epochs = np.asarray(epochs, dtype=np.float32)

    if epochs.ndim != 3:
        raise ValueError(
            "Expected EEG input with 3 dimensions: (epochs, channels, samples)."
        )

    if epochs.shape[0] == 0:
        raise ValueError("No EEG epochs provided.")

    if epochs.shape[1:] != (EXPECTED_CHANNELS, EXPECTED_SAMPLES):
        raise ValueError(
            f"Expected input shape (N, 26, 1000), got {epochs.shape}."
        )

    if not np.isfinite(epochs).all():
        raise ValueError("EEG input contains NaN or infinite values.")

    # Apply z-score normalization using the training-set channel statistics.
    normalized_epochs = (
        epochs - _channel_mean[None, :, None]
    ) / _channel_std[None, :, None]

    all_probabilities = []

    with torch.inference_mode():
        for start in range(0, len(normalized_epochs), BATCH_SIZE):
            batch = normalized_epochs[start : start + BATCH_SIZE]
            input_tensor = torch.from_numpy(np.ascontiguousarray(batch)).to(DEVICE)
            logits = model(input_tensor)
            probabilities = torch.softmax(logits, dim=1)
            all_probabilities.append(probabilities.cpu().numpy())

    epoch_probabilities = np.concatenate(all_probabilities, axis=0)
    # Participant-level score is the mean probability across all recording epochs.
    participant_probabilities = epoch_probabilities.mean(axis=0)
    epoch_predictions = epoch_probabilities.argmax(axis=1)
    participant_prediction = int(participant_probabilities.argmax())

    return {
        "epochs_processed": int(len(epochs)),
        "epoch_probabilities": epoch_probabilities.tolist(),
        "participant_probabilities": {
            CLASS_LABELS[0]: float(participant_probabilities[0]),
            CLASS_LABELS[1]: float(participant_probabilities[1]),
        },
        "epoch_predictions": epoch_predictions.tolist(),
        "participant_predicted_class_index": participant_prediction,
        "participant_predicted_label": CLASS_LABELS[participant_prediction],
    }
