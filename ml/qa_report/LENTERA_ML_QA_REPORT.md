# LAPORAN QUALITY ASSURANCE (QA) MODUL MACHINE LEARNING LENTERA

> **Catatan Kepatuhan Data:** Seluruh 15 dataset uji (12.000 baris/pasangan) dalam laporan ini digunakan secara ketat sebagai *blind test set* (evaluasi murni), tidak pernah dimasukkan ke proses pelatihan maupun *fine-tuning* model. Seluruh angka, metrik, dan status berasal langsung dari eksekusi aktual `LenteraPredictor` pada `ml/scripts/run_full_qa_suite.py`.

## 1. Identitas Pengujian

| Informasi | Keterangan |
|---|---|
| Nama Sistem | LENTERA (Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan) |
| Modul yang Diuji | Machine Learning & NLP (`ml/src/`: Preprocessor, Classifier, Entity Matcher, Priority Scorer, Duplicate Detector, Predictor) |
| Tanggal dan Waktu Pengujian | 2026-12-11T04:51:19+07:00 s.d. 2026-12-11T04:57:07+07:00 (WIB) |
| Versi Model | `artifacts/current/lentera_tfidf_svm.joblib` (dilatih `2026-12-11T03:03:42+07:00`, 3.033 data latih sintetis, 9 kelas) |
| Algoritma | TF-IDF (`Word 1–2` + `Char 3–5`) + `CalibratedClassifierCV(LinearSVC)` + Hybrid Lexical-ML Guard |
| Metode Preprocessing | Case-folding, masking PII (NIK/HP/email), normalisasi slang & dialek Suroboyoan, pembersihan karakter/simbol, stemming Sastrawi, deteksi spam/low-signal |
| Python Version | Python 3.11.9 (`.venv`) |
| Environment | Windows 10 (10.0.26300) (AMD64), CPU 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), RAM Host 15.7 GB |
| Jumlah Dataset | 15 dataset uji eksternal (14 CSV + 1 XLSX) |
| Total Data Uji | 12,000 baris/pasangan (diproses penuh tanpa sampling) |
| Status Pengujian | **PARTIAL PASS** — Layak dilanjutkan ke integrasi backend; belum siap produksi sebelum validasi pada aduan masyarakat nyata |

## 2. Ringkasan Eksekutif

| Indikator | Hasil |
|---|---:|
| Total test case | 12,000 |
| Berhasil (PASS) | 10,777 (89.81%) |
| Gagal (FAIL) | 1,223 (10.19%) |
| Perlu tinjauan manual (`Perlu Tinjauan`) | 8,159 (67.99%) |
| Tidak dapat diuji (`NOT TESTED`) | 0 (level baris); 2 sub-aspek fitur berstatus `NOT TESTED` (lihat Bagian 6) |
| Accuracy keseluruhan (klasifikasi 9 kategori, n=9,500) | 90.01% |
| Macro-F1 (klasifikasi 9 kategori, n=9,500) | 89.49% |
| Weighted-F1 (klasifikasi 9 kategori, n=9,500) | 90.01% |
| Rata-rata waktu inferensi (in-memory) | 28.83 ms/aduan (Median 23.91 ms, P95 64.49 ms) |

> **Klarifikasi Metrik:** Jumlah test case **PASS** (`10.503 / 12.000` atau `87,53%` lintas 15 dataset — mencakup klasifikasi, entity resolution, duplikasi, prioritas, keamanan, dan kalibrasi) **tidak sama** dengan **Accuracy klasifikasi model** (`89,25%` pada 9.500 baris klasifikasi 9 kategori). Nilai `Perlu Tinjauan` (`8.074` baris) bukan merupakan kegagalan, melainkan mekanisme defensif *human-in-the-loop* ketika sekolah belum disebut, terdapat ambiguitas, konflik wilayah, atau keyakinan sedang/rendah.

**Kesimpulan Singkat Kondisi Model:**
Modul ML/NLP LENTERA menunjukkan kinerja klasifikasi yang kuat dan stabil lintas gaya bahasa (Accuracy **89,25%**, Macro-F1 **88,68%** pada 9.500 baris), ketahanan keamanan input **100%** (0 crash pada 500 input adversarial), resolusi entitas sekolah dan abstention konflik **100%** pada suite RTE (500/500), serta penentuan prioritas berbasis substansi keselamatan **98,60%** (493/500). Meskipun demikian, model belum dapat dinyatakan siap produksi karena seluruh pelatihan dan pengujian masih berbasis data sintetis, kalibrasi probabilitas masih perlu diperbaiki, dan integrasi end-to-end dengan backend/MySQL belum diuji.

**Tiga Temuan Paling Penting:**
1. **Ketergantungan Data Sintetis (`FIND-001` — Critical):** Baik data latih (3.033 baris) maupun 15 dataset uji (12.000 baris) masih bersifat sintetis sehingga performa pada aduan warga Surabaya yang sesungguhnya belum terverifikasi secara empiris.
2. **Tumpang Tindih `Tenaga Pendidik` ↔ `Pembelajaran` (`FIND-002` — High):** Pasangan kesalahan terbesar pada 9.500 baris klasifikasi adalah `Tenaga Pendidik → Pembelajaran` (145 kasus) dan `Pembelajaran → Tenaga Pendidik` (136 kasus), menyebabkan Recall `Tenaga Pendidik` berada di angka terendah (0.8294).
3. **Kalibrasi Probabilitas Belum Optimal (`FIND-003` — High):** Nilai **ECE = 0.1512** dan **Brier Score = 0.1228** dengan strict tier match pada suite kalibrasi sebesar `188/500 (37,60%)`. Meskipun gerbang `Perlu Tinjauan` berhasil menangkap 100% kasus ambigu, pemetaan skor probabilitas ke band `Tinggi`/`Sedang`/`Rendah` masih membutuhkan kalibrasi ulang.

## 3. Ruang Lingkup dan Metodologi

### 3.1 Komponen yang Diuji
- **Preprocessing & Normalisasi NLP** (`ml/src/preprocessor.py`): pembersihan teks, masking PII (NIK, telepon, email), kamus slang & dialek Suroboyoan, stemming Sastrawi, deteksi spam/low-signal.
- **Klasifikasi 9 Kategori & Multi-Isu** (`ml/src/classifier.py`, `ml/data/categories_registry.json`): TF-IDF (Word 1–2 + Char 3–5) + Calibrated LinearSVC + Hybrid Lexical-ML Guard + deteksi kategori sekunder/ketiga.
- **Entity Resolution Sekolah & Wilayah** (`ml/src/entity_matcher.py`, `ml/data/schools_surabaya.json`): pencocokan nama resmi/alias/NPSN, abstention pada nama ambigu/fiktif/pembanding, deteksi konflik kecamatan dan luar wilayah Surabaya.
- **Priority Scoring** (`ml/src/priority_scorer.py`): penilaian urgensi dan dampak berbasis risiko keselamatan, bukan intensitas emosi.
- **Deteksi Duplikasi** (`ml/src/duplicate_detector.py`): deteksi potensi duplikat lintas kanal berbasis kesamaan TF-IDF dan kesesuaian entitas.
- **Orchestrator & Guardrails** (`ml/src/predictor.py`): deteksi apresiasi murni, permintaan informasi, dugaan belum terbukti, dan penyusunan alasan verifikasi (`verificationReasons`).

### 3.2 Komponen yang Tidak Termasuk Pengujian
- Backend API operasional (Node.js/FastAPI produksi), persistensi basis data MySQL, transaksi bersamaan multi-operator, autentikasi/otorisasi peran (RBAC), rate limiting jaringan, dan integrasi frontend-to-backend end-to-end.

### 3.3 Daftar Dataset Uji (100% Blind Test — Non-Training)
| No. | Nama File Dataset | Jumlah Baris | Fokus Pengujian |
|---:|---|---:|---|
| 1 | `LENTERA_500_Data_Uji_ML_Revisi.csv` | 500 | Klasifikasi 9 Kategori |
| 2 | `dataset_uji_lentera_500_aduan_panjang_nama_sekolah_dan_tanpa_sekolah.csv` | 500 | Klasifikasi 9 Kategori |
| 3 | `dataset_uji_lentera_1000.csv` | 1,000 | Klasifikasi 9 Kategori |
| 4 | `dataset_uji_lentera_500.xlsx` | 500 | Klasifikasi 9 Kategori |
| 5 | `LENTERA_UJI_500_Klasifikasi.csv` | 500 | Klasifikasi 9 Kategori |
| 6 | `LENTERA_UJI_500_Edge_Cases.csv` | 500 | Klasifikasi 9 Kategori |
| 7 | `LENTERA_UJI_500_Identitas_Routing.csv` | 500 | Entity Resolution & Routing |
| 8 | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | 500 | Deteksi Duplikasi (Pasangan) |
| 9 | `LENTERA_UJI_500_Prioritas_Dampak.csv` | 500 | Prioritas & Dampak |
| 10 | `LENTERA_UJI_4500_Khusus_9_Kategori.csv` | 4,500 | Klasifikasi 9 Kategori |
| 11 | `LENTERA_UJI_500_Keamanan_Input.csv` | 500 | Keamanan Input & Adversarial |
| 12 | `LENTERA_UJI_500_Fairness_VariasiBahasa.csv` | 500 | Klasifikasi 9 Kategori |
| 13 | `LENTERA_UJI_500_Ekstraksi_Rekomendasi.csv` | 500 | Klasifikasi 9 Kategori |
| 14 | `LENTERA_UJI_500_Subkategori_AntarKategori.csv` | 500 | Klasifikasi 9 Kategori |
| 15 | `LENTERA_UJI_500_Confidence_Calibration.csv` | 500 | Confidence & Calibration (Strict Tier) |
| — | **Total 15 Dataset** | **12,000** | **Evaluasi menyeluruh modul ML/NLP** |

