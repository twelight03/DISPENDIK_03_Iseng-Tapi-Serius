"""Router Aduan: CRUD, Filter, Paginasi, Impor CSV/XLSX, Ekspor CSV, Override & State Machine."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
import re
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse, Response
from pydantic import BaseModel
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Aduan, Pengguna
from ..rate_limit import rate_limit_ingest
from ..schemas import (
    ComplaintCreateRequest,
    ComplaintPriorityUpdateRequest,
    ComplaintStatusUpdateRequest,
    ComplaintVerifyOverrideRequest,
    envelope,
    serialize_complaint,
)
from ..security import get_current_user, get_optional_user, require_pimpinan_action
from ..services.audit_service import record_activity
from ..services.complaint_service import (
    create_complaint,
    update_complaint_priority,
    update_complaint_status,
    verify_or_override_complaint,
)
from ..services.import_export_service import (
    export_complaints_csv,
    export_complaints_xlsx,
    import_complaints_batch,
)


class PurgeComplaintsRequest(BaseModel):
    dateFrom: Optional[str] = None
    dateTo: Optional[str] = None
    category: Optional[str] = None


EVIDENCE_UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "bukti_penyelesaian"
EVIDENCE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_EVIDENCE_BYTES = 5 * 1024 * 1024  # 5 MB
_SAFE_EVIDENCE_NAME_RE = re.compile(r"^bukti_[A-Za-z0-9_-]+\.(jpg|png|webp)$")


def _detect_image_type(raw: bytes) -> tuple[str, str] | None:
    """Validasi magic bytes gambar asli (JPEG, PNG, WEBP) — bukan hanya ekstensi nama file."""
    if len(raw) >= 3 and raw[:3] == b"\xff\xd8\xff":
        return ("jpg", "image/jpeg")
    if len(raw) >= 8 and raw[:8] == b"\x89PNG\r\n\x1a\n":
        return ("png", "image/png")
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return ("webp", "image/webp")
    return None


def _parse_date_bound(val: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not val or not val.strip():
        return None
    try:
        dt = datetime.fromisoformat(val.strip()[:10])
        return dt.replace(hour=23, minute=59, second=59) if end_of_day else dt.replace(hour=0, minute=0, second=0)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Format tanggal tidak valid: '{val}'. Gunakan YYYY-MM-DD.")


def _filter_export_query(db: Session, category, status, priority, dateFrom, dateTo):
    query = db.query(Aduan)
    if category:
        cats = [c.strip() for c in category.split(",") if c.strip()]
        query = query.filter(Aduan.kategori.in_(cats))
    if status:
        sts = [s.strip() for s in status.split(",") if s.strip()]
        query = query.filter(Aduan.status_tindak_lanjut.in_(sts))
    if priority:
        prs = [p.strip() for p in priority.split(",") if p.strip()]
        query = query.filter(Aduan.prioritas.in_(prs))
    dt_from = _parse_date_bound(dateFrom, end_of_day=False)
    dt_to = _parse_date_bound(dateTo, end_of_day=True)
    if dt_from:
        query = query.filter(Aduan.tanggal_lapor >= dt_from)
    if dt_to:
        query = query.filter(Aduan.tanggal_lapor <= dt_to)
    return query.order_by(desc(Aduan.tanggal_lapor)).all()

router = APIRouter(prefix="/complaints", tags=["Aduan"])


@router.get("")
def list_complaints(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=2000),
    q: Optional[str] = None,
    category: Optional[str] = None,
    subcategory: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    verificationStatus: Optional[str] = None,
    channel: Optional[str] = None,
    kecamatan: Optional[str] = None,
    schoolIdentified: Optional[bool] = None,
    sortBy: str = Query("reportedAt", pattern="^(reportedAt|priorityScore|confidenceScore)$"),
    sortDir: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    query = db.query(Aduan)

    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Aduan.id.ilike(like),
                Aduan.teks_tersensor.ilike(like),
                Aduan.nama_sekolah.ilike(like),
                Aduan.kecamatan.ilike(like),
                Aduan.kategori.ilike(like),
            )
        )
    if category:
        cats = [c.strip() for c in category.split(",") if c.strip()]
        query = query.filter(Aduan.kategori.in_(cats))
    if subcategory:
        subs = [s.strip() for s in subcategory.split(",") if s.strip()]
        query = query.filter(Aduan.subkategori.in_(subs))
    if priority:
        query = query.filter(Aduan.prioritas == priority)
    if status:
        query = query.filter(Aduan.status_tindak_lanjut == status)
    if verificationStatus:
        query = query.filter(Aduan.status_verifikasi == verificationStatus)
    if channel:
        query = query.filter(Aduan.kanal == channel)
    if kecamatan:
        query = query.filter(Aduan.kecamatan == kecamatan)
    if schoolIdentified is True:
        query = query.filter(Aduan.npsn.isnot(None))
    elif schoolIdentified is False:
        query = query.filter(Aduan.npsn.is_(None))

    total = query.count()
    sort_col = {
        "reportedAt": Aduan.tanggal_lapor,
        "priorityScore": Aduan.skor_prioritas,
        "confidenceScore": Aduan.skor_keyakinan,
    }[sortBy]
    order_fn = desc if sortDir == "desc" else asc
    rows = query.order_by(order_fn(sort_col)).offset((page - 1) * limit).limit(limit).all()

    include_reporter = user is not None
    return envelope(
        [serialize_complaint(r, include_reporter=include_reporter) for r in rows],
        meta={
            "page": page,
            "limit": limit,
            "total": total,
            "totalPages": max(1, (total + limit - 1) // limit),
        },
    )


@router.get("/export/csv")
def export_csv(
    category: Optional[str] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    columns: Optional[str] = None,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    rows = _filter_export_query(db, category, status, priority, dateFrom, dateTo)
    col_list = [c.strip() for c in columns.split(",")] if columns else None
    csv_text = export_complaints_csv(rows, columns=col_list)
    actor_name = user.nama_lengkap if user else "Pengguna LENTERA"
    record_activity(
        db,
        jenis_aktivitas="EKSPOR_CSV",
        entitas_target="aduan",
        ringkasan=f"{actor_name} mengekspor {len(rows)} data aduan ke CSV.",
        detail={"format": "csv", "jumlahBaris": len(rows), "category": category, "status": status, "priority": priority, "dateFrom": dateFrom, "dateTo": dateTo},
        actor=user,
        commit=True,
    )
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="lentera_aduan_export.csv"'},
    )


@router.get("/export/xlsx")
def export_xlsx(
    category: Optional[str] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    columns: Optional[str] = None,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    rows = _filter_export_query(db, category, status, priority, dateFrom, dateTo)
    col_list = [c.strip() for c in columns.split(",")] if columns else None
    xlsx_bytes = export_complaints_xlsx(rows, columns=col_list)
    actor_name = user.nama_lengkap if user else "Pengguna LENTERA"
    record_activity(
        db,
        jenis_aktivitas="EKSPOR_CSV",
        entitas_target="aduan",
        ringkasan=f"{actor_name} mengekspor {len(rows)} data aduan ke Excel (.xlsx).",
        detail={"format": "xlsx", "jumlahBaris": len(rows), "category": category, "status": status, "priority": priority, "dateFrom": dateFrom, "dateTo": dateTo},
        actor=user,
        commit=True,
    )
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="lentera_aduan_export.xlsx"'},
    )


@router.post("/purge")
def purge_completed_complaints(
    req: PurgeComplaintsRequest,
    db: Session = Depends(get_db),
    actor: Pengguna = Depends(require_pimpinan_action),
):
    """Hapus massal aduan yang SUDAH berstatus 'Selesai' (khusus Pimpinan)."""
    query = db.query(Aduan).filter(Aduan.status_tindak_lanjut == "Selesai")
    if req.category:
        query = query.filter(Aduan.kategori == req.category)
    dt_from = _parse_date_bound(req.dateFrom, end_of_day=False)
    dt_to = _parse_date_bound(req.dateTo, end_of_day=True)
    if dt_from:
        query = query.filter(Aduan.tanggal_lapor >= dt_from)
    if dt_to:
        query = query.filter(Aduan.tanggal_lapor <= dt_to)

    targets = query.all()
    deleted_ids = [t.id for t in targets]
    # Putuskan referensi self-FK potential_duplicate_of sebelum hapus
    if deleted_ids:
        db.query(Aduan).filter(Aduan.potensi_duplikat_dari.in_(deleted_ids)).update(
            {Aduan.potensi_duplikat_dari: None}, synchronize_session=False
        )
        for t in targets:
            db.delete(t)

    record_activity(
        db,
        jenis_aktivitas="HAPUS_ADUAN",
        entitas_target="aduan",
        ringkasan=(
            f"{actor.nama_lengkap} membersihkan {len(deleted_ids)} aduan berstatus Selesai"
            + (f" (rentang {req.dateFrom or 'awal'} s.d. {req.dateTo or 'sekarang'})" if (req.dateFrom or req.dateTo) else "")
            + "."
        ),
        detail={"deletedCount": len(deleted_ids), "deletedIds": deleted_ids[:50], "dateFrom": req.dateFrom, "dateTo": req.dateTo},
        actor=actor,
    )
    db.commit()
    return envelope({"deletedCount": len(deleted_ids), "deletedIds": deleted_ids})


@router.delete("/{complaint_id}")
def delete_completed_complaint(
    complaint_id: str,
    db: Session = Depends(get_db),
    actor: Pengguna = Depends(require_pimpinan_action),
):
    """Hapus 1 aduan berstatus 'Selesai' (khusus Pimpinan; aduan aktif dilarang dihapus)."""
    aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
    if not aduan:
        raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")
    if aduan.status_tindak_lanjut != "Selesai":
        raise HTTPException(
            status_code=400,
            detail="Hanya aduan berstatus 'Selesai' yang boleh dihapus agar aduan aktif tidak hilang.",
        )
    db.query(Aduan).filter(Aduan.potensi_duplikat_dari == complaint_id).update(
        {Aduan.potensi_duplikat_dari: None}, synchronize_session=False
    )
    db.delete(aduan)
    record_activity(
        db,
        jenis_aktivitas="HAPUS_ADUAN",
        entitas_target="aduan",
        id_target=complaint_id,
        ringkasan=f"{actor.nama_lengkap} menghapus aduan selesai {complaint_id}.",
        actor=actor,
    )
    db.commit()
    return envelope({"deleted": True, "id": complaint_id})


@router.post("", status_code=201, dependencies=[Depends(rate_limit_ingest)])
def create_one(
    req: ComplaintCreateRequest,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    aduan = create_complaint(db, req, actor=user)
    return envelope(serialize_complaint(aduan, include_reporter=user is not None))


@router.post("/import", status_code=201, dependencies=[Depends(rate_limit_ingest)])
async def import_batch(
    request: Request,
    file: Optional[UploadFile] = File(default=None),
    defaultChannel: str = Form("WargaKu"),
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        body = await request.json()
        rows = body.get("rows")
        if not isinstance(rows, list) or len(rows) == 0:
            raise HTTPException(status_code=400, detail="Payload JSON wajib berisi daftar 'rows' tidak kosong.")
        if len(rows) > settings.MAX_IMPORT_ROWS:
            raise HTTPException(
                status_code=400,
                detail=f"Jumlah baris ({len(rows)}) melebihi batas maksimum {settings.MAX_IMPORT_ROWS} baris per unggahan.",
            )
        created = []
        for r in rows:
            req = ComplaintCreateRequest(
                channel=r.get("channel") or "WargaKu",
                rawText=r.get("rawText") or r.get("teks_aduan") or "",
                reportedAt=r.get("reportedAt"),
                originalChannelId=r.get("originalChannelId"),
                sourceLocationText=r.get("sourceLocationText"),
                explicitNpsn=r.get("npsn"),
                explicitSchoolName=r.get("schoolName"),
                rawPayload=r,
            )
            if req.rawText.strip():
                created.append(serialize_complaint(create_complaint(db, req, actor=user), include_reporter=True))
        return envelope(created, meta={"importedCount": len(created)})

    if file is None:
        raise HTTPException(status_code=400, detail="File CSV/XLSX atau payload JSON rows wajib disertakan.")
    content = await file.read()
    result = import_complaints_batch(
        db=db,
        filename=file.filename or "upload.csv",
        content=content,
        default_channel=defaultChannel,
        actor=user,
    )
    record_activity(
        db,
        jenis_aktivitas="IMPOR_BATCH",
        entitas_target="aduan",
        ringkasan=f"Impor file '{file.filename}' selesai: {result['importedCount']} berhasil, {result['failedCount']} gagal.",
        detail={"filename": file.filename, "imported": result["importedCount"], "failed": result["failedCount"]},
        actor=user,
        commit=True,
    )
    return envelope(result)


@router.get("/evidence/{filename}")
def get_evidence_photo(filename: str):
    """Sajikan foto bukti penyelesaian secara aman (anti path-traversal + nosniff)."""
    if not _SAFE_EVIDENCE_NAME_RE.match(filename):
        raise HTTPException(status_code=400, detail="Nama file bukti tidak valid.")
    target = (EVIDENCE_UPLOAD_DIR / filename).resolve()
    if EVIDENCE_UPLOAD_DIR.resolve() not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Foto bukti tidak ditemukan.")
    ext = target.suffix.lower()
    mime = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}.get(ext, "application/octet-stream")
    return FileResponse(
        path=target,
        media_type=mime,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=3600",
        },
    )


@router.get("/{complaint_id}")
def get_one(
    complaint_id: str,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
    if not aduan:
        raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")
    return envelope(serialize_complaint(aduan, include_reporter=user is not None))


@router.get("/{complaint_id}/sensitive-text")
def reveal_sensitive_text(
    complaint_id: str,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    """Tampilkan teks asli (No. HP/NIK) atas permintaan petugas yang berwenang dan catat di audit log."""
    if user is None and not settings.ALLOW_DEMO_ROLE_HEADER:
        raise HTTPException(status_code=401, detail="Autentikasi petugas diperlukan untuk membuka data sensitif.")
    aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
    if not aduan:
        raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")
    actor_name = user.nama_lengkap if user else "Operator Layanan Dispendik"
    record_activity(
        db,
        jenis_aktivitas="BUKA_DATA_SENSITIF",
        entitas_target="aduan",
        id_target=complaint_id,
        ringkasan=f"{actor_name} membuka tampilan data sensitif (HP/NIK) pada aduan {complaint_id}.",
        actor=user,
        commit=True,
    )
    return envelope(
        {
            "id": aduan.id,
            "originalText": aduan.teks_asli or aduan.teks_tersensor,
            "maskedText": aduan.teks_tersensor,
        }
    )


@router.patch("/{complaint_id}/verify")
@router.patch("/{complaint_id}/classification")
def verify_override(
    complaint_id: str,
    req: ComplaintVerifyOverrideRequest,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    aduan = verify_or_override_complaint(db, complaint_id, req, actor=user)
    return envelope(serialize_complaint(aduan, include_reporter=True))


@router.patch("/{complaint_id}/priority")
def change_priority(
    complaint_id: str,
    req: ComplaintPriorityUpdateRequest,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    aduan = update_complaint_priority(db, complaint_id, req, actor=user)
    return envelope(serialize_complaint(aduan, include_reporter=True))


@router.post("/{complaint_id}/evidence", status_code=201, dependencies=[Depends(rate_limit_ingest)])
async def upload_evidence_photo(
    complaint_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    """Unggah foto bukti tindak lanjut sebelum aduan ditandai Selesai (JPG/PNG/WEBP maks. 5 MB)."""
    if user is None and not settings.ALLOW_DEMO_ROLE_HEADER:
        raise HTTPException(status_code=401, detail="Autentikasi operator diperlukan untuk mengunggah bukti foto.")
    if user is not None and user.peran != "Operator":
        raise HTTPException(status_code=403, detail="Hanya Operator yang dapat mengunggah foto bukti tindak lanjut.")

    aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
    if not aduan:
        raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="File foto bukti kosong.")
    if len(raw) > MAX_EVIDENCE_BYTES:
        raise HTTPException(status_code=400, detail="Ukuran foto bukti maksimal 5 MB.")

    detected = _detect_image_type(raw)
    if not detected:
        raise HTTPException(
            status_code=400,
            detail="Format file tidak didukung. Unggah foto asli berformat JPG, PNG, atau WEBP.",
        )

    ext, mime = detected
    safe_id = re.sub(r"[^A-Za-z0-9_-]", "", complaint_id)
    filename = f"bukti_{safe_id}_{uuid.uuid4().hex[:12]}.{ext}"
    target = EVIDENCE_UPLOAD_DIR / filename
    target.write_bytes(raw)

    photo_url = f"/api/v1/complaints/evidence/{filename}"
    actor_name = user.nama_lengkap if user else "Operator Layanan Dispendik"
    record_activity(
        db,
        jenis_aktivitas="UNGGAH_BUKTI_FOTO",
        entitas_target="aduan",
        id_target=complaint_id,
        ringkasan=f"{actor_name} mengunggah foto bukti penyelesaian untuk aduan {complaint_id} ({round(len(raw)/1024)} KB).",
        detail={"filename": filename, "sizeBytes": len(raw), "contentType": mime},
        actor=user,
        commit=True,
    )
    return envelope(
        {
            "photoUrl": photo_url,
            "filename": filename,
            "sizeBytes": len(raw),
            "contentType": mime,
        }
    )


@router.patch("/{complaint_id}/status")
def change_status(
    complaint_id: str,
    req: ComplaintStatusUpdateRequest,
    db: Session = Depends(get_db),
    user: Optional[Pengguna] = Depends(get_optional_user),
):
    aduan = update_complaint_status(db, complaint_id, req, actor=user)
    return envelope(serialize_complaint(aduan, include_reporter=True))
