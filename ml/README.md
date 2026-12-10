# LENTERA ML & NLP Module (`ml/`)

Modul **NLP & Machine Learning** mandiri untuk **LENTERA** (Dinas Pendidikan Kota Surabaya). Dirancang agar bisa langsung diintegrasikan ke folder `backend/` lewat **2 jalur**: import Python langsung atau HTTP Microservice lokal (port `8001`).

## Setup & Training

```bash
cd ml
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# 1. (Opsional) Generate ulang dataset simulasi 2.025 baris
python scripts/generate_dataset.py

# 2. Latih model TF-IDF + Calibrated LinearSVC & simpan artefak
python scripts/train.py

# 3. Jalankan pengujian otomatis
pytest tests -v
```

## Cara Integrasi ke `backend/`

### Jalur A — Import Langsung (Backend Python / FastAPI)
```python
from ml.src.predictor import LenteraPredictor

predictor = LenteraPredictor()
result = predictor.predict(
    raw_text="Toilet SMP Negeri 2 Surabaya rusak dan saluran air mampet.",
    channel="WargaKu",
)
```

### Jalur B — HTTP Microservice (Cocok untuk FastAPI / Node.js / Laravel)
```bash
uvicorn api:app --reload --port 8001
```
Endpoint tersedia di `http://localhost:8001/docs`:
- `GET /health`
- `POST /predict`
- `POST /predict/csv` (mendukung CSV dengan nama kolom acak / auto-detect)
- `POST /feedback` (simpan koreksi operator untuk latih ulang)
- `POST /categories` (tambah kategori baru pimpinan + hybrid fallback)
- `POST /retrain` (latih ulang aman dengan *Safe Promotion Gate*)
- `GET /metrics` (Accuracy, Macro-F1, Precision, Recall, Confusion Matrix)
