# ML Blueprint: Modul Standalone NLP & Machine Learning LENTERA (`ml/`)

Dokumen ini menjadi panduan teknis utama pembangunan modul **NLP & Machine Learning** LENTERA di folder mandiri `ml/` (terpisah dari `frontend/` dan `backend/`). Seluruh kontrak field, enum resmi, dan aturan verifikasi mengacu pada `docs/DATA_CONTRACT.md` dan melengkapi `docs/backend/ML_PIPELINE.md`.

---

## 1. Tujuan & Prinsip Desain

- **Independen dari Backend**: Tim NLP/ML dapat membangun, melatih, mengevaluasi, dan menguji model secara penuh di folder `ml/` tanpa menunggu folder `backend/` selesai.
- **Dual Integration (Plug-and-Play)**:
  1. **Jalur A (Python Import)**: Backend Python/FastAPI cukup memanggil `LenteraPredictor().predict(...)`.
  2. **Jalur B (HTTP Microservice Ringan)**: Server lokal `ml/api.py` (port `8001`) melayani REST JSON agar backend bahasa apa pun (FastAPI, Express/Node.js, Laravel, Go) tinggal memanggil `POST http://localhost:8001/predict`.
- **Transparan & Human-in-the-Loop**: Model tidak pernah mengambil keputusan sepihak pada kasus ambigu/keyakinan rendah dan tidak pernah menggabungkan laporan ganda secara otomatis.
- **Privasi Data Pelapor**: `reporterName`, nomor/profil WA, dan ID tiket **tidak pernah** dijadikan fitur pelatihan model.

---

## 2. Struktur Direktori Target (`ml/`)

```text
ml/
├── data/
│   ├── seed_complaints_id.csv        # Dataset sintetis berlabel (~540 baris, 9 kategori, DATA SIMULASI)
│   ├── schools_surabaya.json         # Referensi sekolah NPSN Surabaya + alias singkatan
│   ├── categories_registry.json      # Daftar 9 kategori bawaan + kategori baru dari pimpinan (dinamis)
│   └── feedback_labels.jsonl         # Bank data koreksi/verifikasi operator untuk retraining
├── src/
│   ├── __init__.py
│   ├── preprocessor.py               # 6 tahap preprocessing NLP Bahasa Indonesia + penjaga kata negasi
│   ├── entity_matcher.py             # Ekstraksi sekolah/kecamatan + String Similarity NPSN (rapidfuzz)
│   ├── classifier.py                 # TF-IDF + CalibratedClassifierCV(LinearSVC) + hybrid fallback kategori baru
│   ├── priority_scorer.py            # Rumus transparan 4 faktor (0.35/0.30/0.20/0.15) + lintas instansi
│   ├── duplicate_detector.py         # TF-IDF cosine similarity (menandai dugaan ganda tanpa merge)
│   ├── predictor.py                  # Facade utama LenteraPredictor (menggabungkan semua komponen)
│   └── trainer.py                    # Pipeline training, evaluasi Stratified Split, & safe model promotion
├── artifacts/
│   ├── current/                      # Model aktif (lentera_tfidf_svm.joblib, metrics.json, metadata.json)
│   └── archive/                      # Backup versi model sebelumnya untuk rollback otomatis
├── scripts/
│   ├── generate_dataset.py           # Generator deterministik seed_complaints_id.csv (~540 baris)
│   └── train.py                      # CLI training & evaluasi awal
├── tests/
│   ├── test_preprocessor.py          # Uji normalisasi singkatan Surabaya & penjagaan kata negasi
│   ├── test_predictor.py             # Uji Kasus Mudah, Kasus Sulit/Ambigu, NPSN, prioritas, & duplikat
│   └── test_retrain.py               # Uji tambah kategori baru + feedback operator + safe retrain
├── api.py                            # Microservice HTTP opsional (FastAPI, port 8001)
└── requirements.txt                  # scikit-learn, joblib, rapidfuzz, PySastrawi, fastapi, uvicorn, pytest
```

---

## 3. Desain Dataset Sintetis Awal (`ml/data/seed_complaints_id.csv`)

