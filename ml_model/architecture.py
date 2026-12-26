"""CNN-Transformer neural network architecture for 26-channel EEG classification."""

import numpy as np
import torch
import torch.nn as nn


class PositionalEncoding(nn.Module):
    """Standard sinusoidal positional encoding injected before Transformer layers.

    Because self-attention is permutation-invariant, positional encoding lets the
    Transformer encoder distinguish the temporal order of CNN feature tokens.
    """

    def __init__(self, d_model: int, max_len: int = 1000):
        super().__init__()

        position = torch.arange(max_len).unsqueeze(1)
        div_term = torch.exp(
            torch.arange(0, d_model, 2) * (-np.log(10000.0) / d_model)
        )

        pe = torch.zeros(1, max_len, d_model)
        pe[0, :, 0::2] = torch.sin(position * div_term)
        pe[0, :, 1::2] = torch.cos(position * div_term)

        # Registered as a non-trainable buffer so it moves with the model across devices.
        self.register_buffer("pe", pe)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Add positional encodings matching the input sequence length."""
        return x + self.pe[:, : x.size(1), :]


class CNNTransformer(nn.Module):
    """Hybrid 1D-CNN + Transformer binary classifier for 4-second EEG epochs.

    Input shape:
        ``(batch_size, 26_channels, 1000_samples)`` at 250 Hz.
    Output shape:
        ``(batch_size, 2)`` unnormalized class logits (softmax applied at inference).
    """

    def __init__(self):
        super().__init__()

        # Local temporal feature extractor: reduces 1000 samples via stride-2 conv blocks.
        self.cnn = nn.Sequential(
            nn.Conv1d(26, 64, kernel_size=7, stride=2, padding=3),
            nn.BatchNorm1d(64),
            nn.GELU(),
            nn.Conv1d(64, 64, kernel_size=5, stride=2, padding=2),
            nn.BatchNorm1d(64),
            nn.GELU(),
            nn.Conv1d(64, 64, kernel_size=3, stride=2, padding=1),
            nn.BatchNorm1d(64),
            nn.GELU(),
        )

        self.positional_encoding = PositionalEncoding(64)

        # Global temporal context modeling across CNN-extracted tokens.
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=64,
            nhead=4,
            dim_feedforward=128,
            dropout=0.2,
            batch_first=True,
            activation="gelu",
        )

        self.transformer = nn.TransformerEncoder(
            encoder_layer,
            num_layers=2,
        )

        # Mean-pooled representation mapped to 2 binary output logits.
        self.classifier = nn.Sequential(
            nn.Linear(64, 32),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(32, 2),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Run forward pass: CNN -> transpose -> PosEnc -> Transformer -> mean pool -> MLP."""
        x = self.cnn(x)
        x = x.transpose(1, 2)  # (B, C, T) -> (B, T, C) for batch_first Transformer
        x = self.positional_encoding(x)
        x = self.transformer(x)
        x = x.mean(dim=1)
        return self.classifier(x)
