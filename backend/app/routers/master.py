"""Router Data Master (Sekolah, Unit Penanggung Jawab, Kecamatan, Kategori Dinamis Pimpinan)."""
from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..config import ML_ROOT
from ..database import get_db
from ..models import Kategori, Kecamatan, Pengguna, Sekolah, UnitPenanggungJawab
from ..schemas import (
    CategoryCreateRequest,
    DistrictCreateRequest,
    UnitCreateRequest,
    envelope,
    serialize_school,
)
from ..security import require_pimpinan
from ..services.audit_service import record_activity
from ..services.ml_adapter import reload_predictor

router = APIRouter(tags=["Data Master"])


@router.get("/schools")
def list_schools(
    q: Optional[str] = None,
    kecamatan: Optional[str] = None,
    level: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(Sekolah)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Sekolah.nama_sekolah.ilike(like),
                Sekolah.npsn.ilike(like),
                Sekolah.kecamatan.ilike(like),
            )
        )
    if kecamatan:
        query = query.filter(Sekolah.kecamatan == kecamatan)
    if level:
        query = query.filter(Sekolah.jenjang == level)

    total = query.count()
    rows = query.order_by(Sekolah.nama_sekolah).offset((page - 1) * limit).limit(limit).all()
    return envelope(
        [serialize_school(s) for s in rows],
        meta={"page": page, "limit": limit, "total": total},
    )


@router.get("/master/units")
def list_units(db: Session = Depends(get_db)):
    rows = db.query(UnitPenanggungJawab).filter(UnitPenanggungJawab.aktif.is_(True)).order_by(UnitPenanggungJawab.nama_unit).all()
    return envelope([{"id": r.id, "name": r.nama_unit, "isActive": r.aktif} for r in rows])


@router.post("/master/units", status_code=201)
def create_unit(
    req: UnitCreateRequest,
    db: Session = Depends(get_db),
    actor: Pengguna = Depends(require_pimpinan),
):
    if db.query(UnitPenanggungJawab).filter(UnitPenanggungJawab.nama_unit == req.name).first():
        raise HTTPException(status_code=409, detail="Unit penanggung jawab sudah ada.")
    u = UnitPenanggungJawab(nama_unit=req.name)
    db.add(u)
    db.flush()
    record_activity(
        db,
        jenis_aktivitas="KELOLA_MASTER",
        entitas_target="unit_penanggung_jawab",
        id_target=str(u.id),
        ringkasan=f"{actor.nama_lengkap} menambahkan unit penanggung jawab '{u.nama_unit}'.",
        actor=actor,
    )
    db.commit()
    db.refresh(u)
    return envelope({"id": u.id, "name": u.nama_unit, "isActive": u.aktif})


@router.delete("/master/units/{unit_id}")
def delete_unit(
    unit_id: int,
    db: Session = Depends(get_db),
    _: Pengguna = Depends(require_pimpinan),
):
    u = db.query(UnitPenanggungJawab).filter(UnitPenanggungJawab.id == unit_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Unit tidak ditemukan.")
    u.aktif = False
    db.commit()
    return envelope({"deleted": True, "id": unit_id})


@router.get("/master/districts")
def list_districts(db: Session = Depends(get_db)):
    rows = db.query(Kecamatan).filter(Kecamatan.aktif.is_(True)).order_by(Kecamatan.nama_kecamatan).all()
    return envelope(
        [
            {
                "id": r.id,
                "name": r.nama_kecamatan,
                "bpsCode": r.kode_bps,
                "hasGeojson": r.punya_geojson,
                "isActive": r.aktif,
            }
            for r in rows
        ]
    )


@router.post("/master/districts", status_code=201)
def create_district(
    req: DistrictCreateRequest,
    db: Session = Depends(get_db),
    _: Pengguna = Depends(require_pimpinan),
):
    if db.query(Kecamatan).filter(Kecamatan.nama_kecamatan == req.name).first():
        raise HTTPException(status_code=409, detail="Kecamatan sudah ada.")
    d = Kecamatan(nama_kecamatan=req.name, kode_bps=req.bpsCode, punya_geojson=req.hasGeojson)
    db.add(d)
    db.commit()
    db.refresh(d)
    return envelope({"id": d.id, "name": d.nama_kecamatan, "bpsCode": d.kode_bps, "hasGeojson": d.punya_geojson})


@router.get("/master/categories")
def list_categories(db: Session = Depends(get_db)):
    rows = db.query(Kategori).filter(Kategori.aktif.is_(True)).order_by(Kategori.id).all()
    return envelope(
        [
            {
                "id": r.id,
                "name": r.nama_kategori,
                "subcategories": r.subkategori_json or [],
                "keywords": r.kata_kunci_json or [],
                "assignedUnit": r.unit_penanggung_jawab,
                "authorityLabel": r.label_kewenangan,
                "crossAgency": r.lintas_instansi,
                "baseUrgency": r.urgensi_dasar,
                "baseImpact": r.dampak_dasar,
                "isDefault": r.bawaan_sistem,
            }
            for r in rows
        ]
    )


@router.post("/master/categories", status_code=201)
def create_category(
    req: CategoryCreateRequest,
    db: Session = Depends(get_db),
    _: Pengguna = Depends(require_pimpinan),
):
    if db.query(Kategori).filter(Kategori.nama_kategori == req.name).first():
        raise HTTPException(status_code=409, detail="Kategori sudah ada.")
    cat = Kategori(
        nama_kategori=req.name,
        subkategori_json=req.subcategories,
        kata_kunci_json=req.keywords,
        kata_kunci_sub_json={s: req.keywords for s in req.subcategories},
        unit_penanggung_jawab=req.assignedUnit,
        label_kewenangan=req.authorityLabel,
        lintas_instansi=req.crossAgency,
        urgensi_dasar=req.baseUrgency,
        dampak_dasar=req.baseImpact,
        bawaan_sistem=False,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)

    # Sinkronkan ke ml/data/categories_registry.json agar hybrid fallback ML langsung mengenalinya
    reg_path = ML_ROOT / "data" / "categories_registry.json"
    if reg_path.exists():
        registry = json.loads(reg_path.read_text(encoding="utf-8"))
        if not any(c["name"].lower() == req.name.lower() for c in registry):
            registry.append(
                {
                    "name": req.name,
                    "isDefault": False,
                    "subcategories": req.subcategories,
                    "subcategoryKeywords": {s: req.keywords for s in req.subcategories},
                    "keywords": req.keywords,
                    "baseUrgency": req.baseUrgency,
                    "baseImpact": req.baseImpact,
                    "authorityLabel": req.authorityLabel,
                    "crossAgency": req.crossAgency,
                    "assignedUnit": req.assignedUnit,
                }
            )
            reg_path.write_text(json.dumps(registry, indent=2, ensure_ascii=False), encoding="utf-8")
            reload_predictor()

    return envelope({"id": cat.id, "name": cat.nama_kategori, "subcategories": cat.subkategori_json})