Karena data historis asli Dinas Pendidikan Kota Surabaya belum tersedia pada fase prototipe, disusun dataset sintetis berlabel (`DATA SIMULASI`) yang realistis dan seimbang:

- **Jumlah Data**: `~540` baris (`60` contoh per kategori × `9` kategori resmi).
- **Keragaman Gaya Bahasa**:
  - Gaya formal (*SP4N-LAPOR!*, *WargaKu*): struktur kalimat lengkap, menyebut nama sekolah resmi.
  - Gaya santai/WhatsApp (*Hotline Lapor Cak Eri*, *Sahabat Dispendik*): singkatan lokal (`smpn`, `sdn`, `sby`, `gak`, `blm`, `yg`, `pungli`, `telat`).
  - Kalimat negasi pengubah makna (`tidak diperbaiki`, `belum cair`, `bukan kesalahan siswa`, `tanpa rincian`).
  - Variasi subkategori untuk setiap kategori utama.
- **Kolom CSV**: `raw_text`, `category`, `subcategory`, `channel`, `is_simulation`.
- **Siap Data Asli**: Saat data asli Dispendik tersedia, cukup tambahkan/ganti berkas CSV lalu jalankan `python scripts/train.py`.

---

## 4. Pipeline NLP, Klasifikasi, & Deteksi Ambiguitas

1. **Preprocessing 6 Tahap (`preprocessor.py`)**:
   - Case folding -> cleaning (pertahankan angka jenjang/nomor sekolah seperti `SMPN 2`, `kelas 7`) -> normalisasi slang Surabaya -> tokenisasi -> stopword removal dengan **penjaga kata negasi** (`tidak`, `bukan`, `belum`, `tanpa`, `jangan`) -> stemming **PySastrawi** dengan cache kata.
2. **Klasifikasi Terkalibrasi (`classifier.py`)**:
   - `TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)` + `CalibratedClassifierCV(LinearSVC(class_weight="balanced", random_state=42), method="sigmoid", cv=3)`.
   - Penentuan **subkategori** menggunakan pencocokan kata kunci spesifik dalam kategori terpilih (fallback ke subkategori utama kategori tersebut).
3. **Deteksi Kasus Sulit / Ambigu**:
   - Selain skor probabilitas kelas tertinggi (`top1`), sistem memeriksa:
     - **Margin probabilitas sempit**: `top1 - top2 < 0.20` (indikasi multi-isu / tumpang tindih kategori).
     - **Ungkapan ketidakjelasan konteks/kewenangan**: misal *"belum tahu"*, *"pihak lain"*, *"tidak ada kejelasan"*.
     - **Identitas sekolah tidak ditemukan**: `npsn is None` pada laporan yang menyebut masalah di sekolah.
   - Jika kondisi ambiguitas terpenuhi, skor keyakinan disesuaikan secara konservatif dan `verificationStatus` otomatis diset **`Perlu Tinjauan`** disertai daftar `verificationReasons`.
4. **Entity & NPSN Matcher (`entity_matcher.py`)**:
   - Deteksi NPSN 8 digit -> pencocokan nama & alias sekolah terhadap `schools_surabaya.json` via `rapidfuzz.fuzz.token_set_ratio`:
     - `>= 0.85`: cocok otomatis (`Sekolah Spesifik` + `npsn`, `kecamatan`, `lat`, `lng`).
     - `0.65 - 0.84`: ditandai kandidat tidak pasti untuk verifikasi operator.
     - `< 0.65`: cek nama 31 kecamatan (`Tingkat Wilayah`) / kebijakan (`Tingkat Kota atau Kebijakan`) / `Belum Teridentifikasi` tanpa memaksakan koordinat.
5. **Priority Scorer (`priority_scorer.py`) & Duplicate Detector (`duplicate_detector.py`)**:
   - Rumus bobot transparan: `0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan`.
   - Cosine similarity TF-IDF terhadap daftar laporan pembanding (`>= 0.72` pada sekolah sama atau `>= 0.80` pada kategori sama) hanya mengisi `potentialDuplicateOf`, tanpa menggabungkan data.

---

## 5. Kategori Dinamis & Human-in-the-Loop Retraining Aman

Mendukung skenario ketika Pimpinan menambah kategori aduan baru di masa mendatang:

