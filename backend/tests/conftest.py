"""Pytest fixtures providing an isolated SQLite database, test client, and synthetic EEG data.

No test in this suite touches the live MySQL database or real participant recordings.
"""

import io
import sys
from pathlib import Path

import mne
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Ensure repository root and backend/ are importable regardless of pytest cwd.
REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
for path in (str(REPO_ROOT), str(BACKEND_DIR)):
    if path not in sys.path:
        sys.path.insert(0, path)

from app.api import datasets as datasets_api
from app.api import predictions as predictions_api
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Role, User
from ml_model.preprocessing import EXPECTED_EEG_CHANNELS


@pytest.fixture()
def db_session():
    """Create a fresh in-memory SQLite database seeded with the three RBAC roles."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fks(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    session = TestingSessionLocal()
    for role_name in ("Admin", "Researcher", "User"):
        session.add(Role(role_name=role_name))
    session.commit()

    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def temp_storage(tmp_path, monkeypatch):
    """Redirect dataset storage to an isolated pytest temporary directory."""
    storage_dir = tmp_path / "datasets"
    storage_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(datasets_api, "STORAGE_DIR", storage_dir)
    monkeypatch.setattr(predictions_api, "STORAGE_DIR", storage_dir.resolve())
    return storage_dir


@pytest.fixture()
def client(db_session, temp_storage):
    """Return a FastAPI TestClient wired to the isolated test database."""

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def create_seeded_user(db_session, email: str, password: str, role_name: str, name: str = "Test User") -> User:
    """Insert a user with the specified role directly into the test database."""
    role = db_session.query(Role).filter(Role.role_name == role_name).first()
    user = User(
        name=name,
        email=email,
        password_hash=hash_password(password),
        role_id=role.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def auth_headers(client: TestClient, email: str, password: str) -> tuple[dict[str, str], dict]:
    """Authenticate a seeded user and return ``(Authorization header dict, login JSON)``."""
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body


def generate_synthetic_bdf_and_tsv(
    tmp_path: Path,
    channel_names: list[str] | None = None,
    duration_seconds: int = 8,
    sfreq: int = 250,
    seed: int = 42,
) -> tuple[bytes, bytes]:
    """Generate deterministic synthetic EEG BDF and matching channels.tsv bytes."""
    names = channel_names if channel_names is not None else list(EXPECTED_EEG_CHANNELS)
    n_samples = sfreq * duration_seconds
    rng = np.random.default_rng(seed)
    times = np.arange(n_samples) / sfreq

    signals = np.asarray(
        [
            20e-6 * np.sin(2 * np.pi * 10 * times)
            + 8e-6 * np.sin(2 * np.pi * 6 * times)
            + rng.normal(0, 2e-6, n_samples)
            for _ in names
        ],
        dtype=np.float64,
    )

    info = mne.create_info(ch_names=names, sfreq=sfreq, ch_types=["eeg"] * len(names))
    raw = mne.io.RawArray(signals, info, verbose="ERROR")

    bdf_path = tmp_path / f"synth_{seed}_{len(names)}.bdf"
    mne.export.export_raw(
        str(bdf_path),
        raw,
        fmt="bdf",
        physical_range=(-500e-6, 500e-6),
        overwrite=True,
        verbose="ERROR",
    )

    df = pd.DataFrame(
        {"name": names, "type": ["EEG"] * len(names), "units": ["microV"] * len(names)}
    )
    tsv_buffer = io.StringIO()
    df.to_csv(tsv_buffer, sep="\t", index=False)

    return bdf_path.read_bytes(), tsv_buffer.getvalue().encode("utf-8")


def generate_synthetic_edf(tmp_path: Path, seed: int = 7) -> bytes:
    """Generate minimal synthetic EDF bytes for upload format validation tests."""
    sfreq = 128
    times = np.arange(sfreq * 2) / sfreq
    data = np.asarray([10e-6 * np.sin(2 * np.pi * 10 * times)], dtype=np.float64)
    info = mne.create_info(ch_names=["Fp1"], sfreq=sfreq, ch_types=["eeg"])
    raw = mne.io.RawArray(data, info, verbose="ERROR")
    edf_path = tmp_path / f"synth_{seed}.edf"
    mne.export.export_raw(str(edf_path), raw, fmt="edf", overwrite=True, verbose="ERROR")
    return edf_path.read_bytes()
