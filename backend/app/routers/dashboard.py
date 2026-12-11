"""Router Ringkasan Dashboard, Agregasi Peta Sekolah/Kecamatan, dan Evaluasi Model ML."""
from __future__ import annotations

from collections import Counter, defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Aduan, EvaluasiModel, FeedbackModel
from ..schemas import envelope, fmt_iso_wib

router = APIRouter(tags=["Dashboard & Evaluasi"])


@router.get("/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    rows = db.query(Aduan).all()
    total = len(rows)
    by_status = Counter(r.status_tindak_lanjut for r in rows)
    by_priority = Counter(r.prioritas for r in rows)
    by_category = Counter(r.kategori for r in rows)
    by_channel = Counter(r.kanal for r in rows)
    needs_review = sum(1 for r in rows if r.status_verifikasi == "Perlu Tinjauan")
    unmapped = sum(1 for r in rows if not r.npsn)
    return envelope(
        {
            "totalComplaints": total,
            "needsReviewCount": needs_review,
            "unmappedSchoolCount": unmapped,
            "byStatus": dict(by_status),
            "byPriority": dict(by_priority),
            "byCategory": dict(by_category),
            "byChannel": dict(by_channel),
        }
    )


@router.get("/dashboard/map")
def dashboard_map(db: Session = Depends(get_db)):
    """Agregasi marker sekolah (hanya sekolah terverifikasi yang memiliki NPSN & koordinat valid)."""
    rows = db.query(Aduan).all()
    schools_agg = defaultdict(lambda: {"count": 0, "highPriority": 0, "categories": Counter()})
    by_kecamatan = Counter()
    unmapped_count = 0

    for r in rows:
        if r.kecamatan:
            by_kecamatan[r.kecamatan] += 1
        if r.npsn and r.lintang is not None and r.bujur is not None:
            key = (r.npsn, r.nama_sekolah, r.kecamatan, r.lintang, r.bujur)
            schools_agg[key]["count"] += 1
            if r.prioritas == "Tinggi":
                schools_agg[key]["highPriority"] += 1
            schools_agg[key]["categories"][r.kategori] += 1
        else:
            unmapped_count += 1

    markers = [
        {
            "npsn": npsn,
            "schoolName": name,
            "kecamatan": kec,
            "lat": lat,
            "lng": lng,
            "complaintCount": agg["count"],
            "highPriorityCount": agg["highPriority"],
            "topCategory": agg["categories"].most_common(1)[0][0] if agg["categories"] else None,
        }
        for (npsn, name, kec, lat, lng), agg in schools_agg.items()
    ]
    return envelope(
        {
            "schoolMarkers": markers,
            "byKecamatan": dict(by_kecamatan),
            "unmappedCount": unmapped_count,
        }
    )


@router.get("/evaluation")
@router.get("/evaluation/latest")
def latest_evaluation(db: Session = Depends(get_db)):
    ev = db.query(EvaluasiModel).order_by(desc(EvaluasiModel.dievaluasi_pada)).first()
    month_labels = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
    buckets = [{"month": m, "total": 0, "resolved": 0} for m in month_labels]
    for row in db.query(Aduan.tanggal_lapor, Aduan.status_tindak_lanjut).all():
        if row.tanggal_lapor:
            idx = row.tanggal_lapor.month - 1
            if 0 <= idx < 12:
                buckets[idx]["total"] += 1
                if row.status_tindak_lanjut == "Selesai":
                    buckets[idx]["resolved"] += 1

    if not ev:
        return envelope({"monthlyTrend": buckets})
    return envelope(
        {
            "id": ev.id,
            "modelVersion": ev.versi_model,
            "calibrationMethod": ev.metode_kalibrasi,
            "trainSize": ev.jumlah_data_latih,
            "testSize": ev.jumlah_data_uji,
            "macroF1": ev.macro_f1,
            "accuracy": ev.akurasi,
            "precisionMacro": ev.presisi_macro,
            "recallMacro": ev.recall_macro,
            "confusionMatrix": ev.matriks_kebingungan,
            "isSimulation": ev.data_simulasi,
            "evaluatedAt": fmt_iso_wib(ev.dievaluasi_pada),
            "monthlyTrend": buckets,
        }
    )


@router.get("/evaluation/feedback")
def list_model_feedback(db: Session = Depends(get_db)):
    rows = db.query(FeedbackModel).order_by(desc(FeedbackModel.dibuat_pada)).limit(200).all()
    return envelope(
        [
            {
                "id": r.id,
                "complaintId": r.id_aduan,
                "maskedText": r.teks_tersensor,
                "originalCategory": r.kategori_awal,
                "correctedCategory": r.kategori_koreksi,
                "correctedSubcategory": r.subkategori_koreksi,
                "reason": r.alasan_koreksi,
                "actor": r.aktor,
                "trained": bool(r.sudah_dilatih),
                "createdAt": fmt_iso_wib(r.dibuat_pada),
            }
            for r in rows
        ],
        meta={"pendingRetrainCount": sum(1 for r in rows if not r.sudah_dilatih)},
    )
