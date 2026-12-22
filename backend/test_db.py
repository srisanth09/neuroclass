from app.core.database import engine
from sqlalchemy import text

try:
    with engine.connect() as connection:
        result = connection.execute(text("SELECT 1"))
        print("MySQL connection successful!")
        print("Test result:", result.scalar())

except Exception as e:
    print("MySQL connection failed!")
    print(e)