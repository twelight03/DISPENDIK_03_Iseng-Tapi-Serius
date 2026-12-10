# Backend Architecture: Arsitektur Backend LENTERA

Dokumen ini menjelaskan struktur folder, tanggung jawab setiap lapisan, konfigurasi lingkungan, normalisasi lintas kanal, dan cara menjalankan backend **LENTERA** berbasis **Python FastAPI + Scikit-learn + MySQL** yang terpisah di folder `backend/`.

## 1. Prinsip Arsitektur Backend

- **Terpisah dari Frontend**: Seluruh kode server, skema database, dan pelatihan model ML berada di folder `backend/` dan berkomunikasi dengan `frontend/` melalui REST API JSON (`/api/v1/...`).
- **Single Source of Truth**: Seluruh enum resmi (4 kanal, 9 kategori + subkategori, 6 cakupan objek, 4 status), format tanggal ISO-8601 WIB (`+07:00`), amplop respons `{ data, meta, error }`, dan aturan *Status State Machine* mengikuti `docs/DATA_CONTRACT.md`.
- **Standardisasi Lintas Platform**: Perbedaan struktur variabel antara `WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, dan `Pengaduan Sahabat Dispendik` ditangani pada layer `channel_normalizer.py` tanpa kehilangan data asli (variabel spesifik platform disimpan di kolom `raw_payload` JSON).
- **Perlindungan Data Sensitif**: Informasi identitas pelapor (`reporter_name`, nomor/profil WA) disimpan opsional, tidak dipakai sebagai fitur pelatihan model NLP/ML, dan tidak diekspor pada laporan ringkasan publik.
- **Pentahapan Pengerjaan (Backend Inti Dulu, ML/NLP Menyusul)**: Backend dirancang *modular* agar **Tahap 1 (Backend Inti: FastAPI + MySQL + CRUD/Ingesti + State Machine + Data Master)** dapat dikerjakan dan diuji penuh terlebih dahulu menggunakan *stub/adapter* klasifikasi sementara (`ML_MODE=stub`), lalu **Tahap 2 (ML & NLP di `ML_PIPELINE.md`)** cukup mengganti implementasi di folder `app/ml/` (`ML_MODE=model`) tanpa mengubah skema database maupun kontrak endpoint REST.

## 2. Struktur Direktori Target (`backend/`)

```text
backend/
├── app/
│   ├── main.py                     # Entry point FastAPI, middleware CORS, registrasi router
│   ├── config.py                   # Pembacaan .env (MySQL, CORS, path model, mode simulasi)
│   ├── database.py                 # Koneksi SQLAlchemy + sesi MySQL (dengan opsi fallback SQLite lokal)
│   ├── models/                     # Model ORM SQLAlchemy (sesuai DATABASE_SCHEMA.md)
│   │   ├── complaint.py            # Tabel complaints & complaint_histories
│   │   ├── school.py               # Tabel schools (master NPSN Kemendikdasmen)
│   │   ├── master.py               # Tabel responsible_units & districts
│   │   └── evaluation.py           # Tabel model_evaluations
│   ├── schemas/                    # Skema Pydantic request/response sesuai DATA_CONTRACT.md
│   │   ├── complaint.py
│   │   ├── master.py
│   │   └── evaluation.py
│   ├── routers/                    # Endpoint REST /api/v1/... (sesuai API_SPECIFICATION.md)
│   │   ├── complaints.py
│   │   ├── evaluation.py
│   │   ├── master.py
│   │   └── schools.py
│   ├── services/                   # Logika bisnis & orkestrasi
│   │   ├── channel_normalizer.py   # Mapping 10 variabel lintas 4 platform ke skema kanonik
│   │   ├── spreadsheet_import.py   # Parser .csv & .xlsx (openpyxl), batas 5 MB / 2.000 baris
│   │   ├── priority_service.py     # Kalkulasi rumus 4 kriteria + deteksi lintas instansi
│   │   ├── duplicate_service.py    # Deteksi indikasi laporan ganda tanpa penggabungan paksa
│   │   └── status_service.py       # Penegakan Status State Machine & Mandatory Completion Gate
│   └── ml/                         # Modul NLP & Machine Learning (sesuai ML_PIPELINE.md)
│       ├── preprocessor.py         # 6 tahap preprocessing (penjaga kata negasi + Sastrawi)
│       ├── entity_matcher.py       # Ekstraksi entitas sekolah/lokasi + String Similarity NPSN
│       ├── classifier.py           # Loader artefak TfidfVectorizer + CalibratedClassifierCV(LinearSVC)
│       └── artifacts/              # Artefak model hasil training (.joblib) & metrics.json
├── scripts/
│   ├── seed_master.py              # Seed 31 kecamatan BPS, unit penanggung jawab, dan referensi sekolah
│   ├── import_schools_kemendikdasmen.py  # Impor berkala berkas CSV/XLSX/JSON Portal Data Kemendikdasmen
│   └── train_model.py              # Pelatihan, evaluasi Stratified Test (Macro F1 & Confusion Matrix)
├── data/                           # Dataset simulasi berlabel & contoh file impor
├── requirements.txt
└── .env.example
```

## 3. Alur Pemrosesan Permintaan (*Request Flow*)

```text
[Frontend React (lenteraApi.js)]
        |  HTTP JSON (/api/v1/...)
        v
