"""Adapter integrasi langsung ke modul ML/NLP LENTERA (../ml/src/predictor.py)."""
from __future__ import annotations

import json
import sys
from typing import Any, Dict, List, Optional

from ..config import ML_ROOT, settings

if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

_PREDICTOR = None


def get_predictor():
    global _PREDICTOR
    if settings.ML_MODE == "stub":
        return None
    if _PREDICTOR is None:
        from src.predictor import LenteraPredictor

        _PREDICTOR = LenteraPredictor()
    return _PREDICTOR


def reload_predictor() -> None:
    pred = get_predictor()
    if pred is not None:
        pred.reload()


def predict_complaint(
    raw_text: str,
    channel: str = "WargaKu",
    source_location_text: Optional[str] = None,
    explicit_npsn: Optional[str] = None,
    explicit_school_name: Optional[str] = None,
    existing_complaints: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    pred = get_predictor()
    if pred is None:
        # Mode stub ringan bila ML_MODE=stub
        return {
            "channel": channel,
            "rawText": raw_text,
            "messageType": "complaint",
            "category": "Lainnya",
            "subcategory": "Permasalahan di luar kategori yang tersedia",
            "secondaryCategory": None,
            "secondarySubcategory": None,
            "detectedCategories": ["Lainnya"],
            "confidenceScore": 0.50,
            "confidenceTier": "Rendah",
            "verificationStatus": "Perlu Tinjauan",
            "verificationReasons": ["Mode ML stub aktif; memerlukan klasifikasi operator."],
            "objectScope": "Belum Teridentifikasi",
            "schoolName": explicit_school_name,
            "npsn": explicit_npsn,
            "ambiguousSchoolCandidates": [],
            "multipleSchoolsDetected": [],
            "districtConflict": None,
            "kecamatan": None,
            "kelurahan": None,
            "lat": None,
            "lng": None,
            "priority": "Sedang",
            "priorityScore": 65.0,
            "priorityBreakdown": {"crossAgency": False},
            "assignedUnit": "Sekretariat & Layanan Umum",
            "potentialDuplicateOf": None,
            "duplicateSimilarity": None,
            "nlpTrace": {"mode": "stub"},
        }
    return pred.predict(
        raw_text=raw_text,
        channel=channel,
        source_location_text=source_location_text,
        explicit_npsn=explicit_npsn,
        explicit_school_name=explicit_school_name,
        existing_complaints=existing_complaints or [],
    )


def record_ml_feedback(
    complaint_id: str,
    raw_text: str,
    corrected_category: str,
    corrected_subcategory: Optional[str],
    actor: str,
) -> None:
    """Catat koreksi operator ke ml/data/feedback_labels.jsonl untuk bahan retrain."""
    fb_path = ML_ROOT / "data" / "feedback_labels.jsonl"
    fb_path.parent.mkdir(parents=True, exist_ok=True)
    entry = {
        "complaintId": complaint_id,
        "raw_text": str(raw_text).strip(),
        "category": corrected_category,
        "subcategory": corrected_subcategory or "",
        "verified_by": actor,
    }
    with fb_path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def retrain_model(force_promote: bool = False) -> Dict[str, Any]:
    """Latih ulang model ML dengan data latih + feedback_labels.jsonl melalui Safe Promotion Gate."""
    if settings.ML_MODE == "stub":
        raise RuntimeError("Mode ML stub aktif; latih ulang model membutuhkan ML_MODE=model.")
    from src.trainer import train_and_promote

    result = train_and_promote(force_promote=force_promote)
    if result.get("promoted"):
        reload_predictor()
    return result
