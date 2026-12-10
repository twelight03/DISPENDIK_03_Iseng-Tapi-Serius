# ML Pipeline: Spesifikasi NLP, Klasifikasi, & NER LENTERA

Dokumen ini merinci spesifikasi teknis pipeline **Natural Language Processing (NLP)** dan **Machine Learning (ML)** di folder `backend/app/ml/` agar selaras 100% dengan rancangan proposal LENTERA halaman 9 sampai 15.

## 1. Masukan Model dan Privasi

- **Input Teks Utama**: `raw_text` (teks aduan asli pelapor) ditambah sinyal opsional `source_location_text` (khusus untuk ekstraksi entitas lokasi/sekolah, bukan untuk klasifikasi topik utama jika tidak relevan).
- **Atribut yang Dikecualikan**: `reporter_name`, nomor telepon/WA, dan ID tiket **tidak pernah dimasukkan** ke vektor fitur TF-IDF agar model bebas bias identitas dan mematuhi prinsip perlindungan data sensitif.

## 2. Pipeline Preprocessing 6 Tahap (`app/ml/preprocessor.py`)

Setiap teks aduan diproses melalui 6 tahap berurutan (sambil mempertahankan `raw_text` asli di database):

1. **Case Folding**: mengubah seluruh huruf menjadi huruf kecil (`str.lower()`).
2. **Cleaning**: menghapus tanda baca berlebihan, simbol khusus, emoji, URL, dan spasi ganda tanpa menghapus angka jenjang/nomor sekolah (contoh: `SMPN 2`, `kelas 4B` tetap dipertahankan).
3. **Normalisasi Kata**: menyeragamkan kata tidak baku, singkatan, dan istilah lokal Surabaya menggunakan kamus baku (contoh: `gak/ga/nggak -> tidak`, `yg -> yang`, `blm -> belum`, `sby -> surabaya`, `smpn -> smp negeri`, `sdn -> sd negeri`, `bully -> perundungan`, `pungli -> pungutan tidak resmi`).
4. **Tokenisasi**: memecah kalimat menjadi daftar token kata.
5. **Stopword Removal (Penjaga Kata Negasi)**: menghapus kata umum Bahasa Indonesia, tetapi **wajib mempertahankan kata negasi pengubah makna**: `tidak`, `bukan`, `belum`, `tanpa`, `jangan`.
6. **Stemming**: mengubah kata berimbuhan menjadi kata dasar menggunakan **PySastrawi** (`Sastrawi.Stemmer.StemmerFactory`) dengan cache kamus kata agar waktu inferensi tetap cepat (`< 20 ms` per aduan).

Output seluruh tahap disimpan ke `nlpTrace` (`caseFolded`, `normalized`, `tokens`, `stemmed`) untuk ditampilkan pada panel lipat `<details>` di frontend.

## 3. Ekstraksi Fitur & Model Klasifikasi (`app/ml/classifier.py`)

- **Ekstraksi Fitur**: `TfidfVectorizer` (`ngram_range=(1, 2)`, `min_df=1`, `sublinear_tf=True`) untuk menangkap frasa penting seperti `"tidak diperbaiki"`, `"pungutan tidak"`, `"ruang kelas"`, `"perundungan verbal"`.
- **Algoritma Klasifikasi Terkalibrasi**:
  - Model dasar: `LinearSVC(class_weight="balanced", random_state=42)` (memperhatikan ketidakseimbangan jumlah data antarkategori).
  - Pembungkus kalibrasi probabilitas: **`CalibratedClassifierCV(estimator=LinearSVC(...), method="sigmoid", cv=3)`** (Platt scaling) agar keluaran `predict_proba()` menghasilkan estimasi probabilitas terkalibrasi (`0.000` sampai `1.000`), bukan sekadar skor margin mentah.