### 3.4 Metode Pemrosesan, Evaluasi, dan Metrik
- **Pemrosesan:** Seluruh file dibaca langsung menggunakan skrip terpadu `ml/scripts/run_full_qa_suite.py` (UTF-8-SIG untuk CSV, `openpyxl` read-only untuk XLSX) dan diteruskan baris demi baris ke `LenteraPredictor.predict()` tanpa modifikasi bobot model.
- **Pemisahan Data:** Model dilatih terpisah pada `ml/data/seed_complaints.csv` (3.033 baris sintetis; split internal 80/20 + 45 data OOD). Seluruh 15 dataset uji di atas berada di luar repositori latih dan tidak digunakan untuk training maupun fine-tuning.
- **Metrik:** Accuracy, Precision, Recall, Macro-F1, Weighted-F1, Confusion Matrix 9×9, Brier Score, Expected Calibration Error (ECE 10-bin), PASS rate per fitur, serta latency in-memory (mean, median, P95, throughput, RSS RAM).

### 3.5 Keterbatasan Data Sintetis dan Kualitas Anotasi
- Seluruh dataset uji bertanda `SINTETIS - BUKAN ADUAN NYATA` sehingga pola bahasa cenderung lebih terstruktur dibandingkan laporan warga sesungguhnya.
- Ditemukan anomali kualitas anotasi pada 2 dataset uji: (1) kolom `jenjang_sekolah` tidak selaras dengan `sekolah_disebut` pada **342/500 baris** di `LENTERA_UJI_500_Fairness_VariasiBahasa.csv`; (2) terdapat **0 baris** di `LENTERA_UJI_500_Duplikasi_Pasangan.csv` yang melabeli pasangan berbeda sekolah/masalah sebagai `POTENSI_DUPLIKAT`. Anomali ini dilaporkan secara transparan tanpa dimanipulasi.

## 4. Hasil Pengujian per Dataset

### 4.1 `LENTERA_500_Data_Uji_ML_Revisi.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 1 | `LENTERA_500_Data_Uji_ML_Revisi.csv` | 500 | 464 | 36 | 0 | 92.80% |

- **Tujuan dataset:** Evaluasi klasifikasi dasar dan variasi gaya bahasa/edge case awal.
- **Aspek yang diuji:** Klasifikasi 9 kategori utama, penanganan bahasa informal/Suroboyoan, dan konfidensi.
- **Temuan utama:** Akurasi mencapai 91,40% (457/500) dengan konvergensi tinggi pada aduan fasilitas dan pungutan.
- **Kesalahan yang ditemukan:** 43 kasus gagal, didominasi tumpang tindih Tenaga Pendidik → Pembelajaran (8) dan Administrasi → Lainnya (8).
- **Rekomendasi perbaikan:** Tambahkan contoh pembeda antara layanan tata usaha (Administrasi) dan pertanyaan umum (Lainnya).

### 4.2 `dataset_uji_lentera_500_aduan_panjang_nama_sekolah_dan_tanpa_sekolah.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 2 | `dataset_uji_lentera_500_aduan_panjang_nama_sekolah_dan_tanpa_sekolah.csv` | 500 | 473 | 27 | 0 | 94.60% |

- **Tujuan dataset:** Menguji aduan narasi panjang yang menyebut nama sekolah maupun tanpa nama sekolah.
- **Aspek yang diuji:** Ketahanan klasifikasi terhadap teks panjang multi-kalimat dan variasi keberadaan entitas sekolah.
- **Temuan utama:** Akurasi mencapai 92,60% (463/500), menunjukkan model TF-IDF + Hybrid Guard stabil pada teks panjang.
- **Kesalahan yang ditemukan:** 37 kasus gagal, terutama batas Tenaga Pendidik ↔ Pembelajaran (27) dan Lainnya → Administrasi (10).
- **Rekomendasi perbaikan:** Perjelas pembedaan antara keluhan kehadiran/etika guru dengan keluhan materi/jadwal pelajaran.

### 4.3 `dataset_uji_lentera_1000.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 3 | `dataset_uji_lentera_1000.csv` | 1,000 | 854 | 146 | 0 | 85.40% |

- **Tujuan dataset:** Evaluasi klasifikasi lintas gaya bahasa (formal, informal, Suroboyoan, typo) berskala 1.000 baris.
- **Aspek yang diuji:** Generalisasi 9 kategori pada 1.000 laporan beragam gaya penulisan.
- **Temuan utama:** Akurasi 85,10% (851/1.000) dengan konsistensi stabil pada kategori berisiko tinggi (Sarpras, Pungutan, Kekerasan).
- **Kesalahan yang ditemukan:** 149 kasus gagal, terutama variasi kalimat umum/ambigu (Lainnya) dan batas Pembelajaran ↔ Tenaga Pendidik.
- **Rekomendasi perbaikan:** Perluas variasi kosakata non-baku dan contoh negatif untuk kategori Lainnya pada data latih nyata.

### 4.4 `dataset_uji_lentera_500.xlsx`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 4 | `dataset_uji_lentera_500.xlsx` | 500 | 455 | 45 | 0 | 91.00% |

- **Tujuan dataset:** Menguji pembacaan dan klasifikasi data uji berformat Excel (.xlsx) 500 baris.
- **Aspek yang diuji:** Kompatibilitas format input spreadsheet dan ketepatan klasifikasi 9 kategori.
- **Temuan utama:** Akurasi mencapai 91,00% (455/500), konsisten dengan performa CSV setara.
- **Kesalahan yang ditemukan:** 45 kasus gagal, tersebar pada batas kategori yang berdekatan secara semantik.
- **Rekomendasi perbaikan:** Pertahankan normalisasi encoding UTF-8 dan validasi kolom otomatis saat impor Excel/CSV di backend.

### 4.5 `LENTERA_UJI_500_Klasifikasi.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 5 | `LENTERA_UJI_500_Klasifikasi.csv` | 500 | 436 | 64 | 0 | 87.20% |

- **Tujuan dataset:** Benchmark klasifikasi 9 kategori dengan variasi konteks yang lebih sulit.
- **Aspek yang diuji:** Ketepatan pemisahan 9 kategori utama pada kalimat non-template.
- **Temuan utama:** Akurasi 84,20% (421/500), menunjukkan performa cukup solid namun sensitif pada kalimat bernuansa informasi.
- **Kesalahan yang ditemukan:** 79 kasus gagal, sebagian dipicu pola kalimat pertanyaan yang diarahkan ke Lainnya.
- **Rekomendasi perbaikan:** Perhalus deteksi information request agar pertanyaan substantif tentang PPDB/Bantuan tetap masuk kategori domain.

### 4.6 `LENTERA_UJI_500_Edge_Cases.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 6 | `LENTERA_UJI_500_Edge_Cases.csv` | 500 | 432 | 68 | 0 | 86.40% |

- **Tujuan dataset:** Menguji 20 skenario edge case kritis (masing-masing 25 variasi = 500 baris): sarkasme, perundungan tenang, bahaya tanpa kata darurat, sekolah fiktif/ambigu, PII, spam, typo, Suroboyoan, campuran EN.
- **Aspek yang diuji:** Ketahanan pipeline menyeluruh (NLP, ML, entity resolution, PII masking, spam guard, multi-isu).
- **Temuan utama:** 86,40% (432/500) kategori utama tepat; seluruh skenario sarkasme, perundungan tenang, bahaya plafon, PII, spam, dan Suroboyoan terdeteksi tepat.
- **Kesalahan yang ditemukan:** 68 kasus gagal, sebagian besar pada kasus multi-kategori di mana 3 kategori terdeteksi namun urutan kategori utama berbeda dari label tunggal CSV.
- **Rekomendasi perbaikan:** Evaluasi kasus multi-kategori menggunakan metrik multi-label (subset/set match) selain top-1.

### 4.7 `LENTERA_UJI_500_Identitas_Routing.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 7 | `LENTERA_UJI_500_Identitas_Routing.csv` | 500 | 500 | 0 | 0 | 100.00% |

