"""Optional Lightweight HTTP Microservice (Port 8001) for Language-Agnostic Backend Integration."""
import json
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.csv_normalizer import normalize_table_bytes
from src.predictor import LenteraPredictor
from src.trainer import CURRENT_DIR, train_and_promote

app = FastAPI(
    title="LENTERA ML & NLP Service",
    version="1.0.0",
    description="Standalone NLP preprocessing, calibrated 9-category classification, NPSN matching, 4-factor priority scoring, and safe retraining.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:8000", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = LenteraPredictor()


class PredictRequest(BaseModel):
    rawText: str = Field(..., min_length=10)
    channel: str = "WargaKu"
    sourceLocationText: Optional[str] = None
    explicitNpsn: Optional[str] = None
    explicitSchoolName: Optional[str] = None
    existingComplaints: Optional[List[Dict[str, Any]]] = None


class FeedbackRequest(BaseModel):
    rawText: str = Field(..., min_length=10)
    category: str = Field(..., min_length=2)
    subcategory: str = "Umum"
    verifiedBy: str = "Operator Dispendik"
    channel: str = "WargaKu"


class NewCategoryRequest(BaseModel):
    name: str = Field(..., min_length=2)
    subcategories: List[str] = Field(default_factory=lambda: ["Umum"])
    keywords: List[str] = Field(..., min_length=1)
    seedExamples: Optional[List[str]] = None
    baseUrgency: int = 70
    baseImpact: int = 70
    authorityLabel: str = "Dinas Pendidikan Kota Surabaya"
    crossAgency: bool = False
    assignedUnit: str = "Sekretariat & Layanan Umum"


class RetrainRequest(BaseModel):
    forcePromote: bool = False


# [TEMP-REMOVE] Halaman uji sementara — hapus endpoint ini dan file playground_TEMP.html sebelum produksi
@app.get("/playground", include_in_schema=False)
def playground_temp():
    html_path = ROOT / "playground_TEMP.html"
    if not html_path.exists():
        raise HTTPException(status_code=404, detail="Halaman uji sementara sudah dihapus.")
    return FileResponse(html_path)


@app.get("/health")
def health():
    metrics_path = CURRENT_DIR / "metrics.json"
    trained_at = None
    if metrics_path.exists():
        trained_at = json.loads(metrics_path.read_text(encoding="utf-8")).get("trainedAt")
    return {
        "status": "ok",
        "modelLoaded": predictor.classifier.pipeline is not None,
        "trainedAt": trained_at,
        "registeredCategories": [c["name"] for c in predictor.classifier.registry],
    }


@app.post("/predict")
def predict(req: PredictRequest):
    try:
        result = predictor.predict(
            raw_text=req.rawText,
            channel=req.channel,
            source_location_text=req.sourceLocationText,
            explicit_npsn=req.explicitNpsn,
            explicit_school_name=req.explicitSchoolName,
            existing_complaints=req.existingComplaints,
        )
        return {"data": result, "meta": {"isSimulationModel": True}, "error": None}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/predict/csv")
async def predict_csv(
    file: UploadFile = File(...),
    fallbackChannel: str = Form("WargaKu"),
):
    t0 = time.perf_counter()
    raw_bytes = await file.read()
    if len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=422, detail="Ukuran file maksimal 5 MB.")

    try:
        valid_rows, invalid_rows, col_info = normalize_table_bytes(
            raw_bytes,
            filename=file.filename or "upload.csv",
            fallback_channel=fallbackChannel,
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Gagal membaca file: {exc}") from exc

    predictions: List[Dict[str, Any]] = []
    stemmed_docs: List[str] = []

    # Fast single-pass prediction (without O(N^2) per-row duplicate scan)
    for idx, row in enumerate(valid_rows, start=1):
        pred = predictor.predict(
            raw_text=row["rawText"],
            channel=row["channel"],
            source_location_text=row["sourceLocationText"],
            existing_complaints=None,
        )
        pred["reportedAt"] = row["reportedAt"]
        pred["originalChannelId"] = row["originalChannelId"]
        pred["rawPayload"] = row["rawPayload"]
        pred["tempId"] = f"CSV-{idx:04d}"
        predictions.append(pred)
        stemmed_docs.append(" ".join(pred["nlpTrace"]["stemmed"]))

    # One-pass batch TF-IDF cosine similarity for duplicate detection
    if len(predictions) >= 2:
        vec = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        mat = vec.fit_transform(stemmed_docs)
        sim_matrix = cosine_similarity(mat)
        for i in range(1, len(predictions)):
            cur = predictions[i]
            best_j = None
            best_sim = 0.0
            for j in range(i):
                prev = predictions[j]
                same_school = bool(cur["npsn"] and prev["npsn"] and cur["npsn"] == prev["npsn"])
                same_cat = cur["category"] == prev["category"]
                if not (same_school or same_cat):
                    continue
                sim = float(sim_matrix[i, j])
                threshold = 0.45 if same_school else 0.72
                if sim >= threshold and sim > best_sim:
                    best_sim = sim
                    best_j = j
            if best_j is not None:
                cur["potentialDuplicateOf"] = predictions[best_j]["tempId"]
                cur["duplicateSimilarity"] = round(best_sim, 3)

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "data": predictions,
        "meta": {
            "totalValid": len(predictions),
            "totalInvalid": len(invalid_rows),
            "invalidRows": invalid_rows[:20],
            "elapsedMs": elapsed_ms,
            "columnDetection": col_info,
        },
        "error": None,
    }


@app.post("/feedback")
def feedback(req: FeedbackRequest):
    saved = predictor.record_feedback(
        raw_text=req.rawText,
        category=req.category,
        subcategory=req.subcategory,
        verified_by=req.verifiedBy,
        channel=req.channel,
    )
    return {"data": saved, "error": None}


@app.post("/categories")
def register_category(req: NewCategoryRequest):
    try:
        res = predictor.register_category(
            name=req.name,
            subcategories=req.subcategories,
            keywords=req.keywords,
            seed_examples=req.seedExamples,
            base_urgency=req.baseUrgency,
            base_impact=req.baseImpact,
            authority_label=req.authorityLabel,
            cross_agency=req.crossAgency,
            assigned_unit=req.assignedUnit,
        )
        return {"data": res, "error": None}
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/retrain")
def retrain(req: RetrainRequest):
    res = train_and_promote(force_promote=req.forcePromote)
    if res["promoted"]:
        predictor.reload()
    return {"data": res, "error": None}


@app.get("/metrics")
def get_metrics():
    metrics_path = CURRENT_DIR / "metrics.json"
    if not metrics_path.exists():
        raise HTTPException(status_code=404, detail="metrics.json belum tersedia. Jalankan train.py.")
    return {
        "data": json.loads(metrics_path.read_text(encoding="utf-8")),
        "error": None,
    }