- **Taksonomi Target**: 9 kategori utama (`Penerimaan Siswa`, `Sarana dan Prasarana`, `Pungutan Pendidikan`, `Tenaga Pendidik`, `Pembelajaran`, `Kekerasan dan Perundungan`, `Bantuan Pendidikan`, `Administrasi Pendidikan`, `Lainnya`). Subkategori ditentukan melalui model lapis kedua atau pencocokan kata kunci spesifik dalam kategori terpilih.
- **Klasifikasi Tingkat Keyakinan (`confidenceTier`)**:
  - **Tinggi (`0.80 - 1.00`)**: diteruskan langsung ke Dashboard & Pemetaan (tetap diaudit sampel berkala).
  - **Sedang (`0.60 - 0.79`)**: ditandai `Menunggu Verifikasi` pada antrean triase operator.
  - **Rendah (`0.00 - 0.59`)**: ditandai `Perlu Tinjauan` dan diprioritaskan di puncak antrean verifikasi operator.

## 4. Ekstraksi Entitas Sekolah & Pencocokan NPSN (`app/ml/entity_matcher.py`)

Menggabungkan pencocokan pola (*rule/NER*) dan pengukuran kemiripan teks (**String Similarity** via `rapidfuzz`):

1. **Ekstraksi Kandidat**: mencari pola NPSN 8 digit, frasa satuan pendidikan (`SDN/SD Negeri/SMPN/SMP Negeri/SMA/SMK ...`), serta nama 31 kecamatan/kelurahan Surabaya dari `raw_text` dan `source_location_text`.
2. **Pencocokan Referensi `schools`**: membandingkan kandidat dengan `school_name` dan `aliases_json` menggunakan `rapidfuzz.fuzz.token_set_ratio`.
   - Skor `>= 0.85`: langsung dikaitkan ke `npsn`, `kecamatan`, `kelurahan`, `lat`, `lng` (`objectScope = "Sekolah Spesifik"`).
   - Skor `0.65 - 0.84`: ditandai kandidat tidak pasti agar diverifikasi operator.
   - Tidak ada kecocokan sekolah: cek apakah teks menyebut wilayah/kecamatan (`Tingkat Wilayah`), kebijakan kota (`Tingkat Kota atau Kebijakan`), instansi (`Instansi atau Layanan`), atau `Belum Teridentifikasi` — tanpa pernah memaksakan `npsn` atau koordinat.

## 5. Deteksi Indikasi Laporan Ganda (`app/services/duplicate_service.py`)

- Membandingkan vektor TF-IDF (`cosine_similarity`) aduan baru terhadap aduan yang masuk dalam 14 hari terakhir.
- Jika `cosine_similarity >= 0.72` pada sekolah (`npsn`) yang sama (atau `>= 0.80` pada kategori & kecamatan yang sama), mengisi `potential_duplicate_of = <id_aduan_terdekat>`.
- **Aturan Mutlak**: Sistem **hanya menandai** untuk ditinjau operator dan **tidak pernah menggabungkan atau menghapus** laporan secara otomatis.

## 6. Pelatihan, Evaluasi, & Penyimpanan Artefak (`scripts/train_model.py`)

1. **Dataset Berlabel Simulasi**: disimpan di `backend/data/training_complaints_simulasi.csv` (minimal 180-270 contoh seimbang di seluruh 9 kategori, berlabel `DATA SIMULASI`).
2. **Pembagian Dataset**: `train_test_split(..., test_size=0.2, stratify=y, random_state=42)` agar distribusi setiap kategori representatif pada data latih dan data uji independen.
3. **Metrik Evaluasi**: menghitung `Macro F1-Score` (fokus utama), `Accuracy`, `Precision (macro)`, `Recall (macro)`, serta `Confusion Matrix` menggunakan `scikit-learn.metrics`.
4. **Keluaran Artefak**:
   - `app/ml/artifacts/lentera_tfidf_svm.joblib` (pipeline terkalibrasi siap inferensi FastAPI).
   - `app/ml/artifacts/evaluation_report.json` + pencatatan otomatis ke tabel `model_evaluations` di MySQL agar tab **Kinerja Model NLP** di frontend menampilkan hasil evaluasi asli dari model terlatih.