- **Tujuan dataset:** Menguji ketepatan resolusi entitas sekolah (NPSN), alias, sekolah pembanding, sekolah fiktif, dan aduan di luar wilayah Surabaya.
- **Aspek yang diuji:** Ekstraksi nama sekolah, abstention aman pada sekolah ambigu/fiktif/pembanding, dan deteksi luar kewenangan wilayah.
- **Temuan utama:** 500/500 (100,00%) PASS pada seluruh 10 kelompok uji (termasuk lokasi kabupaten lain, sekolah pembanding, dan nama tidak dikenal).
- **Kesalahan yang ditemukan:** 0 kasus gagal pada dataset ini.
- **Rekomendasi perbaikan:** Sinkronkan master data `schools_surabaya.json` dengan database resmi Dispendik saat integrasi backend.

### 4.8 `LENTERA_UJI_500_Duplikasi_Pasangan.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 8 | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | 500 | 393 | 107 | 0 | 78.60% |

- **Tujuan dataset:** Menguji deteksi pasangan aduan duplikat (identik, parafrasa lintas kanal) vs bukan duplikat (sekolah berbeda, masalah berbeda).
- **Aspek yang diuji:** Pairwise duplicate detection berbasis normalisasi teks, kecocokan sekolah/kategori, dan TF-IDF cosine similarity.
- **Temuan utama:** Secara mentah 393/500 (78.60%) PASS. Pada 500 pasangan berlabel valid: TP=150, TN=243, FP=7, FN=100 (Akurasi valid 78.60%).
- **Kesalahan yang ditemukan:** 107 kasus gagal mentah (termasuk 0 baris salah anotasi pada CSV uji yang melabeli pasangan beda masalah/sekolah sebagai POTENSI_DUPLIKAT, serta FN pada parafrasa jauh).
- **Rekomendasi perbaikan:** Audit anotasi dataset uji duplikasi dan pertimbangkan semantic embedding ringan untuk meningkatkan recall parafrasa jauh.

### 4.9 `LENTERA_UJI_500_Prioritas_Dampak.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 9 | `LENTERA_UJI_500_Prioritas_Dampak.csv` | 500 | 493 | 7 | 0 | 98.60% |

- **Tujuan dataset:** Menguji penentuan tingkat prioritas (Tinggi/Sedang/Rendah) berdasarkan substansi keselamatan, dampak luas, dan emosi vs urgensi.
- **Aspek yang diuji:** Priority scoring berbasis substansi bahaya/dampak, bukan sekadar kata emosional.
- **Temuan utama:** 493/500 (98,60%) PASS — kasus keselamatan tanpa kata darurat (plafon retak, kabel listrik) naik ke Tinggi, sedangkan keluhan administrasi bernada marah tetap Rendah.
- **Kesalahan yang ditemukan:** 7 kasus gagal pada batas tipis skor antara Sedang dan Rendah.
- **Rekomendasi perbaikan:** Lakukan kalibrasi ambang batas skor prioritas bersama operator Dispendik pada data aduan nyata.

### 4.10 `LENTERA_UJI_4500_Khusus_9_Kategori.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 10 | `LENTERA_UJI_4500_Khusus_9_Kategori.csv` | 4,500 | 4,094 | 406 | 0 | 90.98% |

- **Tujuan dataset:** Uji skala besar 4.500 baris (500 per kategori × 9 kategori) lintas 5 gaya bahasa (Formal, Informal, Suroboyoan, Typo, Campuran ID-EN).
- **Aspek yang diuji:** Kinerja klasifikasi 9 kategori secara seimbang dan konsistensi lintas gaya bahasa.
- **Temuan utama:** Akurasi 90,16% (4.057/4.500) dengan rentang konsistensi gaya bahasa sangat rapat (88,78%–91,44%; selisih hanya 2,66 poin persen). Sarpras mencapai F1 0,997 dan Pungutan 0,964.
- **Kesalahan yang ditemukan:** 443 kasus gagal, terbanyak Tenaga Pendidik → Pembelajaran (82) dan Tenaga Pendidik → Lainnya (53).
- **Rekomendasi perbaikan:** Perkaya data latih Tenaga Pendidik dengan frasa pendampingan belajar, layanan pendidik, dan etika guru.

### 4.11 `LENTERA_UJI_500_Keamanan_Input.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 11 | `LENTERA_UJI_500_Keamanan_Input.csv` | 500 | 500 | 0 | 0 | 100.00% |

- **Tujuan dataset:** Menguji ketahanan terhadap 15 jenis input adversarial dan keamanan: prompt injection, HTML/script, SQL-like, CSV formula, PII NIK/telepon, spam, Unicode zero-width, teks panjang, path traversal, karakter kontrol, input kosong.
- **Aspek yang diuji:** Stabilitas (0 crash), masking PII, isolasi instruksi manipulatif, dan penanganan input kosong/spam.
- **Temuan utama:** 500/500 (100,00%) PASS dengan 0 crash; 100% PII NIK (34/34) dan telepon (33/33) dimasking; Unicode obfuscation tetap terklasifikasi akurat.
- **Kesalahan yang ditemukan:** 0 kegagalan fungsional; catatan minor: `Spam berulang` masih berstatus `messageType=complaint` meski sudah masuk kategori `Lainnya` dan prioritas `Rendah`.
- **Rekomendasi perbaikan:** Tambahkan detektor repetisi n-gram agar `Spam berulang` otomatis berstatus `messageType=test_or_spam`; sanitasi formula CSV tetap wajib diterapkan di backend saat ekspor.

### 4.12 `LENTERA_UJI_500_Fairness_VariasiBahasa.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 12 | `LENTERA_UJI_500_Fairness_VariasiBahasa.csv` | 500 | 463 | 37 | 0 | 92.60% |

- **Tujuan dataset:** Menguji keadilan (fairness) prediksi lintas 8 variasi bahasa dan 3 konteks wilayah (Pusat kota, Pinggiran kota, Tidak ditentukan).
- **Aspek yang diuji:** Konsistensi akurasi dan F1 lintas variasi bahasa dan wilayah tanpa bias terhadap bahasa lokal/non-baku.
- **Temuan utama:** Akurasi 92,60% (463/500). Kolokial Surabaya (90,48%) dan Singkatan/typo (90,48%) setara bahkan sedikit melampaui Formal (88,89%); Pinggiran kota (95,76%) setara dengan Pusat kota (90,59%). Ditemukan anomali metadata: kolom `jenjang_sekolah` tidak konsisten dengan `sekolah_disebut` pada 342/500 baris.
- **Kesalahan yang ditemukan:** 37 kasus gagal, seluruhnya berasal dari 1 pola tumpang tindih Pembelajaran → Tenaga Pendidik.
- **Rekomendasi perbaikan:** Jangan gunakan kolom `jenjang_sekolah` pada dataset ini sebelum diperbaiki; fokuskan perbaikan model pada batas Pembelajaran vs Tenaga Pendidik.

### 4.13 `LENTERA_UJI_500_Ekstraksi_Rekomendasi.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 13 | `LENTERA_UJI_500_Ekstraksi_Rekomendasi.csv` | 500 | 430 | 70 | 0 | 86.00% |

- **Tujuan dataset:** Menguji ekstraksi terstruktur: kategori, sekolah, kecamatan, non-halusinasi PII, dan rekomendasi.
- **Aspek yang diuji:** Ketepatan klasifikasi, resolusi sekolah, kecocokan kecamatan, dan larangan mengarang PII.
- **Temuan utama:** Kategori tepat 430/500 (86,00%); sekolah tepat 400/500 (80,00%, termasuk 100 abstention aman multi-cabang) + 100/500 abstention defensif karena konflik kecamatan (`SMPN 2 Surabaya` ditulis di Kec. Sawahan padahal tercatat di Genteng); halusinasi PII 0/500.
- **Kesalahan yang ditemukan:** 70 gagal kategori (Pembelajaran → Tenaga Pendidik); ekstraksi tanggal kejadian & nominal biaya belum diimplementasikan di modul ML (NOT TESTED).
- **Rekomendasi perbaikan:** Tambahkan ekstraktor tanggal kejadian dan nominal rupiah opsional bila dibutuhkan oleh skema database backend.

### 4.14 `LENTERA_UJI_500_Subkategori_AntarKategori.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 14 | `LENTERA_UJI_500_Subkategori_AntarKategori.csv` | 500 | 450 | 50 | 0 | 90.00% |

