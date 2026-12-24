import os
from dotenv import load_dotenv #loads db url
from sqlalchemy import create_engine#creates sqlalchemy engine
from sqlalchemy.orm import declarative_base, sessionmaker#creates sessions between db and fastapi

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()