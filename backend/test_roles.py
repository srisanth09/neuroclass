from app.core.database import SessionLocal
from app.models import Role

db = SessionLocal()

try:
    roles = db.query(Role).all()

    for role in roles:
        print(f"ID: {role.id}, Role: {role.role_name}")

finally:
    db.close()