[FastAPI Router (app/routers/*)]
        |  Validasi skema Pydantic
        v
[Service Layer (app/services/*)]
        |---> channel_normalizer.py (seragamkan variabel 4 platform + simpan raw_payload)
        |---> app/ml/preprocessor.py + classifier.py + entity_matcher.py
        |---> priority_service.py + duplicate_service.py
        |---> status_service.py (cek State Machine & Completion Gate)
        v
[SQLAlchemy ORM -> MySQL 8.0]
        |
        v
[Amplop Respons Seragam: { data, meta: { isSimulation, ... }, error }]
```

## 4. Konfigurasi Lingkungan (`.env.example`)

File `.env` **tidak pernah di-commit ke Git** (tercakup di `.gitignore`). Template yang disediakan di `backend/.env.example`:

```env
APP_ENV=development
IS_SIMULATION=true
CORS_ORIGINS=http://localhost:5173

# Konfigurasi MySQL 8.0
DB_ENGINE=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=lentera_db
DB_USER=root
DB_PASSWORD=

# Mode klasifikasi:
# - stub  : Tahap 1 (backend inti dulu tanpa install/train Scikit-learn)
# - model : Tahap 2 (memuat artefak model ML terlatih dari ML_ARTIFACT_DIR)
ML_MODE=stub
ML_ARTIFACT_DIR=app/ml/artifacts
```

## 5. Cara Menjalankan Backend Lokal (Target)

1. Buat virtual environment Python 3.11+ di folder `backend/`:
   ```bash
   cd backend
   python -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. Salin `.env.example` menjadi `.env` dan sesuaikan kredensial MySQL.
3. Jalankan seed data master:
   ```bash
   python scripts/seed_master.py
   ```
4. *(Khusus Tahap 2 saat ML/NLP mulai diintegrasikan)* Latih model awal dan ubah `ML_MODE=model` di `.env`:
   ```bash
   python scripts/train_model.py
   ```
5. Jalankan server FastAPI:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
6. Dokumentasi interaktif Swagger otomatis tersedia di `http://localhost:8000/docs`.
7. Pada `frontend/.env`, atur `VITE_API_BASE_URL=http://localhost:8000/api/v1` agar frontend langsung terhubung ke backend.

## 6. Catatan Edge-Case yang Menjadi Tanggung Jawab Backend (Untuk Tim Backend)

Beberapa kasus operasional tidak ditangani di `ml/` dan wajib ditangani di lapisan `backend/` + database MySQL:
1. **Rentang Tanggal Duplikasi (#47)**: Saat meneruskan `existingComplaints` ke `ml/` untuk deteksi duplikat, `backend/` menyaring query ke laporan **14 hari terakhir** (agar laporan tahun lalu tidak keliru ditandai duplikat).
2. **Pembaruan Informasi pada Tiket Lama (#48)**: Penambahan kronologi/bukti baru pada aduan yang sudah ada ditangani melalui `complaint_histories` / lampiran tiket yang sama, bukan membuat ID aduan baru.
3. **Audit & Pemeliharaan Koordinat Master Sekolah (#57, #79, #80)**: Tabel `schools` diisi dari data resmi Kemendikdasmen (bisa *seed* awal dari `ml/data/schools_surabaya.json` yang berisi 1.260 sekolah Surabaya) dengan kolom `coordinate_status` (`Terverifikasi` / `Belum Terverifikasi`).
4. **Penanganan Kandidat Sekolah Ambigu & Multi-Sekolah (#5, #9, #10)**: Menyimpan `ambiguousSchoolCandidates`, `multipleSchoolsDetected`, dan `districtConflict` dari output `ml/` agar operator dapat memilih NPSN final lewat `PATCH /api/v1/complaints/{id}/classification`.
5. **Audit Kualitas Label Feedback (#78)**: Hanya aduan yang sudah berstatus `Terverifikasi Operator` yang dikirim ke `POST /feedback` modul `ml/` untuk mencegah label salah masuk ke pelatihan ulang (`retrain`).
6. **Duplikasi Lintas Tanggal & Lokasi (#32)**: Query pembanding duplikat wajib memfilter jendela tanggal (14 hari) dan lokasi/sekolah agar laporan lama di tanggal/lokasi berbeda tidak otomatis ditandai duplikat.
7. **Pembaruan Bukti & Evaluasi Ulang Prioritas (#33, #35)**: Jika pelapor menambahkan bukti baru pada tiket lama (atau ada masalah baru pada tiket yang sudah `Selesai`), backend wajib memperbarui riwayat tiket/membuat tiket baru serta memicu evaluasi ulang skor prioritas.
8. **Keamanan PII di Log, DB, & Respons API (#51–60)**: Pastikan nomor telepon/NIK pelapor tidak bocor di log server, tidak diekspor di laporan ringkasan publik, dan akses data pelapor dibatasi berdasarkan otorisasi peran.
9. **Pengujian Integrasi End-to-End Wajib**: Setelah `backend/` + MySQL berjalan, lakukan uji integrasi sungguhan mencakup *optimistic locking* 2 operator bersamaan (#14), *DB transaction rollback* (#15), dan *rate limiting* spam massal (#56).
