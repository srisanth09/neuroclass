
import os
import uuid
import getpass
from datetime import datetime, timedelta, timezone

import jwt
import requests
from dotenv import load_dotenv

from app.core.database import SessionLocal
from app.core.security import (
    hash_refresh_token,
    JWT_SECRET_KEY,
    JWT_ALGORITHM,
)
from app.models import User, Role, RefreshToken


# --------------------------------------------------
# Configuration
# --------------------------------------------------

load_dotenv()

BASE_URL = "http://127.0.0.1:8000"

test_email = f"phase3_test_{uuid.uuid4().hex[:8]}@example.com"
test_password = "TestPassword@123"

test_user_id = None
db = SessionLocal()

passed = 0
failed = 0


# --------------------------------------------------
# Test helper
# --------------------------------------------------

def check(test_name, condition):
    global passed, failed

    if condition:
        print(f"[PASS] {test_name}")
        passed += 1
    else:
        print(f"[FAIL] {test_name}")
        failed += 1


def create_unique_jwt(user_id, token_type, expires_at):
    """Create a JWT with a unique ID so its hash cannot collide."""

    payload = {
        "sub": str(user_id),
        "type": token_type,
        "exp": expires_at,
        "jti": uuid.uuid4().hex,
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )


def login(email, password):
    return requests.post(
        f"{BASE_URL}/auth/login",
        json={
            "email": email,
            "password": password
        }
    )


# --------------------------------------------------
# Main test execution
# --------------------------------------------------

