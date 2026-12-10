# Backend Requirements Checklist & ML Handover — LENTERA

Dokumen ini merupakan panduan praktis dan daftar periksa (*checklist*) lengkap mengenai **apa saja yang wajib ada di Backend LENTERA** (`backend/`), termasuk seluruh kebutuhan dari hasil audit QA ML/NLP (`ml/qa_report/LENTERA_ML_QA_REPORT.md`) serta cara integrasi dengan modul ML/NLP (`ml/`) yang sudah selesai dibangun dan diuji pada 12.000 data uji.

Dokumen ini melengkapi spesifikasi teknis yang sudah ada:
- `docs/DATA_CONTRACT.md` (Single Source of Truth enum, JSON, state machine)
- `docs/backend/BACKEND_ARCHITECTURE.md`
- `docs/backend/DATABASE_SCHEMA.md`
- `docs/backend/API_SPECIFICATION.md`
- `docs/ml/ML_BLUEPRINT.md`

---

## 1. Fondasi Backend Inti (Wajib Ada di Tahap 1)

| No. | Komponen | Kebutuhan Wajib |
|---:|---|---|
| 1 | **Framework & Konfigurasi** | FastAPI + SQLAlchemy + MySQL 8.0, konfigurasi `.env` (DB URL, CORS, JWT secret, `ML_MODE=stub\|local\|http`, batas upload). |
| 2 | **Skema Database (MySQL)** | 6 tabel inti sesuai `DATABASE_SCHEMA.md`: `schools`, `complaints`, `complaint_histories`, `responsible_units`, `districts`, `model_evaluations`, ditambah tabel `users` (RBAC) dan `categories` (kategori dinamis pimpinan). |
| 3 | **REST API `/api/v1/...`** | CRUD aduan, filter multi-kriteria (kategori, subkategori, prioritas, status, sekolah teridentifikasi/belum, kecamatan, kanal), paginasi server-side (`page`, `limit`), pencarian, ringkasan dashboard, peta agregasi per sekolah/kecamatan, dan detail riwayat. |
| 4 | **Ingesti Lintas 4 Kanal** | Normalizer untuk `WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, dan `Pengaduan Sahabat Dispendik` (hanya `channel`, `reported_at`, `raw_text` yang `NOT NULL`; 7 variabel opsional boleh `NULL`, payload mentah tetap disimpan di `raw_payload` JSON). |
| 5 | **Impor Massal CSV / XLSX** | Auto-detect kolom fleksibel, encoding UTF-8/UTF-8-SIG/Latin-1, validasi batas ukuran (maks 5 MB / 2.000 baris), validasi format tanggal beragam (ISO, `DD/MM/YYYY`, teks Indonesia), serta laporan baris gagal tanpa menggagalkan seluruh batch. |
| 6 | **Transaksi & Error Handling** | Rollback transaksi MySQL otomatis jika penyimpanan gagal; respons error konsisten `{ data: null, meta: ..., error: { code, message } }`. |

---

## 2. Strategi Master Data Sekolah (Offline-First di MySQL + Sync Berkala)

**Keputusan Arsitektur:** Jangan menembak API eksternal sekolah setiap kali ada aduan masuk.

1. **Seeding / Sinkronisasi Berkala:**
   - Ambil data sekolah Kota Surabaya dari sumber resmi (Portal Data Kemendikdasmen / Dapodik / API Sekolah Indonesia) **secara berkala** melalui skrip `scripts/import_schools_kemendikdasmen.py` atau tombol *Sync* admin.
   - Simpan lengkap ke tabel MySQL `schools` (`npsn`, `school_name`, `aliases_json`, `status_sekolah`, `level`, `kabupaten_kota`, `kecamatan`, `kelurahan`, `address`, `lat`, `lng`).
2. **Operasional Harian & Peta (100% Lokal):**
   - Frontend (peta & dropdown sekolah), Backend, dan ML membaca dari database MySQL / cache lokal sehingga tetap berjalan cepat (~2–5 ms) dan tidak ikut tumbang bila API eksternal sedang down atau terkena rate limit.
3. **Sinkronisasi ke Modul ML:**
   - Setiap kali tabel `schools` diperbarui, ekspor ulang `ml/data/schools_surabaya.json` (atau sediakan endpoint sync) lalu panggil `predictor.reload()` agar `entity_matcher.py` langsung mengenali sekolah/alias terbaru.
4. **Aturan Sekolah Fiktif & Tidak Terverifikasi:**
   - Sekolah yang tidak terdaftar di tabel `schools` **tidak boleh** diberi NPSN atau koordinat palsu (`npsn=NULL`, `lat=NULL`, `lng=NULL`) dan **tidak dimasukkan ke marker peta** sebelum diverifikasi operator.

---

## 3. Integrasi dengan Modul ML/NLP (`ml/`) yang Sudah Jadi

Modul ML di folder `ml/` sudah siap dipakai dalam **2 mode** (pilih salah satu di backend):
- **Mode A — Direct Python Import (Disarankan untuk FastAPI):** impor langsung `from ml.src.predictor import LenteraPredictor` (tanpa overhead HTTP tambahan; ~28 ms/aduan in-memory).
- **Mode B — HTTP Microservice:** jalankan `ml/api.py` (mis. port `8001`) lalu backend memanggil `POST /api/v1/ml/predict` dan `POST /api/v1/ml/predict-batch`.

### Field Output ML yang Wajib Disimpan & Diteruskan Backend
Pastikan skema tabel `complaints` (kolom terstruktur atau kolom JSON `ml_metadata_json`) menyimpan seluruh keluaran terbaru dari `LenteraPredictor.predict()`:

| Field dari ML | Fungsi di Backend & Frontend |
|---|---|
| `category`, `subcategory` | Kategori & subkategori utama hasil ML |
| `secondaryCategory`, `secondarySubcategory` | Isu tambahan (bila multi-isu) |
| `detectedCategories` (`string[]`) | **Wajib disimpan penuh** agar aduan dengan 3+ masalah tidak kehilangan isu ke-2/ke-3 |
| `confidenceScore`, `confidenceTier` | Skor keyakinan (`0.00–0.99`) & tier (`Tinggi`/`Sedang`/`Rendah`) |
| `verificationStatus`, `verificationReasons` | Status awal (`Perlu Tinjauan`/`Menunggu Verifikasi`) & daftar alasan human-readable |
| `messageType`, `isSpamOrLowSignal`, `isAppreciation`, `isInformationRequest`, `isUnverifiedAllegation` | Pemisah antara aduan substantif vs spam/uji coba, apresiasi murni, pertanyaan informasi, atau dugaan belum terbukti |
| `schoolName`, `npsn`, `kecamatan`, `kelurahan`, `lat`, `lng`, `objectScope` | Identitas lokasi terverifikasi (atau `null` bila abstain) |
| `ambiguousSchoolCandidates` (`array`) | Daftar kandidat sekolah mirip (mis. `SDN Wonokusumo I–VI`) untuk dipilih operator di UI |
| `multipleSchoolsDetected` (`array`) | Daftar seluruh sekolah bila 1 laporan menyebut 2–3 sekolah sekaligus |
| `districtConflict` (`object\|null`) | Penanda konflik antara kecamatan di teks vs kecamatan di master sekolah |
| `priority`, `priorityScore`, `priorityBreakdown` | Prioritas (`Tinggi`/`Sedang`/`Rendah`), skor, dan rincian urgensi per isu |
| `assignedUnit` | Rekomendasi unit/bidang tujuan (termasuk penanda luar kewenangan wilayah/lintas instansi) |
| `potentialDuplicateOf`, `duplicateSimilarity` | Indikasi laporan ganda (hanya rekomendasi, **bukan** auto-merge) |
| `nlpTrace` | Jejak normalisasi & kata kunci TF-IDF untuk *explainability* operator |

---

## 4. Aturan Bisnis, Human Override & Concurrency (Hasil Audit QA)

Hal-hal berikut **tidak berada di ML** dan **wajib ditegakkan di Backend**:

1. **Human Override & Feedback Loop:**
   - Operator harus bisa mengubah `category`, `subcategory`, `school_npsn` (termasuk memilih dari `ambiguousSchoolCandidates`), `priority`, `assigned_unit`, dan `status`.
   - Setiap override wajib dicatat di `complaint_histories` (`actor_id`, `changed_at`, `field`, `old_value`, `new_value`, `reason`).
   - Saat operator mengoreksi kategori hasil ML, backend meneruskan koreksi tersebut ke `ml/data/feedback_labels.jsonl` (atau `POST /api/v1/ml/feedback`) sebagai bahan *retraining* berkala.
2. **Penanganan Multi-Isu (2–3 Kategori):**
   - Backend menyimpan seluruh `detectedCategories` dan mengizinkan penugasan lintas bidang / catatan koordinasi agar isu tambahan tidak hilang.
3. **Duplikasi Tanpa Penggabungan Paksa (*No Auto-Merge*):**
   - Ketika ML menandai `potentialDuplicateOf`, backend hanya menampilkannya sebagai peringatan (*flag*) untuk ditinjau operator.
   - Laporan **tidak boleh** dihapus atau digabung otomatis; operator yang memutuskan apakah menautkan sebagai duplikat atau memproses terpisah (mis. laporan lama dengan bukti baru tetap diproses).
4. **Concurrency Control (2 Operator Bersamaan):**
   - Terapkan **Optimistic Locking** menggunakan kolom `version` (integer increment) atau `updated_at` pada tabel `complaints`.
   - Jika dua operator membuka dan menyimpan perubahan pada aduan yang sama secara bersamaan, permintaan kedua wajib ditolak dengan HTTP **`409 Conflict`** beserta data terbaru.
5. **Status State Machine & Mandatory Completion Gate:**
   - Alur status resmi: `Belum Ditindaklanjuti` → `Dalam Proses` / `Menunggu Konfirmasi` → `Selesai`.
   - **Larangan:** laporan yang masih berstatus `Perlu Tinjauan` (belum diverifikasi operator) atau belum memiliki `assigned_unit` / catatan tindak lanjut **tidak boleh** langsung diubah ke `Selesai`.
   - Laporan berstatus `Selesai` tidak masuk daftar aktif lagi kecuali dibuka ulang secara eksplisit (`reopen`) oleh operator berwenang dengan alasan tercatat.
6. **Kategori Dinamis oleh Pimpinan:**
   - Sediakan CRUD kategori & subkategori khusus peran `Pimpinan`/`Admin` di MySQL, lalu sinkronkan ke `ml/data/categories_registry.json` dan panggil reload ML.

---

## 5. Keamanan, Privasi PII & Sanitasi (Wajib di Layer Backend)

1. **Autentikasi & Otorisasi Peran (RBAC):**
   - Login berbasis JWT + hashing password (`bcrypt`/`argon2`).
   - Pemisahan hak akses minimal 3 peran: `Operator Bidang`, `Pimpinan`, `Admin`.
   - Operator hanya dapat memodifikasi aduan sesuai kewenangannya; tabel `complaint_histories` bersifat **append-only** (tidak ada endpoint `PUT`/`DELETE` riwayat).
2. **Perlindungan PII (NIK, Nomor HP, Email, Identitas Anak/Guru):**
   - Log aplikasi (`access.log`, `error.log`, audit trail) dan ekspor ringkasan publik **wajib menggunakan teks termasking** (`[SENSOR_NIK]`, `[SENSOR_HP]`, `[SENSOR_EMAIL]`).
   - Data identitas pelapor (`reporter_name`, kontak) dibatasi hanya untuk peran berwenang dan tidak pernah ditampilkan pada respons publik/ringkasan.
3. **Keamanan Input & Ekspor:**
   - Gunakan ORM/parameterized query SQLAlchemy sepenuhnya (anti-SQL Injection).
   - **CSV/XLSX Formula Injection Guard:** saat backend mengekspor laporan ke `.csv`/`.xlsx`, setiap sel teks yang diawali karakter `=`, `+`, `-`, `@`, `\t`, atau `\r` wajib diberi prefix apostrof (`'`) agar tidak dieksekusi oleh Excel.
   - Validasi ketat file upload (ekstensi, MIME type, batas 5 MB, batas 2.000 baris) dan sanitasi tautan mencurigakan.
   - Terapkan **Rate Limiting** per IP/akun untuk mencegah pengiriman spam massal.

---

## 6. Pengujian Integrasi & Performa End-to-End (Setelah Backend Selesai)

Pengujian ML saat ini baru berjalan *in-memory* (`28,34 ms/aduan`). Setelah backend dan MySQL selesai, wajib dilakukan:

1. **Integration Test End-to-End:** Frontend → Backend API → ML Predictor → MySQL → Peta & Tabel.
2. **Uji Ketahanan Kegagalan:** simulasi koneksi MySQL terputus saat penyimpanan (memastikan rollback bersih dan pesan error jelas), simulasi 2 operator mengubah 1 laporan bersamaan (`409 Conflict`), serta uji akses ilegal lintas peran (`403 Forbidden`).
3. **Load Testing (`FIND-010`):** uji beban dengan Locust/k6 untuk mengukur latency HTTP + MySQL + ML pada skenario multi-operator bersamaan dan impor massal 500–1.000 baris CSV.
4. **Validasi Data Nyata (`FIND-001`):** begitu 300–500 aduan nyata anonim dari Dispendik Surabaya tersedia, lakukan evaluasi ulang akurasi, kalibrasi probabilitas (ECE), dan *retraining* model ML.
