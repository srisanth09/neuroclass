"""EEG BDF preprocessing pipeline mirroring the original model training steps."""

import io
from pathlib import Path
import tempfile
from typing import Any

from fastapi import HTTPException
import mne
import numpy as np
import pandas as pd

EXPECTED_CHANNELS = 26
EXPECTED_SAMPLES = 1000

TARGET_SFREQ = 250
EPOCH_SECONDS = 4

NOTCH_HZ = 50
LOW_HZ = 1
HIGH_HZ = 45

# Peak-to-peak amplitude threshold in microvolts used for QC flagging (flag-only).
P2P_THRESHOLD_UV = 200.0

# Exact 10-20 channel ordering expected by the trained CNN-Transformer weights.
EXPECTED_EEG_CHANNELS = [
    "Fp1", "Fp2", "F7", "F3", "Fz", "F4", "F8", "FC3", "FCz", "FC4",
    "T7", "C3", "Cz", "C4", "T8", "CP3", "CPz", "CP4", "P7", "P3",
    "Pz", "P4", "P8", "O1", "Oz", "O2",
]


def preprocess_bdf(
    bdf_bytes: bytes,
    tsv_bytes: bytes,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Preprocess raw BDF bytes and channel metadata TSV into normalized-ready epochs.

    Steps:
    1. Parse ``channels.tsv`` and verify required ``name`` and ``type`` columns.
    2. Write BDF bytes to an isolated temporary directory for MNE loading.
    3. Map channel types, retain EEG channels, and verify exact channel ordering.
    4. Apply 50 Hz notch filter, 1–45 Hz bandpass filter, and resample to 250 Hz.
    5. Segment into non-overlapping 4-second epochs and convert Volts -> microvolts.
    6. Compute peak-to-peak amplitude quality-control flags without dropping epochs.

    Returns:
        ``(epochs, qc_report)`` where ``epochs`` has shape ``(N, 26, 1000)``.

    Raises:
        HTTPException: 400 if TSV cannot be parsed; 422 if BDF/channel validation fails.
    """
    try:
        channels = pd.read_csv(
            io.StringIO(tsv_bytes.decode("utf-8-sig")),
            sep="\t",
        )
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Could not parse channels TSV file. Ensure it is valid UTF-8 tab-separated text.",
        )

    required_columns = {"name", "type"}
    if not required_columns.issubset(channels.columns):
        raise HTTPException(
            status_code=422,
            detail="channels.tsv must contain 'name' and 'type' columns.",
        )

    try:
        with tempfile.TemporaryDirectory(prefix="eeg_upload_") as temp_dir:
            bdf_path = Path(temp_dir) / "uploaded_recording.bdf"
            bdf_path.write_bytes(bdf_bytes)

            raw = mne.io.read_raw_bdf(
                str(bdf_path),
                preload=True,
                verbose="ERROR",
            )

            type_mapping = {}
            for _, row in channels.iterrows():
                name = str(row["name"]).strip()
                channel_type = str(row["type"]).strip().lower()
                if name in raw.ch_names and channel_type in {
                    "eeg", "eog", "ecg", "emg", "misc"
                }:
                    type_mapping[name] = channel_type

            if not type_mapping:
                raise ValueError(
                    "No channel names from TSV matched the BDF recording."
                )

            raw.set_channel_types(type_mapping, verbose="ERROR")
            raw.pick(picks="eeg")

            if raw.ch_names != EXPECTED_EEG_CHANNELS:
                raise ValueError(
                    "EEG channels/order do not match model training order. "
                    f"Expected {EXPECTED_EEG_CHANNELS}; found {raw.ch_names}"
                )

            original_sfreq = float(raw.info["sfreq"])
            original_duration = float(raw.n_times / original_sfreq)

            # Match training preprocessing: 50 Hz notch, 1-45 Hz bandpass, 250 Hz resample.
            raw.notch_filter(freqs=[NOTCH_HZ], verbose="ERROR")
            raw.filter(l_freq=LOW_HZ, h_freq=HIGH_HZ, verbose="ERROR")
            raw.resample(TARGET_SFREQ, verbose="ERROR")

            mne_epochs = mne.make_fixed_length_epochs(
                raw,
                duration=EPOCH_SECONDS,
                overlap=0,
                preload=True,
                verbose="ERROR",
            )

            # MNE stores voltages in Volts; convert to microvolts to match training stats.
            epochs = (mne_epochs.get_data() * 1e6).astype(np.float32)

        if epochs.shape[0] == 0:
            raise ValueError(
                "Recording is too short to create a 4-second epoch."
            )

        if epochs.shape[1:] != (EXPECTED_CHANNELS, EXPECTED_SAMPLES):
            raise ValueError(
                f"Unexpected processed shape: {epochs.shape}"
            )

        # Flag epochs whose maximum channel peak-to-peak amplitude exceeds 200 uV.
        p2p = np.ptp(epochs, axis=2).max(axis=1)
        qc_flags = p2p > P2P_THRESHOLD_UV

        qc = {
            "original_sampling_rate_hz": original_sfreq,
            "processed_sampling_rate_hz": TARGET_SFREQ,
            "recording_duration_seconds": round(original_duration, 2),
            "channels_used": EXPECTED_EEG_CHANNELS,
            "epochs_created": int(len(epochs)),
            "qc_flagged_epochs": int(qc_flags.sum()),
            "qc_flagged_percentage": round(float(qc_flags.mean() * 100), 2),
            "qc_threshold_peak_to_peak_uv": P2P_THRESHOLD_UV,
            "qc_policy": (
                "Flag only; epochs are not automatically discarded, "
                "matching the original preprocessing."
            ),
        }

        return epochs, qc

    except HTTPException:
        raise

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"BDF preprocessing failed: {exc}",
        ) from exc

    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail="BDF preprocessing failed due to an unreadable or invalid EEG file.",
        ) from exc