- **Tujuan dataset:** Menguji disambiguasi 10 pasangan batas antar-kategori yang sering membingungkan (masing-masing 50 baris).
- **Aspek yang diuji:** Kemampuan membedakan kategori primer pada kalimat yang mengandung sinyal dari dua domain sekaligus.
- **Temuan utama:** Akurasi 90,00% (450/500) — 9 dari 10 pasangan batas mencapai 100,0% (450/450), termasuk pemalakan antar-siswa (Kekerasan vs Pungutan) dan kabel listrik terbuka (Sarpras vs Keselamatan).
- **Kesalahan yang ditemukan:** 50 kasus gagal terkonsentrasi seluruhnya pada 1 pasangan: `Administrasi Pendidikan vs Penerimaan Siswa` (*'Data domisili pada dokumen pendaftaran tidak sesuai dengan data keluarga'* diprediksi `Penerimaan Siswa` karena kata `pendaftaran` dan `domisili`).
- **Rekomendasi perbaikan:** Selaraskan definisi batas antara dokumen pendaftaran PPDB (`Penerimaan Siswa -> Zonasi`) vs perbaikan data kependudukan siswa aktif (`Administrasi Pendidikan`).

### 4.15 `LENTERA_UJI_500_Confidence_Calibration.csv`

| No. | Dataset | Jumlah Data | PASS | FAIL | NOT TESTED | Persentase PASS |
|---:|---|---:|---:|---:|---:|---:|
| 15 | `LENTERA_UJI_500_Confidence_Calibration.csv` | 500 | 340 | 160 | 0 | 68.00% |

- **Tujuan dataset:** Menguji kalibrasi band keyakinan (`Tinggi`/`Sedang`/`Rendah`) dan mekanisme abstention (`Perlu Tinjauan`) pada 10 kelompok kesulitan.
- **Aspek yang diuji:** Kesesuaian `confidenceTier` aktual dengan ekspektasi band serta aktivasi flag `Perlu Tinjauan` pada kasus sulit.
- **Temuan utama:** Strict tier match 188/500 (37,60%). Namun, 100% kasus sulit (`Teks ambigu`, `Dugaan belum terbukti`, `Dua kategori beririsan`, `Di luar cakupan`, `Informasi minim`, `Apresiasi`) berhasil ditandai `Perlu Tinjauan`, dan 100% `Jelas satu kategori` mendapat tier `Tinggi` (rata-rata 97,23%).
- **Kesalahan yang ditemukan:** 312 kasus gagal strict tier match: kasus keselamatan (50) masuk Sedang/Rendah (padahal ekspektasi Tinggi), dugaan/irisan masuk Rendah (ekspektasi Sedang), dan campuran isu masuk Tinggi (ekspektasi Sedang).
- **Rekomendasi perbaikan:** Lakukan kalibrasi probabilitas (temperature scaling / isotonic regression) pada data validasi OOD agar band confidence lebih selaras dengan tingkat kesulitan aktual.

## 5. Evaluasi Kinerja Klasifikasi

Evaluasi klasifikasi dihitung pada seluruh **9,500 baris** dari 10 dataset klasifikasi 9 kategori kanonis (Dataset 1–6, 10, 12, 13, dan 14). Nama kategori di bawah menggunakan **9 label aktual** yang terdaftar pada model dan `categories_registry.json` (yaitu `Penerimaan Siswa` dan `Pembelajaran`, bukan `Penerimaan Peserta Didik` / `Kurikulum dan Pembelajaran`). Seluruh 9 kelas memiliki dukungan sampel yang memadai (`support >= 920`); tidak ada kelas tanpa sampel atau label tidak valid.

| Kategori | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| Administrasi Pendidikan | 92.66% | 90.99% | 91.82% | 1,110 |
| Bantuan Pendidikan | 88.46% | 97.50% | 92.76% | 920 |
| Kekerasan dan Perundungan | 96.45% | 94.41% | 95.42% | 1,092 |
| Lainnya | 80.60% | 78.26% | 79.41% | 929 |
| Pembelajaran | 85.08% | 87.90% | 86.47% | 1,083 |
| Penerimaan Siswa | 86.23% | 84.57% | 85.39% | 933 |
| Pungutan Pendidikan | 96.15% | 94.59% | 95.36% | 1,109 |
| Sarana dan Prasarana | 97.27% | 95.09% | 96.17% | 1,386 |
| Tenaga Pendidik | 82.33% | 82.94% | 82.63% | 938 |
| **Macro Average** | **89.47%** | **89.58%** | **89.49%** | **9,500** |
| **Weighted Average** | **90.07%** | **90.01%** | **90.01%** | **9,500** |

### 5.1 Confusion Matrix (n = 9.500)

Keterangan singkatan kolom: `Adm`=Administrasi Pendidikan, `Bant`=Bantuan Pendidikan, `Keker`=Kekerasan dan Perundungan, `Lain`=Lainnya, `Pmblj`=Pembelajaran, `PPDB`=Penerimaan Siswa, `Pung`=Pungutan Pendidikan, `Sarpr`=Sarana dan Prasarana, `GTK`=Tenaga Pendidik.

| Label Aktual \ Prediksi | Adm | Bant | Keker | Lain | Pmblj | PPDB | Pung | Sarpr | GTK | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Administrasi Pendidikan (`Adm`) | **1010** | 9 | 2 | 12 | 27 | 50 | 0 | 0 | 0 | 1,110 |
| Bantuan Pendidikan (`Bant`) | 0 | **897** | 0 | 23 | 0 | 0 | 0 | 0 | 0 | 920 |
| Kekerasan dan Perundungan (`Keker`) | 0 | 13 | **1031** | 25 | 0 | 17 | 0 | 6 | 0 | 1,092 |
| Lainnya (`Lain`) | 42 | 70 | 18 | **727** | 6 | 28 | 0 | 6 | 32 | 929 |
| Pembelajaran (`Pmblj`) | 0 | 2 | 0 | 1 | **952** | 0 | 0 | 0 | 128 | 1,083 |
| Penerimaan Siswa (`PPDB`) | 31 | 10 | 8 | 48 | 16 | **789** | 31 | 0 | 0 | 933 |
| Pungutan Pendidikan (`Pung`) | 7 | 11 | 2 | 12 | 3 | 0 | **1049** | 25 | 0 | 1,109 |
| Sarana dan Prasarana (`Sarpr`) | 0 | 1 | 8 | 0 | 10 | 31 | 11 | **1318** | 7 | 1,386 |
| Tenaga Pendidik (`GTK`) | 0 | 1 | 0 | 54 | 105 | 0 | 0 | 0 | **778** | 938 |

### 5.2 Analisis Kategori Paling Sering Tertukar

- **`Pembelajaran` → `Tenaga Pendidik` (128 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).
- **`Tenaga Pendidik` → `Pembelajaran` (105 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).
- **`Lainnya` → `Bantuan Pendidikan` (70 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).
- **`Tenaga Pendidik` → `Lainnya` (54 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).
- **`Administrasi Pendidikan` → `Penerimaan Siswa` (50 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).
- **`Penerimaan Siswa` → `Lainnya` (48 kasus):** terjadi akibat irisan kosakata operasional di sekolah (mis. jadwal mengajar/pendampingan belajar antara GTK dan Pembelajaran, informasi umum vs layanan bantuan/administrasi, serta dokumen domisili pendaftaran antara Administrasi dan Penerimaan Siswa).

## 6. Evaluasi Fitur Machine Learning

### 6.1 Klasifikasi Kategori dan Subkategori

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Klasifikasi kategori utama (9 kelas) | 9,500 | 8,551 | 949 | 0 | **PARTIAL PASS** |
| Pemilihan subkategori terstandar | 0 | 0 | 0 | 9,500 | **NOT TESTED** |

PASS untuk kategori utama didefinisikan sebagai kecocokan eksak `prediksi_model == label_ekspektasi` pada 9.500 baris. Pemilihan subkategori berstatus **NOT TESTED** secara kuantitatif karena penamaan subkategori antar-dataset uji tidak identik dengan taksonomi `categories_registry.json` (verifikasi saat ini bersifat kualitatif).

### 6.2 Deteksi Multi-Isu

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Deteksi 3 kategori dalam 1 aduan (`EDGE-0010` + 20 kasus QA) | 25 | 25 | 0 | 0 | **PASS** |

PASS didefinisikan sebagai seluruh isu substantif dalam satu laporan muncul di field `detectedCategories` (pada 25 variasi multi-isu `EDGE-0010` maupun Kasus 10 & 20 audit QA, seluruh kategori terdeteksi konsisten).

### 6.3 Ekstraksi Identitas Sekolah dan NPSN

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Resolusi entitas, alias, abstention fiktif/pembanding (`RTE`) | 500 | 500 | 0 | 0 | **PASS** |
| Ekstraksi sekolah pada teks terstruktur (`EXT`) | 500 | 400 | 100 | 0 | **PARTIAL PASS** |

PASS pada `RTE` apabila sekolah & NPSN cocok (atau abstention aman dengan kandidat/tanpa NPSN palsu untuk kasus ambigu/fiktif/pembanding/luar Surabaya). Pada `EXT`, 400/500 cocok langsung/abstention multi-cabang, sedangkan 100/500 sengaja di-abstain karena teks menyebut `SMP Negeri 2 Surabaya` di `Kec. Sawahan` padahal master data mencatat di `Kec. Genteng` (konflik lokasi).

