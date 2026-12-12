# LENTERA: Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan

Platform *full-stack* pengelolaan, klasifikasi NLP/ML, pemetaan spasial berbasis **NPSN**, dan monitoring tindak lanjut aduan pendidikan untuk **Dinas Pendidikan Kota Surabaya** pada ajang **Surabaya Innovathon 2026** (Kode Masalah: `DISPENDIK-03`).

LENTERA menghimpun laporan lintas 4 kanal resmi (**WargaKu**, **SP4N-LAPOR!**, **Hotline Lapor Cak Eri**, dan **Pengaduan Sahabat Dispendik**), mengklasifikasikan aduan otomatis ke 9 kategori pendidikan menggunakan **TF-IDF + Calibrated LinearSVC**, memetakan sebaran satuan pendidikan Surabaya (1.253 sekolah di 31 kecamatan), menghitung prioritas 4 faktor secara transparan, serta menyediakan tata kelola audit untuk **Operator** dan **Pimpinan**.

> **Catatan Data Simulasi:** Data aduan yang disertakan pada prototipe ini adalah **DATA SIMULASI** untuk keperluan demonstrasi dan pengujian, bukan statistik aktual pengaduan masyarakat Pemerintah Kota Surabaya.

---

## Identitas Tim

- **Kode & Judul Masalah:** `DISPENDIK-03` — Aduan layanan pendidikan dan penerimaan siswa tidak terpetakan
- **Nama Tim:** Iseng Tapi Serius
- **Instansi:** Universitas Kuningan
- **Ketua Tim:** Dafa Fadhlurrahman
- **Anggota Tim:** Lingga Muhamad Asayu, Dea Puspitasari, Zakiatul Mustafidah

---

## Fitur Utama

### 1. Frontend Web (`frontend/` — Role-Based: Operator & Pimpinan)
- **Dashboard (`/`)**: KPI terpadu, peta ringkas Surabaya dengan simbol 3 jenjang (**● SD**, **■ SMP**, **▲ SMA/SMK**) + warna 3 prioritas, grafik tren bulanan 2026 live (lonjakan SPMB), ringkasan 4 kanal, dan tabel aduan interaktif.
- **Pemetaan Aduan (`/pemetaan`)**: Peta penuh Leaflet + OpenStreetMap + GeoJSON resmi 31 kecamatan Surabaya (BPS `3578`), filter kecamatan/kategori/jenjang/prioritas/periode/pola berulang, mode *Titik Sekolah* & *Kepadatan Kecamatan*, serta tab **`Belum terpetakan`**.
- **Data Aduan (`/data-aduan`, Operator)**: Input manual & impor batch `.csv`/`.xlsx` (maksimal `10 MB` / `2.000` baris) dengan **deteksi kolom adaptif 3 lapis** (alias, *content sniffing*, dan penyusunan paragraf otomatis), progres impor *real-time* per batch, serta tab arsip **Semua Data Aduan**.
- **Klasifikasi Aduan (`/klasifikasi`, Operator)**: Triase *Human-in-the-Loop* (`Perlu tinjauan`, `Rendah/Sedang`, `Duplikat`, `Semua`), kotak perbandingan duplikat 2 arah (membedakan duplikat kategori sama vs berbeda), koreksi kategori/subkategori/NPSN, dan jejak pemrosesan NLP.
- **Prioritas Penanganan (`/prioritas`, Operator)**: Antrean aduan aktif terurut skor prioritas (`0.35 Urgensi + 0.30 Dampak + 0.20 Frekuensi + 0.15 Kewenangan`), penanda lintas instansi, dan penetapan prioritas akhir.
- **Monitoring Tindak Lanjut (`/monitoring`)**: State machine berurutan (`Belum Ditindaklanjuti` → `Dalam Proses` → `Menunggu Konfirmasi` → `Selesai`), *Mandatory Completion Gate*, dan riwayat kronologis.
- **Evaluasi & Laporan (`/evaluasi`)**: Indikator kinerja layanan, rekomendasi berbasis data, ekspor CSV aman, serta tab **Kinerja Model NLP** yang tersinkronisasi langsung dengan tabel `evaluasi_model` dan `feedback_model`.
- **Tata Kelola Pimpinan**:
  - **Daftar Aduan (`/semua-aduan`)**: Arsip penuh, ekspor kustom **CSV & Excel (`.xlsx`)** dengan pilihan kolom & filter, serta pembersihan aduan berstatus `Selesai`.
  - **Data Master (`/data-master`)**: Pengelolaan Unit Penanggung Jawab & Daftar Kecamatan Surabaya.
  - **Log Aktivitas (`/log-aktivitas`)**: Audit trail global siap cetak/ekspor dengan filter & pembersihan berdasarkan rentang waktu.

