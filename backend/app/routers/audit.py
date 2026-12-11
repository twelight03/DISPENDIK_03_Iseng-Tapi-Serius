"""Router Audit Trail Global (`log_aktivitas`): Lihat, Filter Rentang Tanggal, Cetak CSV, & Pembersihan Pimpinan."""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import LogAktivitas, Pengguna
from ..schemas import envelope, fmt_iso_wib
from ..security import get_optional_user, require_pimpinan_action
from ..services.audit_service import export_audit_logs_csv, record_activity

router = APIRouter(prefix="/audit", tags=["Audit & Log Aktivitas"])


class PurgeAuditLogsRequest(BaseModel):
    dateFrom: str = Field(..., min_length=10, max_length=10)
    dateTo: str = Field(..., min_length=10, max_length=10)


def _parse_bound(val: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not val or not val.strip():
        return None
    try:
        dt = datetime.fromisoformat(val.strip()[:10])
        return dt.replace(hour=23, minute=59, second=59) if end_of_day else dt.replace(hour=0, minute=0, second=0)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Format tanggal tidak valid: '{val}'. Gunakan YYYY-MM-DD.")


@router.get("/logs")
def list_audit_logs(
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=200),
    jenisAktivitas: Optional[str] = None,
    entitasTarget: Optional[str] = None,
    idTarget: Optional[str] = None,
    namaPengguna: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    db: Session = Depends(get_db),
    _: Optional[Pengguna] = Depends(get_optional_user),
):
    query = db.query(LogAktivitas)
    if jenisAktivitas:
        query = query.filter(LogAktivitas.jenis_aktivitas == jenisAktivitas)
    if entitasTarget:
        query = query.filter(LogAktivitas.entitas_target == entitasTarget)
    if idTarget:
        query = query.filter(LogAktivitas.id_target == idTarget)
    if namaPengguna:
        query = query.filter(LogAktivitas.nama_pengguna == namaPengguna)
    dt_from = _parse_bound(dateFrom, end_of_day=False)
    dt_to = _parse_bound(dateTo, end_of_day=True)
    if dt_from:
        query = query.filter(LogAktivitas.waktu_aktivitas >= dt_from)
    if dt_to:
        query = query.filter(LogAktivitas.waktu_aktivitas <= dt_to)

    total = query.count()
    rows = query.order_by(desc(LogAktivitas.waktu_aktivitas), desc(LogAktivitas.id)).offset((page - 1) * limit).limit(limit).all()
    return envelope(
        [
            {
                "id": r.id,
                "activityTime": fmt_iso_wib(r.waktu_aktivitas),
                "userId": r.id_pengguna,
                "username": r.nama_pengguna,
                "actorName": r.nama_aktor,
                "actorRole": r.peran_aktor,
                "activityType": r.jenis_aktivitas,
                "targetEntity": r.entitas_target,
                "targetId": r.id_target,
                "summary": r.ringkasan,
                "detail": r.detail_json,
                "ipAddress": r.alamat_ip,
            }
            for r in rows
        ],
        meta={"page": page, "limit": limit, "total": total},
    )


@router.get("/logs/export/csv")
def export_audit_csv(
    jenisAktivitas: Optional[str] = None,
    idTarget: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    db: Session = Depends(get_db),
    _: Optional[Pengguna] = Depends(get_optional_user),
):
    query = db.query(LogAktivitas)
    if jenisAktivitas:
        query = query.filter(LogAktivitas.jenis_aktivitas == jenisAktivitas)
    if idTarget:
        query = query.filter(LogAktivitas.id_target == idTarget)
    dt_from = _parse_bound(dateFrom, end_of_day=False)
    dt_to = _parse_bound(dateTo, end_of_day=True)
    if dt_from:
        query = query.filter(LogAktivitas.waktu_aktivitas >= dt_from)
    if dt_to:
        query = query.filter(LogAktivitas.waktu_aktivitas <= dt_to)
    rows = query.order_by(desc(LogAktivitas.waktu_aktivitas), desc(LogAktivitas.id)).all()
    csv_text = export_audit_logs_csv(rows)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="lentera_log_aktivitas.csv"'},
    )


@router.post("/logs/purge")
def purge_audit_logs(
    req: PurgeAuditLogsRequest,
    db: Session = Depends(get_db),
    actor: Pengguna = Depends(require_pimpinan_action),
):
    """Bersihkan log aktivitas pada rentang tanggal (khusus Pimpinan) + catat 1 baris jejak permanen."""
    dt_from = _parse_bound(req.dateFrom, end_of_day=False)
    dt_to = _parse_bound(req.dateTo, end_of_day=True)
    if not dt_from or not dt_to or dt_from > dt_to:
        raise HTTPException(status_code=400, detail="Rentang tanggal tidak valid (dateFrom harus <= dateTo).")

    deleted_count = (
        db.query(LogAktivitas)
        .filter(LogAktivitas.waktu_aktivitas >= dt_from, LogAktivitas.waktu_aktivitas <= dt_to)
        .delete(synchronize_session=False)
    )
    record_activity(
        db,
        jenis_aktivitas="ARSIP_HAPUS_LOG",
        entitas_target="log_aktivitas",
        ringkasan=f"{actor.nama_lengkap} membersihkan {deleted_count} catatan log aktivitas rentang {req.dateFrom} s.d. {req.dateTo}.",
        detail={"deletedCount": deleted_count, "dateFrom": req.dateFrom, "dateTo": req.dateTo},
        actor=actor,
    )
    db.commit()
    return envelope({"deletedCount": deleted_count, "dateFrom": req.dateFrom, "dateTo": req.dateTo})
