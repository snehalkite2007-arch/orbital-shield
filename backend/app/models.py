from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, DateTime
from .db import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(160), unique=True, index=True, nullable=False)
    callsign = Column(String(64), nullable=False)
    role = Column(String(32), nullable=False, default="OPERATOR")
    password_hash = Column(String(256), nullable=False)
    created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))

class TleCache(Base):
    __tablename__ = "tle_cache"

    id = Column(Integer, primary_key=True, index=True)
    group_name = Column(String(64), unique=True, index=True, nullable=False)
    payload_json = Column(Text, nullable=False)
    source = Column(String(32), nullable=False, default="LIVE")
    fetched_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