### 2. Backend API (`backend/` — FastAPI + SQLAlchemy + MySQL)
- 11 tabel MySQL/MariaDB berbahasa Indonesia (`lentera_db`).
- Autentikasi JWT (`HS256`) + hashing kata sandi `PBKDF2-SHA256` & otorisasi berbasis peran (`Operator` / `Pimpinan`).
- *Sliding-window rate limiter*, *HTTP security headers*, anti *CSV Formula Injection*, penyensoran PII otomatis (nomor HP/NIK), *optimistic locking*, dan skrip backup database (`backend/scripts/backup_db.ps1`).

### 3. Modul NLP & Machine Learning (`ml/`)
- Pipeline preprocessing teks Indonesia/Suroboyoan penjaga negasi, `TfidfVectorizer`, dan `CalibratedClassifierCV(LinearSVC)` dengan verifikasi integritas model SHA-256 (`ml/artifacts/current/lentera_tfidf_svm.sha256`).
- Entity resolution 1.253 sekolah Surabaya (offline-first), deteksi multi-isu, spam/low-signal, apresiasi/pertanyaan informasi, dan deteksi potensi duplikat tanpa auto-merge.

---

## Stack Teknologi

- **Frontend:** React 19, React Router 7, Vite 6, Tailwind CSS 4, Leaflet, Recharts, SheetJS (`xlsx`), Lucide React
- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy, PyMySQL, OpenPyXL
- **Machine Learning:** Scikit-learn, RapidFuzz, Sastrawi
- **Database:** MySQL / MariaDB (XAMPP Ready)

---

## Struktur Direktori

```text
DISPENDIK - 03/
├── backend/
│   ├── app/
│   │   ├── routers/            # auth, complaints, dashboard, master, audit
│   │   ├── services/           # complaint_service, ml_adapter, import_export_service, audit_service
│   │   ├── config.py           # Konfigurasi .env & batas upload (10 MB / 2.000 baris)
│   │   ├── database.py         # Koneksi SQLAlchemy MySQL / SQLite
│   │   ├── main.py             # Entry point FastAPI + security headers & CORS
│   │   ├── models.py           # ORM 11 tabel Bahasa Indonesia
│   │   ├── rate_limit.py       # Sliding-window rate limiter
│   │   ├── schemas.py          # Skema request/response Pydantic
│   │   └── security.py         # JWT HS256, PBKDF2-SHA256, RBAC
│   ├── scripts/
│   │   ├── seed_db.py          # Seeder data master (1.253 sekolah, 31 kecamatan, 9 kategori, 2 user)
│   │   └── backup_db.ps1       # Skrip backup mysqldump XAMPP
│   ├── tests/                  # 31 tes (unit, integration, e2e, security hardening)
│   ├── schema.sql              # Skema DDL SQL lengkap 11 tabel (siap impor phpMyAdmin / CLI)
│   └── requirements.txt
├── frontend/                   # Aplikasi React + Vite
├── ml/                         # Model TF-IDF + SVM, master sekolah JSON, QA report, & 22 tes ML
├── docs/                       # Dokumentasi skema DB, arsitektur, & panduan QA
└── README.md
```

---

## Skema Database MySQL (`lentera_db`)

File SQL lengkap yang identik dengan database aktual tersedia di [`backend/schema.sql`](backend/schema.sql) dan dokumentasi relasinya di [`docs/backend/DATABASE_SCHEMA.md`](docs/backend/DATABASE_SCHEMA.md).

Daftar **11 tabel** di dalam `lentera_db`:

| No. | Nama Tabel | Fungsi |
|---:|---|---|
| 1 | `sekolah` | Master 1.253 satuan pendidikan Kota Surabaya (NPSN, jenjang, kecamatan, koordinat) |
| 2 | `unit_penanggung_jawab` | Master 8 unit/bidang penanganan Dispendik & lintas OPD |
| 3 | `kecamatan` | Master 31 kecamatan resmi Kota Surabaya |
| 4 | `kategori` | Master 9 kategori aduan, subkategori, kata kunci, & bobot dasar |
| 5 | `pengguna` | Akun autentikasi & peran (`Operator` / `Pimpinan`) |
| 6 | `aduan` | Data utama aduan lintas 4 kanal, hasil NLP/ML, NPSN, prioritas, & status tindak lanjut |
| 7 | `riwayat_aduan` | Riwayat perubahan kronologis per aduan (*append-only*) |
| 8 | `evaluasi_model` | Catatan metrik evaluasi model ML (`Macro-F1`, `Accuracy`, `Confusion Matrix`) |
| 9 | `tindak_lanjut` | Catatan tindakan lapangan, petugas, dan bukti/hasil penanganan |
| 10 | `feedback_model` | Catatan koreksi kategori oleh operator sebagai bahan pelatihan ulang (*retrain*) |
| 11 | `log_aktivitas` | Audit trail global seluruh aktivitas sistem (siap cetak & ekspor) |

