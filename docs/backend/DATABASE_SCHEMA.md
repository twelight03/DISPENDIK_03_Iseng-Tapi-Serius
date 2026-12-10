# Database Schema: Skema Basis Data MySQL LENTERA

Dokumen ini mendefinisikan struktur tabel **MySQL 8.0** untuk sistem **LENTERA**, termasuk pemetaan 10 variabel yang berbeda-beda dari 4 platform pengaduan (`WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, dan `Pengaduan Sahabat Dispendik`) ke dalam satu skema kanonik tanpa kehilangan data sumber.

## 1. Pemetaan 10 Variabel Lintas 4 Platform

Berdasarkan identifikasi dokumentasi publik dan mekanisme tiap kanal *(bukan konfirmasi akses database internal instansi)*, ketersediaan variabel bervariasi antarplatform:

| Variabel Asal | WargaKu | SP4N-LAPOR! | Hotline Lapor Cak Eri | Sahabat Dispendik | Kolom Target di `complaints` |
|---|---|---|---|---|---|
| **ID laporan/tiket** | Ada | Perlu cek | Perlu cek | Perlu cek | `original_channel_id` (`NULL` bila tidak ada) |
| **Nama pelapor** | Ada | Ada / Anonim | Profil WA | Bergantung kanal | `reporter_name` (`NULL` / `"Anonim"`, dilindungi privasi) |
| **Tanggal laporan** | Ada | Ada | Pesan WA | Ada pada komunikasi | `reported_at` (**WAJIB**, dinormalisasi ke `DATETIME` WIB) |
| **Isi laporan** | Ada | Ada | Ada | Ada | `raw_text` (**WAJIB**, disimpan utuh) |
| **Kategori** | Ada | Ada | Belum pasti | Belum pasti | `source_category` (`NULL`; dipisah dari `category` hasil NLP LENTERA) |
| **Lokasi kejadian** | Ada / filter | Ada | Dalam pesan | Dalam pesan | `source_location_text` (`NULL`; dipakai sebagai sinyal bantu NER) |
| **Instansi tujuan** | OPD tujuan | Ada | Belum pasti | Bergantung kanal | `source_target_agency` (`NULL`; sinyal bantu `cross_agency`) |
| **Lampiran** | Perlu cek | Ada | Bisa dikirim | Bergantung kanal | `attachments_json` (`JSON NULL`, daftar nama/URL lampiran) |
| **Status penanganan** | Ada | Ada | Belum pasti | Belum pasti | `source_status` (`NULL`; dipisah dari `status` internal LENTERA) |
| **Riwayat tindak lanjut** | Ada | Ada | Percakapan | Percakapan | Tabel `complaint_histories` + salinan asal di `raw_payload` (`JSON`) |

**Aturan Desain Kunci:**
- Hanya **`channel`**, **`reported_at`**, dan **`raw_text`** yang wajib (`NOT NULL`) untuk seluruh kanal.
- Seluruh 7 variabel lain yang ketersediaannya bergantung pada kanal bersifat `NULL` (opsional) di kolom terstruktur, sekaligus salinan atribut mentah per platform tetap disimpan utuh di kolom `raw_payload` (`JSON`).
- **Privasi Pelapor**: `reporter_name` tidak pernah digunakan sebagai fitur NLP/ML dan tidak disertakan dalam ekspor ringkasan publik.

---

## 2. Daftar Tabel MySQL (6 Tabel Inti)

### A. Tabel `schools` (Master Satuan Pendidikan Kemendikdasmen)
Disinkronkan secara berkala dari unduhan resmi **Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan** (`CSV`/`XLSX`/`JSON`).

```sql
CREATE TABLE schools (
  npsn                VARCHAR(16)  PRIMARY KEY,
  school_name         VARCHAR(180) NOT NULL,
  aliases_json        JSON         NOT NULL,       -- variasi nama, mis. ["smpn 2 sby", "spendabaya"]
  status_sekolah      ENUM('Negeri', 'Swasta') NOT NULL,
  level               VARCHAR(16)  NOT NULL,       -- SD, SMP, SMA/SMK, PAUD
  kabupaten_kota      VARCHAR(80)  NOT NULL DEFAULT 'Kota Surabaya',
  kecamatan           VARCHAR(80)  NOT NULL,
  kelurahan           VARCHAR(80)  NULL,
  address             VARCHAR(255) NULL,
  lat                 DECIMAL(10, 6) NULL,
  lng                 DECIMAL(10, 6) NULL,
  source              VARCHAR(160) NOT NULL DEFAULT 'Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan',
  coordinate_source   VARCHAR(160) NULL,
  last_verified_at    DATETIME     NULL,
  verification_status ENUM('Terverifikasi', 'Perlu Verifikasi Koordinat') NOT NULL DEFAULT 'Perlu Verifikasi Koordinat',
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_schools_kecamatan (kecamatan),
  INDEX idx_schools_level (level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### B. Tabel `complaints` (Objek Aduan Kanonik Lintas 4 Kanal)

```sql
CREATE TABLE complaints (
  id                       VARCHAR(24)  PRIMARY KEY, -- AD-2026-0912
  original_channel_id      VARCHAR(64)  NULL,
  channel                  ENUM(
                             'WargaKu',
                             'SP4N-LAPOR!',
                             'Hotline Lapor Cak Eri',
                             'Pengaduan Sahabat Dispendik'
                           ) NOT NULL,
  reported_at              DATETIME     NOT NULL,
  raw_text                 TEXT         NOT NULL,    -- teks asli pelapor, tidak pernah ditimpa

  -- Atribut opsional bawaan kanal asal (menampung perbedaan 4 platform)
  reporter_name            VARCHAR(120) NULL,
  source_category          VARCHAR(120) NULL,
  source_location_text     VARCHAR(255) NULL,
  source_target_agency     VARCHAR(160) NULL,
  source_status            VARCHAR(80)  NULL,
  attachments_json         JSON         NULL,
  raw_payload              JSON         NULL,        -- salinan penuh kolom/percakapan mentah kanal

  -- Hasil klasifikasi NLP & verifikasi operator
  category                 VARCHAR(80)  NOT NULL,
  subcategory              VARCHAR(100) NOT NULL,
  confidence_score         DECIMAL(5, 4) NOT NULL,   -- 0.0000 - 1.0000 (terkalibrasi sigmoid)
  confidence_tier          ENUM('Tinggi', 'Sedang', 'Rendah') NOT NULL,
  verification_status      ENUM(
                             'Menunggu Verifikasi',
                             'Terverifikasi Operator',
                             'Perlu Tinjauan'
                           ) NOT NULL DEFAULT 'Menunggu Verifikasi',

  -- Identifikasi objek & pemetaan spasial
  object_scope             ENUM(
                             'Sekolah Spesifik',
                             'Beberapa Sekolah',
                             'Tingkat Wilayah',
                             'Tingkat Kota atau Kebijakan',
                             'Instansi atau Layanan',
                             'Belum Teridentifikasi'
                           ) NOT NULL DEFAULT 'Belum Teridentifikasi',
  npsn                     VARCHAR(16)  NULL,
  kecamatan                VARCHAR(80)  NULL,
  kelurahan                VARCHAR(80)  NULL,
  lat                      DECIMAL(10, 6) NULL,
  lng                      DECIMAL(10, 6) NULL,

  -- Prioritas & kewenangan
  priority                 ENUM('Tinggi', 'Sedang', 'Rendah') NOT NULL,
  priority_score           DECIMAL(5, 2) NOT NULL,
  cross_agency             BOOLEAN      NOT NULL DEFAULT FALSE,
  priority_breakdown_json  JSON         NOT NULL,

  -- Tindak lanjut, SLA, duplikasi, & completion gate
  status                   ENUM(
                             'Belum Ditindaklanjuti',
                             'Dalam Proses',
                             'Menunggu Konfirmasi',
                             'Selesai'
                           ) NOT NULL DEFAULT 'Belum Ditindaklanjuti',
  assigned_unit            VARCHAR(120) NULL,
  response_hours           DECIMAL(6, 2) NULL,
  potential_duplicate_of   VARCHAR(24)  NULL,        -- penanda tinjauan, bukan penggabungan otomatis
  completion_verified      BOOLEAN      NOT NULL DEFAULT FALSE,
  completion_note          TEXT         NULL,
  completion_verified_by   VARCHAR(120) NULL,
  completion_verified_at   DATETIME     NULL,

  -- Jejak transparan NLP (untuk panel lipat <details>)
  nlp_trace_json           JSON         NULL,

  is_simulation            BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_complaints_school FOREIGN KEY (npsn) REFERENCES schools(npsn) ON DELETE SET NULL,
  CONSTRAINT fk_complaints_dup FOREIGN KEY (potential_duplicate_of) REFERENCES complaints(id) ON DELETE SET NULL,
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_category (category),
  INDEX idx_complaints_priority (priority, priority_score),
  INDEX idx_complaints_kecamatan (kecamatan),
  INDEX idx_complaints_reported_at (reported_at),
  INDEX idx_complaints_verification (verification_status, confidence_score)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### C. Tabel `complaint_histories` (Riwayat Audit Kronologis)

```sql
CREATE TABLE complaint_histories (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  complaint_id  VARCHAR(24)  NOT NULL,
  event_time    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor         VARCHAR(120) NOT NULL,
  action        TEXT         NOT NULL,
  CONSTRAINT fk_history_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  INDEX idx_history_complaint (complaint_id, event_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### D. Tabel `responsible_units` (Data Master Unit Penanggung Jawab - CRUD Pimpinan)

```sql
CREATE TABLE responsible_units (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL UNIQUE,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### E. Tabel `districts` (Data Master 31 Kecamatan Surabaya - CRUD Pimpinan)

```sql
CREATE TABLE districts (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(80) NOT NULL UNIQUE,
  bps_code        VARCHAR(16) NULL,           -- kode BPS 3578xxx untuk sinkronisasi GeoJSON
  has_geojson     BOOLEAN     NOT NULL DEFAULT FALSE,
  is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### F. Tabel `model_evaluations` (Log Evaluasi Model NLP/ML)

```sql
CREATE TABLE model_evaluations (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  model_version          VARCHAR(64)   NOT NULL,
  calibration_method     VARCHAR(64)   NOT NULL DEFAULT 'CalibratedClassifierCV (sigmoid)',
  train_size             INT           NOT NULL,
  test_size              INT           NOT NULL,
  macro_f1               DECIMAL(5, 4) NOT NULL,
  accuracy               DECIMAL(5, 4) NOT NULL,
  precision_macro        DECIMAL(5, 4) NOT NULL,
  recall_macro           DECIMAL(5, 4) NOT NULL,
  confusion_matrix_json  JSON          NOT NULL,
  is_simulation          BOOLEAN       NOT NULL DEFAULT TRUE,
  evaluated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## 3. Relasi Entitas Ringkas

- `schools (1) <--- (0..N) complaints` melalui `complaints.npsn` (`nullable` agar aduan non-sekolah tetap tersimpan di kelompok *Belum terpetakan*).
- `complaints (1) <--- (1..N) complaint_histories` untuk seluruh jejak penerimaan, verifikasi klasifikasi, penetapan prioritas, pembaruan status, dan penutupan kasus.
- `complaints (0..1) <--- (0..N) complaints` melalui `potential_duplicate_of` (penanda kemiripan lintas kanal tanpa penggabungan otomatis).
- `responsible_units` dan `districts` menjadi tabel referensi dinamis yang dikelola oleh peran **Pimpinan** pada halaman `/data-master`.
