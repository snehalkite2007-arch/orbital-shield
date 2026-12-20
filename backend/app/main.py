from fastapi import FastAPI, Depends, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from .db import Base, engine
from .models import User
from .auth import (
    get_db,
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    decode_access_token,
)
from .celestrak import get_tle_group

Base.metadata.create_all(bind=engine)
app = FastAPI(title="OrbitalShield API")
optional_bearer = HTTPBearer(auto_error=False)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    callsign: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)

class LoginRequest(BaseModel):
    email: str
    password: str

@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email is already registered")
    user = User(
        email=email,
        callsign=req.callsign.strip(),
        role="OPERATOR",
        password_hash=hash_password(req.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "callsign": user.callsign, "role": user.role},
    }

@app.post("/api/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid operator credentials")
    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "callsign": user.callsign, "role": user.role},
    }

@app.get("/api/auth/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "email": user.email, "callsign": user.callsign, "role": user.role}

@app.get("/api/tle")
async def api_tle(
    group: str = Query("stations", min_length=1, max_length=40),
    force_refresh: bool = False,
    db: Session = Depends(get_db),
    creds: HTTPAuthorizationCredentials | None = Depends(optional_bearer),
):
    if force_refresh:
        if not creds:
            raise HTTPException(status_code=401, detail="Operator login required to force CelesTrak refresh")
        payload = decode_access_token(creds.credentials)
        if not db.query(User).filter(User.id == payload.get("sub")).first():
            raise HTTPException(status_code=401, detail="Operator account not found")
    return await get_tle_group(db, group=group, force_refresh=force_refresh)

@app.get("/health")
def health():
    return {"status": "ok"}