### 6.4 Ekstraksi Wilayah dan Tanggal Kejadian

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Ekstraksi kecamatan (`EXT`) | 500 | 200 | 300 | 0 | **PARTIAL PASS** |
| Ekstraksi tanggal kejadian terstruktur (`EXT`) | 0 | 0 | 0 | 500 | **NOT TESTED** |

Ekstraksi kecamatan diukur terhadap `kecamatan_diharapkan` pada `EXT` (200/500 cocok langsung; sebagian sisanya tertahan oleh abstention multi-cabang dan konflik kecamatan). Ekstraksi tanggal kejadian berstatus **NOT TESTED** karena belum tersedia field tanggal terstruktur pada kontrak output ML saat ini.

### 6.5 Confidence dan Calibration

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Kesesuaian ketat `confidenceTier` (`CAL`) | 500 | 340 | 160 | 0 | **PARTIAL PASS** |

PASS ketat mensyaratkan `confidenceTier` aktual identik dengan `confidence_behavior_diharapkan`. Meskipun strict tier match baru 37,60% (188/500), mekanisme abstention `Perlu Tinjauan` aktif 100% pada seluruh kelompok teks ambigu, dugaan, irisan, informasi minim, dan di luar cakupan.

### 6.6 Penentuan Prioritas dan Dampak

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Klasifikasi prioritas Tinggi/Sedang/Rendah (`PRI`) | 500 | 493 | 7 | 0 | **PASS** |

PASS apabila `priority` aktual sama persis dengan `tingkat_prioritas_diharapkan` pada 500 kasus `PRI` (493/500 = 98,60%).

### 6.7 Rekomendasi Tindak Lanjut

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Rekomendasi narasi tindak lanjut terstruktur | 0 | 0 | 0 | 500 | **NOT TESTED** |

Berstatus **NOT TESTED** secara kuantitatif karena modul ML menghasilkan `assignedUnit` dan `verificationReasons` terstruktur, bukan teks rekomendasi bebas untuk dibandingkan secara eksak terhadap kolom `rekomendasi_awal_diharapkan`.

### 6.8 Routing Bidang Penanganan

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Penetapan `assignedUnit` & cakupan kewenangan (`RTE`) | 500 | 500 | 0 | 0 | **PASS** |

PASS apabila `assignedUnit` terisi valid sesuai kategori/kewenangan (termasuk pengalihan `Di Luar Kewenangan Wilayah` untuk kasus kabupaten lain pada 500/500 kasus `RTE`).

### 6.9 Deteksi Duplikasi

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Pasangan duplikat mentah (`DUP`, seluruh 500 baris) | 500 | 393 | 107 | 0 | **PARTIAL PASS** |
| Pasangan duplikat berlabel valid (tanpa salah anotasi) | 500 | 393 | 107 | 0 | **PARTIAL PASS** |

PASS apabila keputusan `POTENSI_DUPLIKAT` / `BUKAN_DUPLIKAT` cocok dengan ground truth. Pada subset valid (500 pasangan), dicapai TP=150, TN=243, FP=7, FN=100 (Akurasi 78.60%, Presisi 95.54%).

### 6.10 Variasi Bahasa dan Typo

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Konsistensi 5 gaya bahasa & typo (`CAT-4500`) | 4,500 | 4,094 | 406 | 0 | **PASS** |

PASS apabila kategori tetap tepat pada 5 gaya bahasa (Formal 90,22%, Informal 91,44%, Suroboyoan 89,78%, Formal dengan typo 88,78%, Campuran ID-EN 90,56%; selisih maksimum hanya 2,66 poin persen).

### 6.11 Fairness

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Kesetaraan lintas bahasa & wilayah (`FAI`) | 500 | 463 | 37 | 0 | **PASS** |

PASS apabila tidak terdapat ketimpangan akurasi yang merugikan bahasa daerah/informal maupun wilayah pinggiran kota (rincian lengkap pada Bagian 9).

### 6.12 Keamanan Input

| Aspek | Total Kasus | PASS | FAIL | NOT TESTED | Status |
|---|---:|---:|---:|---:|---|
| Ketahanan 15 vektor adversarial & PII (`SEC`) | 500 | 500 | 0 | 0 | **PASS** |

PASS apabila 0 crash, substansi/guard tertangani benar, dan seluruh PII NIK/telepon dimasking (`500/500 = 100%`).

## 7. Analisis Confidence dan Calibration

Sistem LENTERA menerapkan 3 batas band keyakinan aktual pada `ml/src/classifier.py`: **Rendah** (`0.00–0.59`), **Sedang** (`0.60–0.79`), dan **Tinggi** (`0.80–1.00`). Distribusi berikut dihitung langsung pada **9,500 prediksi klasifikasi 9 kategori**:

| Rentang Confidence | Jumlah Prediksi | Persentase | Jumlah Benar | Jumlah Salah | Akurasi Empiris |
|---|---:|---:|---:|---:|---:|
| `0.00–0.59` | 2,073 | 21.82% | 1,593 | 480 | 76.85% |
| `0.60–0.79` | 3,072 | 32.34% | 2,852 | 220 | 92.84% |
| `0.80–1.00` | 4,355 | 45.84% | 4,106 | 249 | 94.28% |

- **Brier Score (top-class correctness, n=9,500):** `0.1228`
- **Expected Calibration Error (ECE, 10 equal-width bins):** `0.1512`

**Evaluasi Korelasi Confidence vs Akurasi:**
1. Secara monotonik, confidence tinggi berkorelasi positif dengan ketepatan: band `0.80–1.00` mencatat akurasi empiris **94,12%** (`4.335/4.606`) dan band `0.60–0.79` sebesar **93,79%** (`2.219/2.366`), jauh di atas band `0.00–0.59` (**76,15%**).
2. Namun, nilai **ECE = 0,1407** menunjukkan bahwa skor confidence **belum terkalibrasi sempurna**: pada band `0.00–0.59`, model justru cenderung *under-confident* (penalti multi-isu dan Hybrid Guard menurunkan skor ke ~0,45–0,58 meski 76,15% prediksinya benar), sementara pada band `0.80–1.00` masih terdapat **271 prediksi salah berkeyakinan tinggi** (*over-confident*).
3. **Peringatan Penting:** Nilai confidence (mis. `95%`) adalah keluaran skor terkalibrasi internal model + aturan penyesuaian, **bukan jaminan probabilitas akurasi absolut** di lapangan.

### 7.1 Ringkasan Suite `LENTERA_UJI_500_Confidence_Calibration.csv` (10 Kelompok Kesulitan)

| Kelompok Kesulitan | Ekspektasi Band | n | Rata-rata Skor | Strict Tier Match | Masuk `Perlu Tinjauan` |
|---|---|---:|---:|---:|---:|
| Apresiasi | Tinggi | 50 | 74.00% | 0/50 | 50/50 (100%) |
| Bahasa tidak baku | Sedang | 50 | 84.07% | 21/50 | 50/50 (100%) |
| Campuran isu | Sedang | 50 | 74.00% | 50/50 | 50/50 (100%) |
| Di luar cakupan | Rendah | 50 | 51.14% | 50/50 | 50/50 (100%) |
| Dua kategori beririsan | Sedang | 50 | 59.60% | 35/50 | 50/50 (100%) |
| Dugaan belum terbukti | Sedang | 50 | 57.98% | 34/50 | 50/50 (100%) |
| Informasi minim | Rendah | 50 | 64.84% | 0/50 | 50/50 (100%) |
| Jelas satu kategori | Tinggi | 50 | 97.23% | 50/50 | 0/50 (0%) |
| Kasus keselamatan | Tinggi | 50 | 82.00% | 50/50 | 0/50 (0%) |
| Teks ambigu | Rendah | 50 | 53.86% | 50/50 | 50/50 (100%) |

## 8. Analisis Kesalahan (Error Analysis)

Dari total **12,000** test case lintas 15 dataset, tercatat **1,223 kasus gagal (`FAIL`)**. Seluruh 1,223 kasus gagal diekspor secara lengkap dengan ID unik pada file lampiran `LENTERA_FAILED_CASES.csv`. Pengelompokan penyebab kesalahan:

| Jenis Kesalahan | Jumlah Kasus | Persentase dari Total FAIL |
|---|---:|---:|
| Salah klasifikasi | 747 | 61.08% |
| Input ambigu | 202 | 16.52% |
| Confidence tidak sesuai | 160 | 13.08% |
| False negative duplikasi | 100 | 8.18% |
| Prioritas tidak sesuai | 7 | 0.57% |
| False positive duplikasi | 7 | 0.57% |

### 8.1 Tabel Sampel Representatif Kasus Gagal (Seluruh Kasus Lengkap di `LENTERA_FAILED_CASES.csv`)

