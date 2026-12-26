"""Tests covering password hashing, JWT validation, refresh rotation, RBAC, and user management."""

from datetime import datetime, timedelta, timezone
import jwt

from app.core.security import (
    JWT_ALGORITHM,
    JWT_SECRET_KEY,
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.models import AuditLog, RefreshToken, User
from tests.conftest import auth_headers, create_seeded_user


def test_security_headers_present(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["x-frame-options"] == "DENY"
    assert resp.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert resp.headers["cache-control"] == "no-store"


def test_argon2_password_hashing():
    pw = "SuperStrong@Pass123"
    hashed = hash_password(pw)
    assert hashed != pw
    assert hashed.startswith("$argon2")
    assert verify_password(pw, hashed) is True
    assert verify_password("WrongPassword", hashed) is False
    assert verify_password(pw, "not-a-valid-hash") is False


def test_tokens_issued_within_same_second_are_unique():
    t1 = create_refresh_token(1)
    t2 = create_refresh_token(1)
    assert t1 != t2
    assert hash_refresh_token(t1) != hash_refresh_token(t2)

    a1 = create_access_token(1, "User")
    a2 = create_access_token(1, "User")
    assert a1 != a2


def test_register_login_and_duplicate_rejection(client, db_session):
    payload = {
        "name": "Alice Tester",
        "email": "alice@example.com",
        "password": "StrongPassword@123",
    }
    resp = client.post("/auth/register", json=payload)
    assert resp.status_code == 201
    user_data = resp.json()
    assert user_data["role_name"] == "User"
    assert "password_hash" not in user_data

    # Duplicate email rejected
    dup = client.post("/auth/register", json=payload)
    assert dup.status_code == 400

    # Wrong password rejected and logged
    bad_login = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Valid login returns JSON tokens and sets HttpOnly refresh cookie
    login = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "StrongPassword@123"},
    )
    assert login.status_code == 200
    assert "neuroclass_refresh" in login.cookies
    actions = {log.action for log in db_session.query(AuditLog).all()}
    assert {"REGISTER_USER", "LOGIN_FAILED", "LOGIN_SUCCESS"}.issubset(actions)


def test_jwt_validation_edge_cases(client, db_session):
    user = create_seeded_user(db_session, "jwt@example.com", "Pass@1234", "User")
    _, login_body = auth_headers(client, "jwt@example.com", "Pass@1234")

    # Missing token
    assert client.get("/auth/me").status_code in (401, 403)

    # Garbage token
    assert (
        client.get("/auth/me", headers={"Authorization": "Bearer fake.jwt.token"}).status_code
        == 401
    )

    # Refresh token rejected as access token
    assert (
        client.get(
            "/auth/me",
            headers={"Authorization": f"Bearer {login_body['refresh_token']}"},
        ).status_code
        == 401
    )

    # Expired access token rejected
    expired = jwt.encode(
        {
            "sub": str(user.id),
            "role": "User",
            "type": "access",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )
    assert (
        client.get("/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code
        == 401
    )


def test_refresh_token_rotation_and_logout(client, db_session):
    create_seeded_user(db_session, "rot@example.com", "Pass@1234", "User")
    _, tokens = auth_headers(client, "rot@example.com", "Pass@1234")
    old_refresh = tokens["refresh_token"]

    # Rotate using JSON body
    rotated = client.post("/auth/refresh", json={"refresh_token": old_refresh})
    assert rotated.status_code == 200
    new_refresh = rotated.json()["refresh_token"]
    assert new_refresh != old_refresh

    # Old refresh token can no longer be reused
    reuse = client.post("/auth/refresh", json={"refresh_token": old_refresh})
    assert reuse.status_code == 401

    # Cookie-based rotation (empty JSON body) also works
    cookie_rot = client.post("/auth/refresh", json={})
    assert cookie_rot.status_code == 200
    latest_refresh = cookie_rot.json()["refresh_token"]

    # Cross-origin cookie refresh rejected (CSRF protection)
    csrf_resp = client.post(
        "/auth/refresh",
        cookies={"neuroclass_refresh": latest_refresh},
        headers={"Origin": "https://evil.example.com"},
    )
    assert csrf_resp.status_code == 403

    # Logout revokes the token and subsequent refresh fails
    logout_resp = client.post("/auth/logout", json={"refresh_token": latest_refresh})
    assert logout_resp.status_code == 200
    assert (
        client.post("/auth/refresh", json={"refresh_token": latest_refresh}).status_code
        == 401
    )


def test_expired_db_refresh_token_rejected(client, db_session):
    user = create_seeded_user(db_session, "expdb@example.com", "Pass@1234", "User")
    tok = create_refresh_token(user.id)
    db_session.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(tok),
            expires_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1),
        )
    )
    db_session.commit()

    resp = client.post("/auth/refresh", json={"refresh_token": tok})
    assert resp.status_code == 401