1. **Fase 1 — Kategori Baru (< 10 contoh terverifikasi)**:
   - Pimpinan mendaftarkan kategori baru di `categories_registry.json` (nama kategori, daftar subkategori, kata kunci pemicu, serta opsional 3–5 contoh kalimat awal).
   - `classifier.py` menjalankan **hybrid fallback**: jika teks cocok kuat dengan kata kunci kategori baru yang belum masuk model SVM, sistem menyarankan kategori baru tersebut dengan status **`Perlu Tinjauan`** agar operator mengonfirmasi.
2. **Fase 2 — Feedback Loop Operator**:
   - Setiap verifikasi atau koreksi operator disimpan ke `ml/data/feedback_labels.jsonl` (`raw_text`, `category`, `subcategory`, `verified_by`, `verified_at`).
3. **Fase 3 — Safe Retraining (`trainer.py`)**:
   - Menggabungkan `seed_complaints_id.csv` + `feedback_labels.jsonl` (hanya kelas yang memiliki minimal `6` contoh untuk *stratified split* + CV).
   - Melatih kandidat model baru dan membandingkan `Macro-F1` terhadap model aktif di `artifacts/current/metrics.json`.
   - **Safe Promotion Gate**: Model baru dipromosikan ke `artifacts/current/` (dan model lama diarsipkan ke `artifacts/archive/`) **hanya jika** `Macro-F1` tidak turun lebih dari toleransi `0.03` (kecuali dipaksa eksplisit saat penambahan kelas baru yang valid).

---

## 6. Kontrak Integrasi 2 Jalur

### Jalur A — Import Langsung di Python (`backend/` FastAPI)
```python
from ml.src.predictor import LenteraPredictor

predictor = LenteraPredictor()
result = predictor.predict(
    raw_text="Toilet SMP Negeri 2 Surabaya rusak parah dan saluran air tersumbat.",
    channel="WargaKu",
    existing_complaints=[],
)
```

### Jalur B — HTTP Microservice Opsional (`uvicorn ml.api:app --port 8001`)

| Method & Endpoint | Fungsi |
|---|---|
| `GET /health` | Cek status service, versi model aktif, dan daftar kategori aktif |
| `POST /predict` | Klasifikasi 1 aduan (`rawText`, `channel`, opsional `sourceLocationText`, `existingComplaints`) -> output JSON sesuai `DATA_CONTRACT.md` |
| `POST /feedback` | Menyimpan hasil verifikasi/koreksi operator ke `feedback_labels.jsonl` |
| `POST /categories` | Mendaftarkan kategori/subkategori baru + kata kunci pemicu dari pimpinan |
| `POST /retrain` | Menjalankan pelatihan ulang aman (*safe promotion*) dan mengembalikan perbandingan `Macro-F1` |
| `GET /metrics` | Mengembalikan `metrics.json` model aktif (Accuracy, Macro-F1, Precision, Recall, Confusion Matrix) |

---

## 7. Kriteria Lulus & Pengujian (`pytest`)

Modul `ml/` dinyatakan siap dipakai oleh tim backend apabila seluruh hal berikut lulus:
1. `python scripts/train.py` menghasilkan `artifacts/current/lentera_tfidf_svm.joblib` & `metrics.json` dengan **Macro-F1 >= 0.85** pada data uji terstratifikasi (`test_size=0.2`).
2. **Kasus Mudah** (toilet rusak SMP Negeri 2 Surabaya) terklasifikasi `Sarana dan Prasarana` (`Toilet/sanitasi`), keyakinan `Tinggi (>= 0.80)`, NPSN `20532559` cocok.
3. **Kasus Sulit** (laporan ambigu multi-isu tanpa sekolah) terdeteksi `npsn = None`, status `Perlu Tinjauan`, dan `verificationReasons` terisi jelas.
4. Kata negasi (`tidak`, `belum`, `bukan`) tetap terjaga di `nlpTrace.tokens`.
5. Alur tambah kategori baru -> simpan feedback operator -> `retrain()` berjalan sukses tanpa merusak model aktif.
6. Seluruh suite `pytest ml/tests` lulus `100%` dan `GET /health` + `POST /predict` di `ml/api.py` merespons HTTP `200`.