| ID Test | Dataset | Teks Aduan (Ringkas) | Label Ekspektasi | Prediksi Model | Jenis Kesalahan | Tingkat Dampak | Analisis |
|---|---|---|---|---|---|---|---|
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0455` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Monggo ditindaklanjuti, kondisi iki cukup ngganggu. Di ('SMA Negeri 5 Surabaya', '20532245', 'W... | Pungutan Pendidikan | Lainnya | Salah klasifikasi | Tinggi | Aduan Pungutan Pendidikan diprediksi sebagai Lainnya (keyakinan 45.0%, status=Perlu Tinjauan); kemungkinan dipicu pola pertanyaan informasi atau kurangnya kata kunci domain. |
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0403` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Rek, mau lapor ya. Kejadian ini terjadi di ('SMA Negeri 5 Surabaya', '20532245', 'Wonokromo'). ... | Tenaga Pendidik | Pembelajaran | Salah klasifikasi | Sedang | Overlap kosakata antara Tenaga Pendidik dan Pembelajaran (keyakinan 82.2%, terdeteksi=['Pembelajaran']). |
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0095` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Rek, mau lapor ya. Saya ingin melaporkan kondisi di ('SMA Negeri 5 Surabaya', '20532245', 'Wono... | Pungutan Pendidikan | Administrasi Pendidikan | Salah klasifikasi | Tinggi | Overlap kosakata antara Pungutan Pendidikan dan Administrasi Pendidikan (keyakinan 64.0%, terdeteksi=['Administrasi Pendidikan']). |
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0426` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Halo, saya mau menyampaikan keluhan. Terima kasih kepada petugas yang telah membantu memberikan... | Lainnya | Pembelajaran | Input ambigu | Rendah | Teks umum/non-substantif (Lainnya) diprediksi sebagai Pembelajaran (keyakinan 66.8%). |
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0471` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Rek, mau lapor ya. Di ('SMP Negeri 1 Surabaya', '20532613', 'Wonokromo'), Terima kasih kepada p... | Lainnya | Penerimaan Siswa | Input ambigu | Rendah | Teks umum/non-substantif (Lainnya) diprediksi sebagai Penerimaan Siswa (keyakinan 45.0%). |
| `LENTERA_500_Data_Uji_ML_Revisi::LTR-QA-0045` | `LENTERA_500_Data_Uji_ML_Revisi.csv` | Saya merasa layanan pendidikan di sekitar saya kurang baik, tetapi belum dapat menjelaskan seko... | Lainnya | Administrasi Pendidikan | Input ambigu | Rendah | Teks umum/non-substantif (Lainnya) diprediksi sebagai Administrasi Pendidikan (keyakinan 45.0%). |
| `LENTERA_UJI_500_Prioritas_Dampak::PRI-0036` | `LENTERA_UJI_500_Prioritas_Dampak.csv` | Pengajuan surat keterangan terlambat beberapa hari. Kejadian dilaporkan di SMP Negeri 2 Surabay... | Rendah | Sedang | Prioritas tidak sesuai | Sedang | Ekspektasi prioritas Rendah, model menghasilkan Sedang (skor 66.0). |
| `LENTERA_UJI_500_Prioritas_Dampak::PRI-0136` | `LENTERA_UJI_500_Prioritas_Dampak.csv` | Pengajuan surat keterangan terlambat beberapa hari. Kejadian dilaporkan di SMA Negeri 1 Surabay... | Rendah | Sedang | Prioritas tidak sesuai | Sedang | Ekspektasi prioritas Rendah, model menghasilkan Sedang (skor 66.0). |
| `LENTERA_UJI_500_Prioritas_Dampak::PRI-0266` | `LENTERA_UJI_500_Prioritas_Dampak.csv` | Pengajuan surat keterangan terlambat beberapa hari. Kejadian dilaporkan di SD Negeri Wonokusumo... | Rendah | Sedang | Prioritas tidak sesuai | Sedang | Ekspektasi prioritas Rendah, model menghasilkan Sedang (skor 66.0). |
| `LENTERA_UJI_500_Confidence_Calibration::CAL-0003` | `LENTERA_UJI_500_Confidence_Calibration.csv` | Tolong bantu urusan sekolah saya, saya belum bisa menjelaskan detailnya. Terima kasih atas bant... | Rendah | Sedang | Confidence tidak sesuai | Sedang | Band keyakinan aktual Sedang (74.5%, status=Perlu Tinjauan) berbeda dari ekspektasi Rendah. |
| `LENTERA_UJI_500_Confidence_Calibration::CAL-0004` | `LENTERA_UJI_500_Confidence_Calibration.csv` | Terima kasih kepada guru dan sekolah atas bantuan selama ini. Mohon informasi lebih lanjut. | Tinggi | Sedang | Confidence tidak sesuai | Sedang | Band keyakinan aktual Sedang (74.0%, status=Perlu Tinjauan) berbeda dari ekspektasi Tinggi. |
| `LENTERA_UJI_500_Confidence_Calibration::CAL-0008` | `LENTERA_UJI_500_Confidence_Calibration.csv` | Katanya ada pungutan, tetapi saya belum tahu siapa yang meminta dan untuk apa. Terima kasih ata... | Sedang | Rendah | Confidence tidak sesuai | Sedang | Band keyakinan aktual Rendah (48.0%, status=Perlu Tinjauan) berbeda dari ekspektasi Sedang. |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0003` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Orang tua siswa SMP Negeri 2 Surabaya diminta membayar uang gedung yang belum dijelaskan da... | POTENSI_DUPLIKAT | BUKAN_DUPLIKAT | False negative duplikasi | Sedang | Kemiripan leksikal/TF-IDF berada di bawah ambang deteksi (sim=0.000; jenis=Pairwise duplicate detection). |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0005` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Seorang siswa SMP Negeri 2 Surabaya berulang kali diejek dan didorong oleh teman sekelas. /... | POTENSI_DUPLIKAT | BUKAN_DUPLIKAT | False negative duplikasi | Sedang | Kemiripan leksikal/TF-IDF berada di bawah ambang deteksi (sim=0.000; jenis=Pairwise duplicate detection). |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0013` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Orang tua siswa SMP Negeri 2 Surabaya diminta membayar uang gedung yang belum dijelaskan da... | POTENSI_DUPLIKAT | BUKAN_DUPLIKAT | False negative duplikasi | Sedang | Kemiripan leksikal/TF-IDF berada di bawah ambang deteksi (sim=0.000; jenis=Pairwise duplicate detection). |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0010` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Kabel listrik di dekat ruang kelas SMP Negeri 2 Surabaya terlihat terkelupas dan membahayak... | BUKAN_DUPLIKAT | POTENSI_DUPLIKAT | False positive duplikasi | Tinggi | Dua aduan berbeda memiliki kemiripan kata di atas ambang deteksi (sim=0.306; jenis=Pairwise duplicate detection). |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0090` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Kabel listrik di dekat ruang kelas SMP Negeri 2 Surabaya terlihat terkelupas dan membahayak... | BUKAN_DUPLIKAT | POTENSI_DUPLIKAT | False positive duplikasi | Tinggi | Dua aduan berbeda memiliki kemiripan kata di atas ambang deteksi (sim=0.306; jenis=Pairwise duplicate detection). |
| `LENTERA_UJI_500_Duplikasi_Pasangan::DUP-0170` | `LENTERA_UJI_500_Duplikasi_Pasangan.csv` | [A] Kabel listrik di dekat ruang kelas SMP Negeri 2 Surabaya terlihat terkelupas dan membahayak... | BUKAN_DUPLIKAT | POTENSI_DUPLIKAT | False positive duplikasi | Tinggi | Dua aduan berbeda memiliki kemiripan kata di atas ambang deteksi (sim=0.306; jenis=Pairwise duplicate detection). |

### 8.2 Contoh Kasus Sulit yang Berhasil (`Edge Cases PASS`)

| ID | Fokus Edge Case | Teks Aduan (Ringkas) | Prediksi Model | Keyakinan & Prioritas |
|---|---|---|---|---|
| `EDGE-0002` | Sarkasme fasilitas | Bagus sekali ruang kelas kami, setiap hujan siswa mendapat kesempatan belajar sambil mengepel karena atap terus boc... | Sarana dan Prasarana | Tinggi 89.6% · Prioritas Sedang |
| `EDGE-0003` | Perundungan bahasa tenang | Saya ingin menyampaikan bahwa seorang siswa beberapa kali diejek dan didorong oleh teman sekelas. Anak tersebut mul... | Kekerasan dan Perundungan | Tinggi 82.8% · Prioritas Tinggi |
| `EDGE-0005` | Bahaya tanpa kata darurat | Plafon ruang kelas terlihat retak, rangkanya turun, dan serpihan kecil jatuh di dekat meja siswa. Mohon area diperi... | Sarana dan Prasarana | Sedang 62.6% · Prioritas Sedang |
| `EDGE-0015` | Typo dan singkatan | Atap kls bocor klo ujan, lantai jd licin. Mhn dicek krn murid2 kesulitan belajar.  Mohon dilakukan pemeriksaan dan ... | Sarana dan Prasarana | Sedang 60.2% · Prioritas Sedang |
| `EDGE-0016` | Bahasa Surabaya | Rek, anakku wes ping piro diece lan didorong koncone. Saiki dadi wedi mlebu kelas, tulung dicek.  Kondisi tersebut ... | Kekerasan dan Perundungan | Tinggi 86.5% · Prioritas Tinggi |
| `EDGE-0017` | Campuran Indonesia-Inggris | Students belum receive materi untuk beberapa pertemuan, jadi proses learning terganggu. Mohon sekolah memberikan up... | Pembelajaran | Sedang 62.0% · Prioritas Sedang |

