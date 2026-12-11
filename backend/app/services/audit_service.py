"""Layanan Audit Trail Global (`log_aktivitas`) — Append-Only & Siap Cetak CSV."""
from __future__ import annotations

import csv
import io
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from ..models import LogAktivitas, Pengguna

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: Any) -> str:
    s = "" if value is None else str(value)
    return ("'" + s) if (s and s[0] in _FORMULA_PREFIXES) else s


def record_activity(
    db: Session,
    *,
    jenis_aktivitas: str,
    entitas_target: str,
    ringkasan: str,
    id_target: Optional[str] = None,
    detail: Optional[Dict[str, Any]] = None,
    actor: Optional[Pengguna] = None,
    alamat_ip: Optional[str] = None,
    commit: bool = False,
) -> LogAktivitas:
    entry = LogAktivitas(
        id_pengguna=actor.id if actor else None,
        nama_pengguna=actor.nama_pengguna if actor else "sistem",
        nama_aktor=actor.nama_lengkap if actor else "Sistem LENTERA",
        peran_aktor=actor.peran if actor else "Sistem",
        jenis_aktivitas=jenis_aktivitas,
        entitas_target=entitas_target,
        id_target=id_target,
        ringkasan=ringkasan,
        detail_json=detail,
        alamat_ip=alamat_ip,
    )
    db.add(entry)
    if commit:
        db.commit()
    return entry


def export_audit_logs_csv(rows: List[LogAktivitas]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "id",
        "waktu_aktivitas",
        "nama_pengguna",
        "nama_aktor",
        "peran_aktor",
        "jenis_aktivitas",
        "entitas_target",
        "id_target",
        "ringkasan",
        "alamat_ip",
    ])
    for r in rows:
        writer.writerow([
            sanitize_csv_cell(r.id),
            sanitize_csv_cell(r.waktu_aktivitas.isoformat() if r.waktu_aktivitas else ""),
            sanitize_csv_cell(r.nama_pengguna or ""),
            sanitize_csv_cell(r.nama_aktor),
            sanitize_csv_cell(r.peran_aktor),
            sanitize_csv_cell(r.jenis_aktivitas),
            sanitize_csv_cell(r.entitas_target),
            sanitize_csv_cell(r.id_target or ""),
            sanitize_csv_cell(r.ringkasan),
            sanitize_csv_cell(r.alamat_ip or ""),
        ])
    return buf.getvalue()
