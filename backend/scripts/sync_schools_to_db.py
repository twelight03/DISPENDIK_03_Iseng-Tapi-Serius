"""Sinkronisasi berkala data master sekolah dari ml/data/schools_surabaya.json ke tabel `sekolah`."""
from __future__ import annotations

import json
from pathlib import Path
import sys
from typing import Dict

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy.orm import Session

from app.config import ML_ROOT
from app.database import SessionLocal
from app.models import Sekolah


def sync_schools_from_json(db: Session, json_path: Path | None = None) -> Dict[str, int]:
    """Upsert seluruh master sekolah Surabaya dari JSON ML ke tabel database `sekolah`."""
    src_path = json_path or (ML_ROOT / "data" / "schools_surabaya.json")
    if not src_path.exists():
        raise FileNotFoundError(f"File master sekolah tidak ditemukan: {src_path}")

    schools = json.loads(src_path.read_text(encoding="utf-8"))
    existing_map = {s.npsn: s for s in db.query(Sekolah).all()}
    inserted = 0
    updated = 0

    for item in schools:
        npsn = str(item.get("npsn") or "").strip()
        if not npsn:
            continue
        name = item.get("schoolName") or item.get("name") or ""
        aliases = item.get("aliases") or []
        status_sek = item.get("status") or "Negeri"
        level = item.get("level") or "SMP"
        kec = item.get("kecamatan") or "Genteng"
        kel = item.get("kelurahan")
        addr = item.get("address")
        lat = item.get("lat")
        lng = item.get("lng")
        coord_status = "Terverifikasi" if lat is not None and lng is not None else "Perlu Verifikasi Koordinat"

        if npsn in existing_map:
            row = existing_map[npsn]
            changed = (
                row.nama_sekolah != name
                or row.kecamatan != kec
                or row.lintang != lat
                or row.bujur != lng
                or row.status_verifikasi != coord_status
            )
            if changed:
                row.nama_sekolah = name
                row.alias_json = aliases
                row.status_sekolah = status_sek
                row.jenjang = level
                row.kecamatan = kec
                row.kelurahan = kel
                row.alamat = addr
                row.lintang = lat
                row.bujur = lng
                row.status_verifikasi = coord_status
                updated += 1
        else:
            db.add(
                Sekolah(
                    npsn=npsn,
                    nama_sekolah=name,
                    alias_json=aliases,
                    status_sekolah=status_sek,
                    jenjang=level,
                    kecamatan=kec,
                    kelurahan=kel,
                    alamat=addr,
                    lintang=lat,
                    bujur=lng,
                    status_verifikasi=coord_status,
                )
            )
            inserted += 1

    db.commit()
    return {"inserted": inserted, "updated": updated, "total": db.query(Sekolah).count()}


def main() -> None:
    db = SessionLocal()
    try:
        res = sync_schools_from_json(db)
        print(f"SYNC SEKOLAH SELESAI: {res}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