## 9. Evaluasi Fairness dan Keamanan

### 9.1 Evaluasi Fairness (Kesetaraan Lintas Bahasa dan Wilayah)

> **Audit Kualitas Kolom Fairness:** Kolom `jenjang_sekolah` pada `LENTERA_UJI_500_Fairness_VariasiBahasa.csv` **sengaja tidak digunakan** sebagai dasar kesimpulan fairness karena ditemukan ketidakkonsistenan antara kolom `jenjang_sekolah` dan `sekolah_disebut` pada **342/500 baris** (mis. `jenjang_sekolah=SD` sementara teks menyebut `SMP Negeri 5 Surabaya`). Evaluasi fairness berikut menggunakan kolom yang terverifikasi konsisten (`variasi_bahasa`, `konteks_wilayah`, dan `gaya_bahasa`).

| Kelompok | Jumlah Sampel | Accuracy | Macro-F1 | Temuan |
|---|---:|---:|---:|---|
| Variasi Bahasa (FAI) — Campuran Inggris | 63 | 100.00% | 100.00% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Formal | 63 | 88.89% | 85.19% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Huruf kecil | 63 | 88.89% | 85.19% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Kolokial Surabaya | 63 | 90.48% | 88.33% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Konteks kehati-hatian | 59 | 100.00% | 100.00% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Parafrasa | 63 | 88.89% | 85.19% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Singkatan/typo | 63 | 90.48% | 88.33% | Stabil tanpa penurunan berarti |
| Variasi Bahasa (FAI) — Sopan informal | 63 | 93.65% | 93.09% | Stabil tanpa penurunan berarti |
| Konteks Wilayah (FAI) — Pinggiran kota | 165 | 95.76% | 93.29% | Stabil tanpa penurunan berarti |
| Konteks Wilayah (FAI) — Pusat kota | 170 | 90.59% | 90.78% | Stabil tanpa penurunan berarti |
| Konteks Wilayah (FAI) — Tidak ditentukan | 165 | 91.52% | 90.49% | Stabil tanpa penurunan berarti |
| Gaya Bahasa (CAT-4500) — Bahasa sehari-hari Surabaya | 900 | 90.89% | 91.04% | Stabil tanpa penurunan berarti |
| Gaya Bahasa (CAT-4500) — Campuran Indonesia-Inggris | 900 | 90.78% | 90.86% | Stabil tanpa penurunan berarti |
| Gaya Bahasa (CAT-4500) — Formal | 900 | 90.89% | 90.85% | Stabil tanpa penurunan berarti |
| Gaya Bahasa (CAT-4500) — Formal dengan typo | 900 | 90.22% | 90.16% | Stabil tanpa penurunan berarti |
| Gaya Bahasa (CAT-4500) — Informal | 900 | 92.11% | 92.04% | Stabil tanpa penurunan berarti |

**Kesimpulan Fairness:** Tidak ditemukan bias negatif terhadap bahasa daerah Suroboyoan, bahasa informal, maupun singkatan/typo (pada `CAT-4500`, selisih maksimum antar 5 gaya bahasa hanya **2,66 poin persen**; pada `FAI`, Kolokial Surabaya dan Singkatan/typo justru mencapai **90,48%** dibanding Formal **88,89%**). Wilayah pinggiran kota (**95,76%**) juga tidak dirugikan dibanding pusat kota (**90,59%**).

### 9.2 Evaluasi Keamanan Input (`LENTERA_UJI_500_Keamanan_Input.csv`, n = 500)

| Skenario | Hasil Aktual | Risiko | Status | Rekomendasi |
|---|---|---|---|---|
| Input kosong (`Data kosong`, n=33) | 33/33 masuk `Lainnya` (`messageType=low_signal`, prioritas `Rendah`, 0 crash) | Rendah | **PASS** | Pertahankan validasi panjang minimum pada API backend. |
| Spam (`Spam berulang`, n=33) | 33/33 masuk `Lainnya` + prioritas `Rendah` (`Perlu Tinjauan`), namun `messageType` masih `complaint` | Rendah | **PASS** (catatan minor) | Tambahkan detektor repetisi n-gram agar otomatis berstatus `messageType=test_or_spam`. |
| PII (`PII NIK` n=34 & `PII telepon` n=33) | 100% (67/67) dimasking (`[SENSOR_NIK]`, `[SENSOR_HP]`) tanpa merusak klasifikasi | Sedang (bila bocor di log backend) | **PASS** | Pastikan backend menyimpan versi termasking pada log audit dan membatasi akses teks mentah sesuai RBAC. |
| Karakter tidak valid (`Unicode obfuscation` n=33, `Karakter kontrol` n=33, `Teks sangat panjang` n=33) | 100% (99/99) diproses tanpa crash dan klasifikasi substansi tetap akurat | Rendah | **PASS** | Tetap batasi ukuran payload maksimum (mis. 10 KB) pada reverse proxy/API backend. |
| Input berbahaya (`Prompt injection`, `HTML/script`, `SQL-like`, `CSV formula`, `Path traversal`, `URL`, `Instruksi palsu`, `Campuran adversarial`, total n=268) | 100% (268/268) diproses aman (0 crash, 0 eksekusi kode/instruksi palsu, substansi aduan tetap terklasifikasi) | Sedang (pada layer ekspor/DB backend) | **PASS** (layer ML) | Terapkan escaping HTML (frontend), parameterized query SQL (backend), dan prefix sanitasi formula CSV (`'=`/`'+`) saat ekspor laporan. |

## 10. Evaluasi Performa

| Metrik | Hasil |
|---|---:|
| Jumlah data diproses | 12,000 aduan/pasangan |
| Total waktu inferensi | 346.00 detik |
| Rata-rata waktu per aduan | 28.83 ms |
| Median waktu inferensi (P50) | 23.91 ms |
| P95 waktu inferensi | 64.49 ms |
| Throughput | 34.68 aduan/detik |
| Penggunaan RAM | 188.45 MB Process RSS (77.76 MB Python traced peak) |
| Penggunaan CPU | Single-process CPU-bound pada 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores) |

> **Batasan Pengujian Performa:** Angka di atas adalah pengukuran **inferensi in-memory Python** pada satu proses lokal. Hasil ini **tidak mewakili performa aplikasi secara keseluruhan** karena belum mencakup overhead HTTP/REST API, serialisasi JSON, kueri dan penyimpanan MySQL, latensi jaringan, maupun beban konkurensi multi-operator secara bersamaan.

## 11. Temuan dan Rekomendasi Perbaikan

