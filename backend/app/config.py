"""Konfigurasi lingkungan backend LENTERA (.env + default XAMPP MySQL)."""
from __future__ import annotations

import os
from pathlib import Path
from typing import List


BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
ML_ROOT = REPO_ROOT / "ml"


def _load_dotenv() -> None:
    env_path = BACKEND_ROOT / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


_load_dotenv()


class Settings:
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BACKEND_ROOT / 'lentera_local.db').as_posix()}",
    )
    ML_MODE: str = os.getenv("ML_MODE", "model").lower()
    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY", "lentera-dispendik-sby-dev-secret-change-in-prod"
    )
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))
    CORS_ORIGINS: List[str] = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if o.strip()
    ]
    MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "10"))
    MAX_IMPORT_ROWS: int = int(os.getenv("MAX_IMPORT_ROWS", "2000"))
    # Default FALSE di produksi; hanya TRUE di mode demo lokal agar header X-Lentera-Role tidak bisa di-spoof
    ALLOW_DEMO_ROLE_HEADER: bool = os.getenv("ALLOW_DEMO_ROLE_HEADER", "false").lower() == "true"
    RATE_LIMIT_ENABLED: bool = os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"


settings = Settings()