---

## Cara Setup Database MySQL (XAMPP)

### Opsi A — Impor via phpMyAdmin (Paling Mudah)
1. Nyalakan **Apache** dan **MySQL** di **XAMPP Control Panel**.
2. Buka `http://localhost/phpmyadmin` di browser.
3. Klik tab **Import** (atau tab **SQL**).
4. Pilih berkas [`backend/schema.sql`](backend/schema.sql) lalu klik **Import / Go** — database `lentera_db`, seluruh **11 tabel**, serta **data master awal (31 kecamatan Surabaya, 1.253 sekolah + NPSN/koordinat, 9 kategori, dan 8 unit penanggung jawab)** langsung terbuat dan terisi otomatis.

### Opsi B — Impor via Terminal / PowerShell (MySQL CLI)
```powershell
# Sesuaikan path jika XAMPP terpasang di lokasi lain
C:\xampp\mysql\bin\mysql.exe -u root < backend\schema.sql
```
*(Jika MySQL memakai password, tambahkan `-p` setelah `-u root`).*

### Membuat Akun Demo & Evaluasi Model Awal (Opsional)
Data master (`kecamatan`, `sekolah`, `kategori`, `unit_penanggung_jawab`) sudah langsung terisi dari `backend/schema.sql`. Jalankan `seed_db.py` untuk menambahkan **2 akun demo (`operator` & `pimpinan`)** serta log awal `evaluasi_model`:

```powershell
cd backend
.\venv\Scripts\python.exe scripts\seed_db.py
```

---

## Cara Menjalankan Aplikasi Secara Lokal

### 1. Prasyarat
- **XAMPP** (MySQL/MariaDB aktif di port `3306`)
- **Python 3.11+**
- **Node.js 20 LTS+**

### 2. Konfigurasi Environment
Buat berkas `backend/.env`:
```env
DATABASE_URL=mysql+pymysql://root:@127.0.0.1:3306/lentera_db?charset=utf8mb4
ML_MODE=model
JWT_SECRET_KEY=ganti-dengan-kunci-rahasia-panjang
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
MAX_UPLOAD_MB=10
MAX_IMPORT_ROWS=2000
ALLOW_DEMO_ROLE_HEADER=true
RATE_LIMIT_ENABLED=true
```
> **Catatan Produksi:** Saat deploy ke server produksi, ubah `ALLOW_DEMO_ROLE_HEADER=false` dan gunakan `JWT_SECRET_KEY` acak minimal 32 karakter.

Buat berkas `frontend/.env`:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
```

### 3. Pasang Dependensi & Jalankan Backend (Port `8000`)
```powershell
# Buat virtual environment Backend & ML (cukup sekali)
python -m venv backend\venv
backend\venv\Scripts\pip.exe install -r backend\requirements.txt

python -m venv ml\venv
ml\venv\Scripts\pip.exe install -r ml\requirements.txt

# Jalankan server FastAPI
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Dokumentasi API interaktif otomatis tersedia di `http://127.0.0.1:8000/docs`.

### 4. Pasang Dependensi & Jalankan Frontend (Port `5173`)
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
Buka browser ke `http://127.0.0.1:5173`.

---

## Akun Demo Bawaan (Hasil Seeder)

| Peran | Username | Password |
|---|---|---|
| Operator Dispendik | `operator` | `operator123` |
| Pimpinan Dispendik | `pimpinan` | `pimpinan123` |

---

## Menjalankan Pengujian Otomatis

```powershell
# Tes Backend (31 tes: unit, integrasi, E2E, keamanan)
cd backend
.\venv\Scripts\python.exe -m pytest tests/ -q

# Tes ML/NLP (22 tes: klasifikasi, entity resolution, duplikasi, prioritas, PII)
cd ..\ml
.\venv\Scripts\python.exe -m pytest tests/ -q

# Build Produksi Frontend
cd ..\frontend
npm run build
```
