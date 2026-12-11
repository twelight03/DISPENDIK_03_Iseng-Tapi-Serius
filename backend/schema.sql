-- ============================================================================
-- LENTERA — Skema Basis Data MySQL / MariaDB (XAMPP Ready)
-- Nama Database : lentera_db
-- 8 Tabel Inti  : sekolah, aduan, riwayat_aduan, kategori,
--                 unit_penanggung_jawab, kecamatan, pengguna, evaluasi_model
-- Seluruh nama tabel dan kolom menggunakan Bahasa Indonesia.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS lentera_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE lentera_db;

-- ----------------------------------------------------------------------------
-- 1. Tabel `sekolah` (Master Satuan Pendidikan Kota Surabaya — Offline-First)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sekolah (
  npsn                  VARCHAR(16)    PRIMARY KEY,
  nama_sekolah          VARCHAR(180)   NOT NULL,
  alias_json            JSON           NOT NULL,
  status_sekolah        ENUM('Negeri', 'Swasta') NOT NULL DEFAULT 'Negeri',
  jenjang               VARCHAR(16)    NOT NULL,
  kabupaten_kota        VARCHAR(80)    NOT NULL DEFAULT 'Kota Surabaya',
  kecamatan             VARCHAR(80)    NOT NULL,
  kelurahan             VARCHAR(80)    NULL,
  alamat                VARCHAR(255)   NULL,
  lintang               DECIMAL(10, 6) NULL,
  bujur                 DECIMAL(10, 6) NULL,
  sumber_data           VARCHAR(160)   NOT NULL DEFAULT 'Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan',
  sumber_koordinat      VARCHAR(160)   NULL,
  terakhir_diverifikasi DATETIME       NULL,
  status_verifikasi     ENUM('Terverifikasi', 'Perlu Verifikasi Koordinat') NOT NULL DEFAULT 'Perlu Verifikasi Koordinat',
  dibuat_pada           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sekolah_kecamatan (kecamatan),
  INDEX idx_sekolah_jenjang (jenjang),
  INDEX idx_sekolah_nama (nama_sekolah)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Tabel `unit_penanggung_jawab` (Master Unit/Bidang Penanganan — CRUD Pimpinan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS unit_penanggung_jawab (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nama_unit       VARCHAR(120) NOT NULL UNIQUE,
  aktif           BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Tabel `kecamatan` (Master 31 Kecamatan Kota Surabaya — CRUD Pimpinan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kecamatan (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nama_kecamatan  VARCHAR(80) NOT NULL UNIQUE,
  kode_bps        VARCHAR(16) NULL,
  punya_geojson   BOOLEAN     NOT NULL DEFAULT FALSE,
  aktif           BOOLEAN     NOT NULL DEFAULT TRUE,
  dibuat_pada     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Tabel `kategori` (Master Kategori & Subkategori Dinamis — CRUD Pimpinan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kategori (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  nama_kategori            VARCHAR(80)  NOT NULL UNIQUE,
  subkategori_json         JSON         NOT NULL,
  kata_kunci_json          JSON         NOT NULL,
  kata_kunci_sub_json      JSON         NOT NULL,
  unit_penanggung_jawab    VARCHAR(120) NOT NULL,
  label_kewenangan         VARCHAR(120) NOT NULL DEFAULT 'Dinas Pendidikan Kota Surabaya',
  lintas_instansi          BOOLEAN      NOT NULL DEFAULT FALSE,
  urgensi_dasar            INT          NOT NULL DEFAULT 65,
  dampak_dasar             INT          NOT NULL DEFAULT 65,
  bawaan_sistem            BOOLEAN      NOT NULL DEFAULT TRUE,
  aktif                    BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Tabel `pengguna` (Akun & RBAC: Operator dan Pimpinan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pengguna (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nama_pengguna   VARCHAR(64)  NOT NULL UNIQUE,
  kata_sandi_hash VARCHAR(255) NOT NULL,
  nama_lengkap    VARCHAR(120) NOT NULL,
  peran           ENUM('Operator', 'Pimpinan') NOT NULL DEFAULT 'Operator',
  id_unit         INT          NULL,
  aktif           BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pengguna_unit FOREIGN KEY (id_unit) REFERENCES unit_penanggung_jawab(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Tabel `aduan` (Objek Aduan Kanonik Lintas 4 Kanal + Hasil NLP/ML)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS aduan (
  id                        VARCHAR(24)    PRIMARY KEY,
  id_kanal_asal             VARCHAR(64)    NULL,
  kanal                     ENUM(
                              'WargaKu',
                              'SP4N-LAPOR!',
                              'Hotline Lapor Cak Eri',
                              'Pengaduan Sahabat Dispendik'
                            ) NOT NULL,
  tanggal_lapor             DATETIME       NOT NULL,
  teks_asli                 TEXT           NOT NULL,
  teks_tersensor            TEXT           NOT NULL,

  -- Atribut opsional bawaan kanal asal
  nama_pelapor              VARCHAR(120)   NULL,
  kategori_asal             VARCHAR(120)   NULL,
  lokasi_asal               VARCHAR(255)   NULL,
  instansi_tujuan_asal      VARCHAR(160)   NULL,
  status_asal               VARCHAR(80)    NULL,
  lampiran_json             JSON           NULL,
  payload_mentah_json       JSON           NULL,

  -- Hasil klasifikasi NLP/ML & verifikasi operator
  jenis_pesan               VARCHAR(32)    NOT NULL DEFAULT 'complaint',
  kategori                  VARCHAR(80)    NOT NULL,
  subkategori               VARCHAR(100)   NOT NULL,
  kategori_sekunder         VARCHAR(80)    NULL,
  subkategori_sekunder      VARCHAR(100)   NULL,
  daftar_kategori_json      JSON           NULL,
  skor_keyakinan            DECIMAL(5, 4)  NOT NULL,
  tingkat_keyakinan         ENUM('Tinggi', 'Sedang', 'Rendah') NOT NULL,
  status_verifikasi         ENUM(
                              'Menunggu Verifikasi',
                              'Terverifikasi Operator',
                              'Perlu Tinjauan'
                            ) NOT NULL DEFAULT 'Menunggu Verifikasi',
  alasan_verifikasi_json    JSON           NULL,

  -- Identifikasi objek, sekolah, & pemetaan spasial
  cakupan_objek             ENUM(
                              'Sekolah Spesifik',
                              'Beberapa Sekolah',
                              'Tingkat Wilayah',
                              'Tingkat Kota / Kebijakan',
                              'Instansi / Layanan',
                              'Belum Teridentifikasi'
                            ) NOT NULL DEFAULT 'Belum Teridentifikasi',
  npsn                      VARCHAR(16)    NULL,
  nama_sekolah              VARCHAR(180)   NULL,
  kandidat_sekolah_json     JSON           NULL,
  multi_sekolah_json        JSON           NULL,
  konflik_kecamatan_json    JSON           NULL,
  kecamatan                 VARCHAR(80)    NULL,
  kelurahan                 VARCHAR(80)    NULL,
  lintang                   DECIMAL(10, 6) NULL,
  bujur                     DECIMAL(10, 6) NULL,

  -- Prioritas & kewenangan
  prioritas                 ENUM('Tinggi', 'Sedang', 'Rendah') NOT NULL,
  skor_prioritas            DECIMAL(5, 2)  NOT NULL,
  lintas_instansi           BOOLEAN        NOT NULL DEFAULT FALSE,
  rincian_prioritas_json    JSON           NOT NULL,

  -- Tindak lanjut, SLA, duplikasi (flag only), & completion gate
  status_tindak_lanjut      ENUM(
                              'Belum Ditindaklanjuti',
                              'Dalam Proses',
                              'Menunggu Konfirmasi',
                              'Selesai'
                            ) NOT NULL DEFAULT 'Belum Ditindaklanjuti',
  unit_penanggung_jawab     VARCHAR(120)   NULL,
  jam_respons               DECIMAL(6, 2)  NULL,
  potensi_duplikat_dari     VARCHAR(24)    NULL,
  kemiripan_duplikat        DECIMAL(4, 3)  NULL,
  selesai_terverifikasi     BOOLEAN        NOT NULL DEFAULT FALSE,
  catatan_penyelesaian      TEXT           NULL,
  diverifikasi_selesai_oleh VARCHAR(120)   NULL,
  diverifikasi_selesai_pada DATETIME       NULL,

  -- Jejak transparan NLP & Optimistic Locking
  jejak_nlp_json            JSON           NULL,
  versi                     INT            NOT NULL DEFAULT 1,
  data_simulasi             BOOLEAN        NOT NULL DEFAULT TRUE,
  dibuat_pada               DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_aduan_sekolah FOREIGN KEY (npsn) REFERENCES sekolah(npsn) ON DELETE SET NULL,
  CONSTRAINT fk_aduan_duplikat FOREIGN KEY (potensi_duplikat_dari) REFERENCES aduan(id) ON DELETE SET NULL,
  INDEX idx_aduan_status (status_tindak_lanjut),
  INDEX idx_aduan_kategori (kategori),
  INDEX idx_aduan_prioritas (prioritas, skor_prioritas),
  INDEX idx_aduan_kecamatan (kecamatan),
  INDEX idx_aduan_tanggal (tanggal_lapor),
  INDEX idx_aduan_verifikasi (status_verifikasi, skor_keyakinan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Tabel `riwayat_aduan` (Riwayat Audit Kronologis — Append-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS riwayat_aduan (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  id_aduan        VARCHAR(24)  NOT NULL,
  waktu_kejadian  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  aktor           VARCHAR(120) NOT NULL,
  peran_aktor     VARCHAR(32)  NOT NULL DEFAULT 'Sistem',
  kolom_diubah    VARCHAR(64)  NULL,
  nilai_lama      TEXT         NULL,
  nilai_baru      TEXT         NULL,
  aksi            TEXT         NOT NULL,
  CONSTRAINT fk_riwayat_aduan FOREIGN KEY (id_aduan) REFERENCES aduan(id) ON DELETE CASCADE,
  INDEX idx_riwayat_aduan (id_aduan, waktu_kejadian)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Tabel `evaluasi_model` (Log Evaluasi & Retrain Model NLP/ML)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS evaluasi_model (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  versi_model            VARCHAR(64)   NOT NULL,
  metode_kalibrasi       VARCHAR(64)   NOT NULL DEFAULT 'CalibratedClassifierCV (sigmoid)',
  jumlah_data_latih      INT           NOT NULL,
  jumlah_data_uji        INT           NOT NULL,
  macro_f1               DECIMAL(5, 4) NOT NULL,
  akurasi                DECIMAL(5, 4) NOT NULL,
  presisi_macro          DECIMAL(5, 4) NOT NULL,
  recall_macro           DECIMAL(5, 4) NOT NULL,
  matriks_kebingungan    JSON          NOT NULL,
  data_simulasi          BOOLEAN       NOT NULL DEFAULT TRUE,
  dievaluasi_pada        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Tabel `tindak_lanjut` (Catatan Tindakan Lapangan, Petugas, & Hasil Penanganan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tindak_lanjut (
  id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
  id_aduan              VARCHAR(24)  NOT NULL,
  petugas               VARCHAR(120) NOT NULL,
  unit_penanggung_jawab VARCHAR(120) NULL,
  status_sesudah        ENUM(
                          'Belum Ditindaklanjuti',
                          'Dalam Proses',
                          'Menunggu Konfirmasi',
                          'Selesai'
                        ) NOT NULL,
  catatan_tindakan      TEXT         NULL,
  hasil_penanganan      TEXT         NULL,
  selesai_terverifikasi BOOLEAN      NOT NULL DEFAULT FALSE,
  dibuat_pada           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tindak_lanjut_aduan FOREIGN KEY (id_aduan) REFERENCES aduan(id) ON DELETE CASCADE,
  INDEX idx_tindak_lanjut_aduan (id_aduan, dibuat_pada)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Tabel `feedback_model` (Koreksi Hasil Klasifikasi ML oleh Operator untuk Retrain)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback_model (
  id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
  id_aduan             VARCHAR(24)  NOT NULL,
  teks_tersensor       TEXT         NOT NULL,
  kategori_awal        VARCHAR(80)  NOT NULL,
  kategori_koreksi     VARCHAR(80)  NOT NULL,
  subkategori_koreksi  VARCHAR(100) NULL,
  alasan_koreksi       TEXT         NULL,
  aktor                VARCHAR(120) NOT NULL,
  sudah_dilatih        BOOLEAN      NOT NULL DEFAULT FALSE,
  dibuat_pada          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_feedback_aduan FOREIGN KEY (id_aduan) REFERENCES aduan(id) ON DELETE CASCADE,
  INDEX idx_feedback_dilatih (sudah_dilatih, dibuat_pada)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Tabel `log_aktivitas` (Audit Trail Global — Append-Only, Siap Cetak)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_aktivitas (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  waktu_aktivitas DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  id_pengguna     INT          NULL,
  nama_pengguna   VARCHAR(64)  NULL,
  nama_aktor      VARCHAR(120) NOT NULL,
  peran_aktor     VARCHAR(32)  NOT NULL DEFAULT 'Sistem',
  jenis_aktivitas VARCHAR(48)  NOT NULL,
  entitas_target  VARCHAR(40)  NOT NULL,
  id_target       VARCHAR(64)  NULL,
  ringkasan       TEXT         NOT NULL,
  detail_json     JSON         NULL,
  alamat_ip       VARCHAR(64)  NULL,
  CONSTRAINT fk_log_pengguna FOREIGN KEY (id_pengguna) REFERENCES pengguna(id) ON DELETE SET NULL,
  INDEX idx_log_waktu (waktu_aktivitas),
  INDEX idx_log_jenis (jenis_aktivitas),
  INDEX idx_log_target (entitas_target, id_target)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
