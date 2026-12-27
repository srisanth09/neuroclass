"""Tests for dataset uploads, ownership/IDOR, ML model registry, predictions, and error cases."""

from pathlib import Path

from app.models import AuditLog, Dataset
from tests.conftest import (
    auth_headers,
    create_seeded_user,
    generate_synthetic_bdf_and_tsv,
    generate_synthetic_edf,
)


def test_dataset_upload_validation_and_duplicate_check(client, db_session, tmp_path):
    create_seeded_user(db_session, "ds@example.com", "Pass@1234", "Researcher")
    hdr, _ = auth_headers(client, "ds@example.com", "Pass@1234")

    # Unsupported extension
    bad_ext = client.post(
        "/datasets/upload",
        headers=hdr,
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # Empty EDF file
    empty_resp = client.post(
        "/datasets/upload",
        headers=hdr,
        files={"file": ("empty.edf", b"", "application/octet-stream")},
    )
    assert empty_resp.status_code == 400

    # BDF missing channels.tsv
    bdf_bytes, tsv_bytes = generate_synthetic_bdf_and_tsv(tmp_path)
    missing_tsv = client.post(
        "/datasets/upload",
        headers=hdr,
        files={"file": ("sample.bdf", bdf_bytes, "application/octet-stream")},
    )
    assert missing_tsv.status_code == 400

    # Non-BDF with channels.tsv rejected
    edf_bytes = generate_synthetic_edf(tmp_path)
    edf_with_tsv = client.post(
        "/datasets/upload",
        headers=hdr,
        files={
            "file": ("sample.edf", edf_bytes, "application/octet-stream"),
            "channels_file": ("channels.tsv", tsv_bytes, "text/tab-separated-values"),
        },
    )
    assert edf_with_tsv.status_code == 400

    # Valid BDF + TSV upload (tests path traversal filename sanitization too)
    ok_resp = client.post(
        "/datasets/upload",
        headers=hdr,
        files={
            "file": ("../../evil/synthetic_eeg.bdf", bdf_bytes, "application/octet-stream"),
            "channels_file": ("../channels.tsv", tsv_bytes, "text/tab-separated-values"),
        },
    )
    assert ok_resp.status_code == 200
    created = ok_resp.json()
    assert created["filename"] == "synthetic_eeg.bdf"
    assert created["file_format"] == "bdf"
    assert "storage_path" not in created  # internal path never leaked

    # Duplicate upload rejected with 409
    dup_resp = client.post(
        "/datasets/upload",
        headers=hdr,
        files={
            "file": ("copy.bdf", bdf_bytes, "application/octet-stream"),
            "channels_file": ("channels.tsv", tsv_bytes, "text/tab-separated-values"),
        },
    )
    assert dup_resp.status_code == 409


def test_dataset_ownership_and_deletion(client, db_session, tmp_path):
    create_seeded_user(db_session, "owner@example.com", "Pass@1234", "Researcher")
    create_seeded_user(db_session, "other@example.com", "Pass@1234", "Researcher")
    owner_hdr, _ = auth_headers(client, "owner@example.com", "Pass@1234")
    other_hdr, _ = auth_headers(client, "other@example.com", "Pass@1234")

    edf_bytes = generate_synthetic_edf(tmp_path)
    upload = client.post(
        "/datasets/upload",
        headers=owner_hdr,
        files={"file": ("owner.edf", edf_bytes, "application/octet-stream")},
    )
    assert upload.status_code == 200
    ds_id = upload.json()["id"]

    # IDOR checks: other researcher cannot list, fetch, or delete owner's dataset
    assert client.get("/datasets/", headers=other_hdr).json() == []
    assert client.get(f"/datasets/{ds_id}", headers=other_hdr).status_code == 404
    assert client.delete(f"/datasets/{ds_id}", headers=other_hdr).status_code == 404

    # Owner deletes dataset -> files removed from disk and audit log recorded
    ds_row = db_session.query(Dataset).filter(Dataset.id == ds_id).first()
    stored_path = Path(ds_row.storage_path)
    assert stored_path.exists()

    delete_resp = client.delete(f"/datasets/{ds_id}", headers=owner_hdr)
    assert delete_resp.status_code == 200
    assert not stored_path.exists()
    assert (
        db_session.query(AuditLog)
        .filter(AuditLog.action == "DELETE_DATASET", AuditLog.resource == f"dataset:{ds_id}")
        .first()
        is not None
    )


def test_ml_model_registry_governance(client, db_session):
    create_seeded_user(db_session, "madmin@example.com", "Pass@1234", "Admin")
    create_seeded_user(db_session, "mres@example.com", "Pass@1234", "Researcher")
    admin_hdr, _ = auth_headers(client, "madmin@example.com", "Pass@1234")
    res_hdr, _ = auth_headers(client, "mres@example.com", "Pass@1234")

    # Path traversal rejected
    bad_path = client.post(
        "/models/",
        headers=admin_hdr,
        json={"model_name": "BadModel", "version": "1.0", "model_path": "../../etc/passwd"},
    )
    assert bad_path.status_code == 422

    # Researcher cannot register models
    assert (
        client.post(
            "/models/",
            headers=res_hdr,
            json={"model_name": "Denied", "version": "1.0", "model_path": "ml_model/a.pth"},
        ).status_code
        == 403
    )

    # Admin creates and activates a model
    m1 = client.post(
        "/models/",
        headers=admin_hdr,
        json={
            "model_name": "CNN-Transformer",
            "version": "1.0",
            "model_path": "ml_model/artifacts/cnn_transformer_bag_best.pth",
        },
    )
    assert m1.status_code == 201
    m1_id = m1.json()["id"]
    assert "model_path" not in m1.json()
    assert m1.json()["is_active"] is False

    assert client.patch(f"/models/{m1_id}/activate", headers=admin_hdr).status_code == 200
    # Active model cannot be deleted
    assert client.delete(f"/models/{m1_id}", headers=admin_hdr).status_code == 400

    # Register & activate second model, then delete first inactive model
    m2 = client.post(
        "/models/",
        headers=admin_hdr,
        json={
            "model_name": "CNN-Transformer",
            "version": "2.0",
            "model_path": "ml_model/artifacts/cnn_transformer_bag_best.pth",
        },
    )
    m2_id = m2.json()["id"]
    assert client.patch(f"/models/{m2_id}/activate", headers=admin_hdr).status_code == 200
    assert client.delete(f"/models/{m1_id}", headers=admin_hdr).status_code == 200


def test_end_to_end_prediction_and_error_cases(client, db_session, tmp_path):
    create_seeded_user(db_session, "padmin@example.com", "Pass@1234", "Admin")
    create_seeded_user(db_session, "pres@example.com", "Pass@1234", "Researcher")
    create_seeded_user(db_session, "pother@example.com", "Pass@1234", "Researcher")

    admin_hdr, _ = auth_headers(client, "padmin@example.com", "Pass@1234")
    res_hdr, _ = auth_headers(client, "pres@example.com", "Pass@1234")
    other_hdr, _ = auth_headers(client, "pother@example.com", "Pass@1234")

    # Upload valid synthetic BDF + TSV
    bdf_bytes, tsv_bytes = generate_synthetic_bdf_and_tsv(tmp_path, duration_seconds=8, seed=101)
    upload = client.post(
        "/datasets/upload",
        headers=res_hdr,
        files={
            "file": ("synthetic_ok.bdf", bdf_bytes, "application/octet-stream"),
            "channels_file": ("channels.tsv", tsv_bytes, "text/tab-separated-values"),
        },
    )
    assert upload.status_code == 200
    ds_id = upload.json()["id"]

    # Missing active model -> 409
    no_model = client.post("/predictions/", headers=res_hdr, json={"dataset_id": ds_id})
    assert no_model.status_code == 409

    # Register & activate real CNN-Transformer model entry
    model_resp = client.post(
        "/models/",
        headers=admin_hdr,
        json={
            "model_name": "CNN-Transformer",
            "version": "1.0",
            "model_path": "ml_model/artifacts/cnn_transformer_bag_best.pth",
        },
    )
    model_id = model_resp.json()["id"]
    client.patch(f"/models/{model_id}/activate", headers=admin_hdr)

    # Non-BDF dataset cannot be predicted -> 422
    edf_bytes = generate_synthetic_edf(tmp_path, seed=9)
    edf_upload = client.post(
        "/datasets/upload",
        headers=res_hdr,
        files={"file": ("only.edf", edf_bytes, "application/octet-stream")},
    )
    assert (
        client.post(
            "/predictions/",
            headers=res_hdr,
            json={"dataset_id": edf_upload.json()["id"]},
        ).status_code
        == 422
    )

    # Invalid EEG channel names -> 422
    bad_bdf, bad_tsv = generate_synthetic_bdf_and_tsv(
        tmp_path, channel_names=["CH1", "CH2", "CH3"], duration_seconds=8, seed=202
    )
    bad_upload = client.post(
        "/datasets/upload",
        headers=res_hdr,
        files={
            "file": ("bad_channels.bdf", bad_bdf, "application/octet-stream"),
            "channels_file": ("channels.tsv", bad_tsv, "text/tab-separated-values"),
        },
    )
    assert (
        client.post(
            "/predictions/",
            headers=res_hdr,
            json={"dataset_id": bad_upload.json()["id"]},
        ).status_code
        == 422
    )

    # Successful real preprocessing + CNN-Transformer inference
    pred_resp = client.post("/predictions/", headers=res_hdr, json={"dataset_id": ds_id})
    assert pred_resp.status_code == 201, pred_resp.text
    pred = pred_resp.json()
    assert pred["predicted_class"] in ("Healthy", "ADHD")
    assert set(pred["input_metadata"]["participant_probabilities"].keys()) == {
        "Healthy",
        "ADHD",
    }
    assert 0.0 <= pred["probability"] <= 1.0
    assert pred["input_metadata"]["epochs_processed"] == 2
    assert pred["input_metadata"]["dataset_id"] == ds_id
    assert "qc" in pred["input_metadata"]

    # Audit log created for prediction
    assert (
        db_session.query(AuditLog)
        .filter(
            AuditLog.action == "CREATE_PREDICTION",
            AuditLog.resource == f"prediction:{pred['id']}",
        )
        .first()
        is not None
    )

    # Prediction history ownership (IDOR protection)
    assert len(client.get("/predictions/", headers=res_hdr).json()) == 1
    assert client.get("/predictions/", headers=other_hdr).json() == []
    assert client.get(f"/predictions/{pred['id']}", headers=other_hdr).status_code == 404

    # Referenced model cannot be deleted even after deactivation (409)
    m2 = client.post(
        "/models/",
        headers=admin_hdr,
        json={
            "model_name": "CNN-Transformer",
            "version": "1.1",
            "model_path": "ml_model/artifacts/cnn_transformer_bag_best.pth",
        },
    )
    client.patch(f"/models/{m2.json()['id']}/activate", headers=admin_hdr)
    assert client.delete(f"/models/{model_id}", headers=admin_hdr).status_code == 409

    # Missing file on disk -> 404
    ds_row = db_session.query(Dataset).filter(Dataset.id == ds_id).first()
    Path(ds_row.storage_path).unlink()
    missing_file = client.post("/predictions/", headers=res_hdr, json={"dataset_id": ds_id})
    assert missing_file.status_code == 404