def test_rbac_and_admin_user_management(client, db_session):
    admin = create_seeded_user(db_session, "admin@example.com", "Admin@1234", "Admin", "Admin User")
    researcher = create_seeded_user(db_session, "res@example.com", "Res@12345", "Researcher", "Res User")
    normal = create_seeded_user(db_session, "user@example.com", "User@1234", "User", "Normal User")

    admin_hdr, _ = auth_headers(client, admin.email, "Admin@1234")
    res_hdr, _ = auth_headers(client, researcher.email, "Res@12345")
    user_hdr, user_tokens = auth_headers(client, normal.email, "User@1234")

    # Standard User denied Researcher and Admin endpoints
    assert client.get("/auth/admin-only", headers=user_hdr).status_code == 403
    assert client.get("/auth/researcher-only", headers=user_hdr).status_code == 403
    assert client.get("/datasets/", headers=user_hdr).status_code == 403
    assert client.get("/users/", headers=user_hdr).status_code == 403
    assert client.get("/audit-logs/", headers=user_hdr).status_code == 403

    # Researcher allowed Researcher endpoints, denied Admin endpoints
    assert client.get("/auth/researcher-only", headers=res_hdr).status_code == 200
    assert client.get("/auth/admin-only", headers=res_hdr).status_code == 403
    assert client.get("/audit-logs/", headers=res_hdr).status_code == 403

    # Admin self-protection: cannot deactivate or demote own account
    assert (
        client.patch(
            f"/users/{admin.id}/status",
            json={"is_active": False},
            headers=admin_hdr,
        ).status_code
        == 400
    )
    assert (
        client.put(
            f"/admin/users/{admin.id}/role",
            json={"role_name": "User"},
            headers=admin_hdr,
        ).status_code
        == 400
    )

    # Admin updates user details, promotes role, and validates duplicate email 409
    assert (
        client.put(
            f"/users/{normal.id}",
            json={"name": "Normal Updated", "email": researcher.email},
            headers=admin_hdr,
        ).status_code
        == 409
    )
    upd = client.put(
        f"/users/{normal.id}",
        json={"name": "Normal Updated", "email": "normal.updated@example.com"},
        headers=admin_hdr,
    )
    assert upd.status_code == 200
    assert upd.json()["name"] == "Normal Updated"

    role_upd = client.put(
        f"/admin/users/{normal.id}/role",
        json={"role_name": "Researcher"},
        headers=admin_hdr,
    )
    assert role_upd.status_code == 200
    assert role_upd.json()["role_name"] == "Researcher"

    # Deactivating user immediately revokes their refresh token
    deact = client.patch(
        f"/users/{normal.id}/status",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert deact.status_code == 200
    assert (
        client.post(
            "/auth/refresh",
            json={"refresh_token": user_tokens["refresh_token"]},
        ).status_code
        == 401
    )

    # Invalid pagination rejected
    assert client.get("/users/?limit=500", headers=admin_hdr).status_code == 400

    # Admin can inspect and filter audit logs
    logs_resp = client.get("/audit-logs/?action=DEACTIVATE", headers=admin_hdr)
    assert logs_resp.status_code == 200
    assert any(entry["action"] == "DEACTIVATE_USER" for entry in logs_resp.json())

    # Verify DB user inactive state
    db_session.refresh(normal)
    assert db_session.query(User).filter(User.id == normal.id).first().is_active is False
