"""Entry point FastAPI Backend LENTERA."""
from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .database import Base, engine
from .routers import audit, auth, complaints, dashboard, master

app = FastAPI(
    title="LENTERA Backend API",
    description="API Manajemen Aduan Pendidikan Dinas Pendidikan Kota Surabaya (FastAPI + MySQL + NLP/ML).",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Lentera-Role"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if request.url.path.startswith(("/api/v1/auth", "/api/v1/audit")):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"data": None, "meta": {}, "error": {"code": exc.status_code, "message": exc.detail}},
        headers=exc.headers,
    )


from sqlalchemy import inspect as sa_inspect, text as sa_text


def _ensure_evidence_columns():
    """Tambahkan kolom bukti_foto_url secara aman jika database lama belum memilikinya."""
    try:
        insp = sa_inspect(engine)
        for tbl in ("aduan", "tindak_lanjut"):
            if insp.has_table(tbl):
                cols = {c["name"] for c in insp.get_columns(tbl)}
                if "bukti_foto_url" not in cols:
                    with engine.begin() as conn:
                        conn.execute(sa_text(f"ALTER TABLE {tbl} ADD COLUMN bukti_foto_url VARCHAR(255) NULL"))
    except Exception:
        pass


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    _ensure_evidence_columns()


@app.get("/health")
def health():
    return {"status": "ok", "mlMode": settings.ML_MODE}


app.include_router(auth.router, prefix="/api/v1")
app.include_router(complaints.router, prefix="/api/v1")
app.include_router(master.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(audit.router, prefix="/api/v1")
