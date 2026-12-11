"""Keamanan Autentikasi (PBKDF2-SHA256 + HS256 JWT) & RBAC (Operator / Pimpinan)."""
from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
from typing import Any, Dict, Optional

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import Pengguna

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", plain.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256$120000${salt}${dk.hex()}"


def verify_password(plain: str, stored: str) -> bool:
    try:
        algo, iters_s, salt, digest_hex = stored.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", plain.encode("utf-8"), salt.encode("utf-8"), int(iters_s)
        )
        return hmac.compare_digest(dk.hex(), digest_hex)
    except Exception:
        return False


def _b64u_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64u_decode(seg: str) -> bytes:
    pad = "=" * ((4 - len(seg) % 4) % 4)
    return base64.urlsafe_b64decode(seg + pad)


def create_access_token(payload: Dict[str, Any]) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    exp = int(
        (datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)).timestamp()
    )
    body = {**payload, "exp": exp}
    h_seg = _b64u_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_seg = _b64u_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_seg}.{b_seg}".encode("ascii")
    sig = hmac.new(settings.JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_seg}.{b_seg}.{_b64u_encode(sig)}"


def decode_access_token(token: str) -> Dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token tidak valid.")
    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    expected = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    if not hmac.compare_digest(_b64u_encode(expected), parts[2]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tanda tangan token tidak valid.")
    try:
        header = json.loads(_b64u_decode(parts[0]).decode("utf-8"))
        if header.get("alg") != "HS256":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Algoritma token tidak didukung.")
        data = json.loads(_b64u_decode(parts[1]).decode("utf-8"))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Payload token rusak atau tidak valid.")
    if int(data.get("exp", 0)) < int(datetime.now(timezone.utc).timestamp()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi login telah kedaluwarsa.")
    return data


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Pengguna:
    if creds is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan. Silakan login terlebih dahulu.",
        )
    payload = decode_access_token(creds.credentials)
    user = db.query(Pengguna).filter(Pengguna.nama_pengguna == payload.get("sub")).first()
    if not user or not user.aktif:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Akun pengguna tidak ditemukan atau nonaktif.",
        )
    return user


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    x_lentera_role: Optional[str] = Header(default=None, alias="X-Lentera-Role"),
    db: Session = Depends(get_db),
) -> Optional[Pengguna]:
    if creds is not None:
        return get_current_user(creds, db)
    if settings.ALLOW_DEMO_ROLE_HEADER and x_lentera_role:
        uname = "pimpinan" if x_lentera_role.strip().lower() == "pimpinan" else "operator"
        return db.query(Pengguna).filter(Pengguna.nama_pengguna == uname, Pengguna.aktif.is_(True)).first()
    return None


def require_pimpinan(user: Pengguna = Depends(get_current_user)) -> Pengguna:
    if user.peran != "Pimpinan":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: fitur ini hanya tersedia untuk peran Pimpinan.",
        )
    return user


def require_pimpinan_action(
    user: Optional[Pengguna] = Depends(get_optional_user),
) -> Pengguna:
    """Wajib Pimpinan via JWT; pada mode demo lokal (ALLOW_DEMO_ROLE_HEADER=true) menerima header Pimpinan."""
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi Pimpinan diperlukan.",
        )
    if user.peran != "Pimpinan":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: tindakan ini hanya diizinkan untuk peran Pimpinan.",
        )
    return user
