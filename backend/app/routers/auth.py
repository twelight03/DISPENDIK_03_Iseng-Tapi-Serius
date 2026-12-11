"""Router Autentikasi JWT (Operator & Pimpinan)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Pengguna
from ..rate_limit import rate_limit_login
from ..schemas import LoginRequest, envelope
from ..security import create_access_token, get_current_user, verify_password
from ..services.audit_service import record_activity

router = APIRouter(prefix="/auth", tags=["Autentikasi"])


@router.post("/login", dependencies=[Depends(rate_limit_login)])
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(Pengguna).filter(Pengguna.nama_pengguna == req.username).first()
    if not user or not user.aktif or not verify_password(req.password, user.kata_sandi_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nama pengguna atau kata sandi salah.",
        )
    token = create_access_token({"sub": user.nama_pengguna, "role": user.peran, "uid": user.id})
    record_activity(
        db,
        jenis_aktivitas="LOGIN",
        entitas_target="pengguna",
        id_target=str(user.id),
        ringkasan=f"{user.nama_lengkap} ({user.peran}) berhasil masuk ke sistem LENTERA.",
        actor=user,
        alamat_ip=request.client.host if request.client else None,
        commit=True,
    )
    return envelope(
        {
            "accessToken": token,
            "tokenType": "bearer",
            "user": {
                "id": user.id,
                "username": user.nama_pengguna,
                "fullName": user.nama_lengkap,
                "role": user.peran,
                "unitId": user.id_unit,
            },
        }
    )


@router.get("/me")
def me(user: Pengguna = Depends(get_current_user)):
    return envelope(
        {
            "id": user.id,
            "username": user.nama_pengguna,
            "fullName": user.nama_lengkap,
            "role": user.peran,
            "unitId": user.id_unit,
        }
    )