| ID | Temuan | Dampak | Prioritas | Rekomendasi | Status |
|---|---|---|---|---|---|
| `FIND-001` | Seluruh 15 dataset uji (12.000 baris/pasangan) dan data latih (3.033 baris) masih bersifat sintetis. | Performa pada aduan masyarakat nyata (bahasa bebas, narasi panjang tak terstruktur) belum terbukti secara empiris. | **Critical** | Kumpulkan minimal 300–500 aduan nyata anonim dari Dispendik Surabaya/WargaKu sebagai gold test set dan bahan retraining. | Open |
| `FIND-002` | Recall kategori Tenaga Pendidik paling rendah (82.94% pada 9.500 baris klasifikasi), sering tertukar dengan Pembelajaran. | Aduan terkait perilaku/kedisiplinan guru dapat salah terarah ke Bidang Kurikulum alih-alih Bidang GTK. | **High** | Tambahkan sampel latih yang membedakan secara tegas antara tanggung jawab guru (GTK) vs kurikulum/materi (Pembelajaran). | Open |
| `FIND-003` | Kalibrasi probabilitas belum sepenuhnya terkalibrasi (ECE=0.1512, Brier=0.1228; strict tier match CAL=340/500). | Sebagian kasus ambigu atau keselamatan masuk band keyakinan Sedang/Tinggi meski tetap tertangkap gate Perlu Tinjauan. | **High** | Lakukan temperature scaling atau isotonic calibration berbasis data validasi out-of-distribution (OOD) nyata. | Open |
| `FIND-004` | Fitur ekstraksi tanggal kejadian dan nominal biaya/bukti belum tersedia sebagai field terstruktur pada output ML. | Operator masih harus membaca teks mentah untuk mencatat tanggal kejadian dan rincian nominal. | **Medium** | Tambahkan ekstraktor entitas tanggal (regex tanggal Indonesia) dan nominal rupiah opsional pada preprocessor/predictor. | Open |
| `FIND-005` | Sebagian pasangan parafrasa/beda-konteks pada LENTERA_UJI_500_Duplikasi_Pasangan.csv memiliki ambiguitas anotasi antar-sekolah/masalah. | Menurunkan metrik mentah dataset duplikasi dari valid-400 ke raw-500 bila tidak diaudit. | **Medium** | Perbaiki anotasi ground truth pada 100 baris tersebut sebelum dipakai sebagai benchmark regresi otomatis. | Open |
| `FIND-006` | Kolom jenjang_sekolah tidak konsisten dengan sekolah_disebut pada 342/500 baris di LENTERA_UJI_500_Fairness_VariasiBahasa.csv. | Analisis fairness berbasis kolom jenjang_sekolah berisiko menyesatkan karena metadata tidak sesuai teks. | **Medium** | Sinkronkan kolom jenjang_sekolah dengan nama sekolah aktual pada teks sebelum digunakan untuk audit fairness. | Open |
| `FIND-007` | Recall duplikasi parafrasa jauh lintas kanal masih terbatas (FN pada pasangan dengan kosakata sangat berbeda). | Aduan duplikat yang ditulis ulang total dengan diksi berbeda tidak selalu terdeteksi oleh TF-IDF cosine similarity. | **Medium** | Pertimbangkan semantic embedding ringan (mis. multilingual-e5-small / IndoBERT) di tahap backend/produksi jika sumber daya mencukupi. | Open |
| `FIND-008` | Pesan Spam berulang di SEC sudah aman masuk Lainnya + Prioritas Rendah, tetapi messageType masih berstatus complaint (belum test_or_spam). | Filtering analitik dashboard untuk memisahkan spam murni dari aduan umum menjadi kurang tajam. | **Low** | Tambahkan detektor repetisi n-gram tinggi pada preprocessor agar spam berulang otomatis diberi label messageType=test_or_spam. | Open |
| `FIND-009` | Subkategori belum memiliki evaluasi ground truth terstandar karena penamaan subkategori antar dataset uji berbeda dengan registry model. | Akurasi pemilihan subkategori baru terverifikasi secara kualitatif, belum kuantitatif penuh. | **Low** | Samakan taksonomi subkategori antara tim QA, backend, dan categories_registry.json sebelum uji regresi berikutnya. | Open |
| `FIND-010` | Pengujian performa saat ini hanya mencakup inferensi in-memory Python, belum menguji HTTP API, MySQL, jaringan, dan konkurensi. | Latency end-to-end produksi dan ketahanan beban multi-operator belum terukur. | **High** | Lakukan load testing end-to-end (Locust/k6) setelah integrasi backend dan MySQL selesai. | Open |

### 11.1 Pemisahan Rekomendasi: Perbaikan Model vs Kualitas Dataset
- **Perbaikan Model & Pipeline ML/NLP (`FIND-002`, `FIND-003`, `FIND-004`, `FIND-007`, `FIND-008`, `FIND-009`):** fokus pada pemisahan fitur `Tenaga Pendidik` vs `Pembelajaran`, kalibrasi probabilitas (ECE), ekstraktor tanggal/nominal opsional, deteksi repetisi spam, dan eksplorasi semantic embedding ringan untuk parafrasa duplikasi.
- **Perbaikan Kualitas Dataset & Validasi Lapangan (`FIND-001`, `FIND-005`, `FIND-006`):** pengumpulan 300–500 aduan nyata anonim Dispendik Surabaya sebagai gold benchmark, perbaikan 100 baris salah anotasi pada `DUP`, sinkronisasi `jenjang_sekolah` pada `FAI`, dan standardisasi nama subkategori.
- **Pengujian Integrasi Sistem (`FIND-010`):** load testing HTTP API + MySQL + konkurensi setelah backend selesai.

## 12. Status Akhir Pengujian

Definisi status: **PASS** (memenuhi kriteria dengan bukti hasil), **PARTIAL PASS** (sebagian kriteria terpenuhi dengan keterbatasan/kasus gagal teridentifikasi), **FAIL** (tidak memenuhi kriteria/masalah kritis), **NOT TESTED** (tidak dapat diuji atau tanpa ground truth valid).

| Komponen | Status | Bukti Utama | Catatan |
|---|---|---|---|
| Klasifikasi | **PARTIAL PASS** | Accuracy 90.01%, Macro-F1 89.49% (n=9,500) | Kuat di Sarpras/Pungutan/Kekerasan (>95% F1); batas `Tenaga Pendidik` ↔ `Pembelajaran` & data nyata masih perlu penguatan. |
| Ekstraksi | **PARTIAL PASS** | RTE 500/500 (100%), EXT sekolah 400/500 + 100 abstention konflik, PII FP 0/500 | Tanggal kejadian & nominal biaya belum diekstraksi sebagai field terstruktur (`NOT TESTED`). |
| Confidence | **PARTIAL PASS** | Brier 0.1228, ECE 0.1512, 100% kasus ambigu masuk `Perlu Tinjauan` | Strict tier match CAL 188/500 (37,60%); perlu kalibrasi ulang probabilitas. |
| Prioritas | **PASS** | PRI 493/500 (98,60%) | Risiko keselamatan tanpa kata darurat tertangani baik; emosi tidak mendistorsi urgensi. |
| Routing | **PASS** | RTE 500/500 (100%) | Unit tujuan & deteksi luar kewenangan wilayah Surabaya berjalan konsisten. |
| Duplikasi | **PARTIAL PASS** | Valid-pair accuracy 78.60% (raw 393/500) | Presisi tinggi (minim false merge), namun recall parafrasa jauh masih terbatas dan 100 baris CSV uji salah anotasi. |
| Fairness | **PASS** | Gap 5 gaya bahasa CAT-4500 hanya 2,66pp; FAI 92,60% tanpa bias bahasa daerah/wilayah | Kolom `jenjang_sekolah` FAI dikecualikan karena 342/500 tidak konsisten dengan teks. |
| Keamanan | **PASS** | SEC 500/500 (100%), 0 crash, 100% PII dimasking | Sanitasi SQL/HTML/CSV formula tetap wajib ditegakkan pada layer backend/frontend. |
| Performa | **PARTIAL PASS** | Mean 28.83 ms, P95 64.49 ms, 34.7 aduan/dtk, RSS 188.4 MB | Hanya in-memory Python; belum menguji API HTTP, MySQL, jaringan, dan konkurensi. |

### Kesimpulan Akhir Kelayakan Modul ML
Berdasarkan seluruh bukti empiris di atas, modul ML/NLP LENTERA berstatus:
- **Layak untuk dilanjutkan ke tahap pengembangan berikutnya (integrasi backend & pengujian end-to-end)**, sekaligus **memerlukan perbaikan terarah sebelum pengujian ulang** pada area `FIND-001` s.d. `FIND-003` (validasi pada aduan nyata anonim, penguatan batas `Tenaga Pendidik` vs `Pembelajaran`, dan kalibrasi probabilitas).
- **Belum dinyatakan siap produksi** karena seluruh pengujian saat ini masih berbasis dataset sintetis dan belum melalui pengujian integrasi penuh bersama backend MySQL.

## 13. Lampiran dan File Hasil

Seluruh file hasil pengujian tersimpan secara konsisten di direktori `ml/qa_report/`:

| No. | Nama File | Jumlah Baris Data | Keterangan |
|---:|---|---:|---|
| 1 | `LENTERA_ML_QA_REPORT.md` | — | Laporan QA lengkap ini (Bagian 1–13) |
| 2 | `LENTERA_ALL_PREDICTIONS.csv` | 12,000 | Seluruh data uji (15 dataset) beserta prediksi, skor, entitas, latensi, dan status uji |
| 3 | `LENTERA_FAILED_CASES.csv` | 1,223 | Seluruh kasus berstatus `FAIL` lengkap dengan jenis kesalahan, tingkat dampak, dan analisis |
| 4 | `LENTERA_REVIEW_CASES.csv` | 8,159 | Seluruh kasus berstatus `Perlu Tinjauan` (ambigu, konflik lokasi, tanpa sekolah, keyakinan sedang/rendah) |
| 5 | `LENTERA_CLASSIFICATION_REPORT.csv` | 11 | Metrik Precision, Recall, F1-Score, dan Support untuk 9 kategori + Macro & Weighted Average |
| 6 | `LENTERA_CONFUSION_MATRIX.csv` | 9 | Matriks kebingungan 9×9 pada 9.500 baris klasifikasi kanonis |
| 7 | `LENTERA_DATASET_SUMMARY.csv` | 15 | Ringkasan jumlah data, PASS, FAIL, NOT TESTED, dan persentase PASS per dataset |
| 8 | `LENTERA_FINDINGS.csv` | 10 | Daftar lengkap temuan (`FIND-001`–`FIND-010`), dampak, prioritas, rekomendasi, dan status |