try:

    print("\n========== PHASE 3 AUTHENTICATION TESTS ==========\n")

    # Check backend availability
    requests.get(f"{BASE_URL}/docs", timeout=5)

    admin_email = input("Admin email: ")
    admin_password = getpass.getpass("Admin password: ")

    # --------------------------------------------------
    # 1. User registration
    # --------------------------------------------------

    registration_data = {
        "name": "Phase 3 Test User",
        "email": test_email,
        "password": test_password
    }

    response = requests.post(
        f"{BASE_URL}/auth/register",
        json=registration_data
    )

    check("User registration", response.status_code == 201 or response.status_code == 200)

    if response.status_code not in (200, 201):
        raise RuntimeError(
            f"Test user registration failed: {response.status_code} {response.text}"
        )

    test_user_id = response.json()["id"]

    # --------------------------------------------------
    # 2. Duplicate registration
    # --------------------------------------------------

    response = requests.post(
        f"{BASE_URL}/auth/register",
        json=registration_data
    )

    check("Duplicate registration rejection", response.status_code == 400)

    # --------------------------------------------------
    # 3. Invalid password
    # --------------------------------------------------

    response = login(test_email, "WrongPassword@123")

    check("Invalid password rejection", response.status_code == 401)

    # --------------------------------------------------
    # 4. Valid login
    # --------------------------------------------------

    response = login(test_email, test_password)

    check("Valid login", response.status_code == 200)

    if response.status_code != 200:
        raise RuntimeError(f"Test user login failed: {response.text}")

    tokens = response.json()

    access_token = tokens["access_token"]
    refresh_token = tokens["refresh_token"]

    # --------------------------------------------------
    # 5. Missing access token
    # --------------------------------------------------

    response = requests.get(f"{BASE_URL}/auth/me")

    check(
        "Missing access token",
        response.status_code in (401, 403)
    )

    # --------------------------------------------------
    # 6. Invalid JWT
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/me",
        headers={"Authorization": "Bearer invalid.fake.token"}
    )

    check("Invalid JWT rejection", response.status_code == 401)

    # --------------------------------------------------
    # 7. Valid access token
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/me",
        headers={"Authorization": f"Bearer {access_token}"}
    )

    check("Valid access token", response.status_code == 200)

    # --------------------------------------------------
    # 8. Expired access token
    # --------------------------------------------------

    expired_access_token = create_unique_jwt(
        test_user_id,
        "access",
        datetime.now(timezone.utc) - timedelta(minutes=5)
    )

    response = requests.get(
        f"{BASE_URL}/auth/me",
        headers={"Authorization": f"Bearer {expired_access_token}"}
    )

    check("Expired access token rejection", response.status_code == 401)

    # --------------------------------------------------
    # 9. Inactive account
    # --------------------------------------------------

    test_user = db.query(User).filter(
        User.id == test_user_id
    ).first()

    test_user.is_active = False
    db.commit()

    response = login(test_email, test_password)

    check("Inactive account login rejection", response.status_code == 403)

    test_user.is_active = True
    db.commit()

    # --------------------------------------------------
    # 10. Expired refresh JWT
    # --------------------------------------------------

    expired_refresh_jwt = create_unique_jwt(
        test_user_id,
        "refresh",
        datetime.now(timezone.utc) - timedelta(minutes=5)
    )

    response = requests.post(
        f"{BASE_URL}/auth/refresh",
        json={"refresh_token": expired_refresh_jwt}
    )

    check("Expired refresh JWT rejection", response.status_code == 401)

    # --------------------------------------------------
    # 11. Expired refresh token in database
    # --------------------------------------------------

    expired_db_token = create_unique_jwt(
        test_user_id,
        "refresh",
        datetime.now(timezone.utc) + timedelta(days=1)
    )

    expired_refresh_record = RefreshToken(
        user_id=test_user_id,
        token_hash=hash_refresh_token(expired_db_token),
        expires_at=datetime.now(timezone.utc) - timedelta(days=1)
    )

    db.add(expired_refresh_record)
    db.commit()

    response = requests.post(
        f"{BASE_URL}/auth/refresh",
        json={"refresh_token": expired_db_token}
    )

    check(
        "Expired database refresh token rejection",
        response.status_code == 401
    )

    # --------------------------------------------------
    # 12. Refresh token rotation
    # --------------------------------------------------

    response = requests.post(
        f"{BASE_URL}/auth/refresh",
        json={"refresh_token": refresh_token}
    )

    check("Refresh token rotation", response.status_code == 200)

    if response.status_code != 200:
        raise RuntimeError(f"Refresh rotation failed: {response.text}")

    rotated_tokens = response.json()

    new_access_token = rotated_tokens["access_token"]
    new_refresh_token = rotated_tokens["refresh_token"]

    # --------------------------------------------------
    # 13. Reuse old refresh token
    # --------------------------------------------------

    response = requests.post(
        f"{BASE_URL}/auth/refresh",
        json={"refresh_token": refresh_token}
    )

    check("Old refresh token reuse rejection", response.status_code == 401)

    # --------------------------------------------------
    # 14. Logout
    # --------------------------------------------------

    response = requests.post(
        f"{BASE_URL}/auth/logout",
        json={"refresh_token": new_refresh_token}
    )

    check("Logout", response.status_code == 200)

    # --------------------------------------------------
    # 15. Refresh after logout
    # --------------------------------------------------

    response = requests.post(
        f"{BASE_URL}/auth/refresh",
        json={"refresh_token": new_refresh_token}
    )

    check("Refresh after logout rejection", response.status_code == 401)

    # --------------------------------------------------
    # 16. Admin login
    # --------------------------------------------------

    response = login(admin_email, admin_password)

    check("Admin login", response.status_code == 200)

    if response.status_code != 200:
        raise RuntimeError(f"Admin login failed: {response.text}")

    admin_access_token = response.json()["access_token"]

    admin_headers = {
        "Authorization": f"Bearer {admin_access_token}"
    }

    # --------------------------------------------------
    # 17. Admin-only endpoint
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/admin-only",
        headers=admin_headers
    )

    check("Admin access to admin-only endpoint", response.status_code == 200)

    # --------------------------------------------------
    # 18. Admin access to researcher endpoint
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/researcher-only",
        headers=admin_headers
    )

    check("Admin access to researcher endpoint", response.status_code == 200)

    # --------------------------------------------------
    # 19. Normal user denied admin access
    # --------------------------------------------------

    user_headers = {
        "Authorization": f"Bearer {new_access_token}"
    }

    response = requests.get(
        f"{BASE_URL}/auth/admin-only",
        headers=user_headers
    )

    check("Normal user denied admin access", response.status_code == 403)

    # --------------------------------------------------
    # 20. Normal user denied researcher access
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/researcher-only",
        headers=user_headers
    )

    check("Normal user denied researcher access", response.status_code == 403)

    # --------------------------------------------------
    # 21. Admin promotes user to Researcher
    # --------------------------------------------------

    response = requests.put(
        f"{BASE_URL}/admin/users/{test_user_id}/role",
        headers=admin_headers,
        json={"role_name": "Researcher"}
    )

    check("Admin promotes user to Researcher", response.status_code == 200)

    # --------------------------------------------------
    # 22. Promoted user gets researcher access
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/researcher-only",
        headers=user_headers
    )

    check("Researcher access after role promotion", response.status_code == 200)

    # --------------------------------------------------
    # 23. Promoted user still denied admin access
    # --------------------------------------------------

    response = requests.get(
        f"{BASE_URL}/auth/admin-only",
        headers=user_headers
    )

    check("Researcher denied admin access", response.status_code == 403)

    # --------------------------------------------------
    # 24. Restore test user role
    # --------------------------------------------------

    response = requests.put(
        f"{BASE_URL}/admin/users/{test_user_id}/role",
        headers=admin_headers,
        json={"role_name": "User"}
    )

    check("Restore test user role", response.status_code == 200)


except requests.exceptions.RequestException as error:

    print("\n[ERROR] Could not communicate with the backend.")
    print("Make sure Uvicorn is running on http://127.0.0.1:8000")
    print(error)

except Exception as error:

    db.rollback()
    print(f"\n[ERROR] {type(error).__name__}: {error}")


finally:

    # --------------------------------------------------
    # Cleanup temporary test data
    # --------------------------------------------------

    try:
        if test_user_id is not None:

            db.rollback()

            db.query(RefreshToken).filter(
                RefreshToken.user_id == test_user_id
            ).delete(synchronize_session=False)

            db.query(User).filter(
                User.id == test_user_id
            ).delete(synchronize_session=False)

            db.commit()

            print("\n[INFO] Temporary test user and refresh tokens cleaned up.")

    except Exception as cleanup_error:

        db.rollback()
        print(f"[WARNING] Cleanup failed: {cleanup_error}")

    finally:
        db.close()

    # --------------------------------------------------
    # Test summary
    # --------------------------------------------------

    print("\n========== TEST SUMMARY ==========")
    print(f"Passed: {passed}")
    print(f"Failed: {failed}")
    print(f"Total:  {passed + failed}")
    print("=================================\n")

