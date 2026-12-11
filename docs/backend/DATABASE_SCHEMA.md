# Database Schema: Skema Basis Data MySQL LENTERA (Bahasa Indonesia)

Dokumen ini mendefinisikan struktur **8 tabel MySQL / MariaDB (`lentera_db`)** untuk sistem **LENTERA** dengan seluruh **nama tabel dan nama kolom berbahasa Indonesia**. Skrip SQL siap impor ke XAMPP/phpMyAdmin tersedia di `backend/schema.sql`.

> **Kompatibilitas API:** Meskipun tabel dan kolom MySQL menggunakan Bahasa Indonesia, lapisan skema Pydantic pada FastAPI melakukan serialisasi respons JSON tetap mengikuti kontrak `camelCase` pada `docs/DATA_CONTRACT.md` sehingga frontend React tetap 100% kompatibel.

## 1. Daftar 8 Tabel Inti

| No. | Nama Tabel | Fungsi Utama | Primary Key |
|---:|---|---|---|
| 1 | `sekolah` | Master satuan pendidikan Kota Surabaya (offline-first, hasil sync Kemendikdasmen) | `npsn` |
| 2 | `unit_penanggung_jawab` | Master unit/bidang penanganan Dispendik (CRUD Pimpinan) | `id` |
| 3 | `kecamatan` | Master 31 kecamatan Kota Surabaya + kode BPS (CRUD Pimpinan) | `id` |
| 4 | `kategori` | Master 9 kategori & subkategori dinamis (CRUD Pimpinan, sinkron ke `ml/data/categories_registry.json`) | `id` |
| 5 | `pengguna` | Akun pengguna & RBAC (`Operator` dan `Pimpinan`) | `id` |
| 6 | `aduan` | Tabel utama aduan lintas 4 kanal + hasil ML + status tindak lanjut + *optimistic locking* (`versi`) | `id` (`AD-2026-XXXX`) |
| 7 | `riwayat_aduan` | Log audit kronologis *append-only* (verifikasi, *human override*, perubahan status, selesai) | `id` (`BIGINT`) |
| 8 | `evaluasi_model` | Log hasil evaluasi dan *retraining* model NLP/ML | `id` |
| 9 | `tindak_lanjut` | Catatan tindakan lapangan, petugas, unit, dan hasil penanganan per aduan | `id` (`BIGINT`) |
| 10 | `feedback_model` | Koreksi hasil klasifikasi ML oleh operator (`sudah_dilatih`) untuk *active learning* / retrain | `id` (`BIGINT`) |
| 11 | `log_aktivitas` | Audit trail global *append-only* seluruh aktivitas (login, verifikasi, tindak lanjut, ekspor, data master) siap cetak | `id` (`BIGINT`) |

## 2. Aturan Desain Kunci

1. **Standardisasi 4 Kanal:** Hanya `kanal`, `tanggal_lapor`, dan `teks_asli` yang wajib (`NOT NULL`). Variabel spesifik kanal (`id_kanal_asal`, `nama_pelapor`, `kategori_asal`, `lokasi_asal`, `instansi_tujuan_asal`, `status_asal`, `lampiran_json`) bersifat opsional (`NULL`), sementara seluruh payload mentah disimpan pada `payload_mentah_json`.
2. **Privasi PII:** `teks_tersensor` menyimpan versi teks yang PII-nya sudah dimasking (`[SENSOR_NIK]`, `[SENSOR_HP]`, `[SENSOR_EMAIL]`) untuk digunakan pada log audit dan ekspor publik.
3. **Output ML Lengkap:** `aduan` menyimpan `daftar_kategori_json` (mendukung 3+ isu), `alasan_verifikasi_json`, `kandidat_sekolah_json` (untuk disambiguasi operator mis. `SDN Wonokusumo I–VI`), `multi_sekolah_json`, `konflik_kecamatan_json`, `potensi_duplikat_dari` + `kemiripan_duplikat` (flag saja tanpa *auto-merge*), dan `jejak_nlp_json`.
4. **Concurrency Control:** Kolom `versi` (`INT DEFAULT 1`) di tabel `aduan` digunakan untuk **Optimistic Locking** agar dua operator tidak saling menimpa perubahan pada aduan yang sama (HTTP `409 Conflict`).
5. **RBAC 2 Peran:** Kolom `peran` pada tabel `pengguna` hanya memiliki 2 nilai resmi sesuai PRD: `ENUM('Operator', 'Pimpinan')`.

## 3. Relasi Entitas

- `sekolah (1) <--- (0..N) aduan` melalui `aduan.npsn` (`ON DELETE SET NULL`, nullable agar sekolah fiktif/belum teridentifikasi tetap tersimpan tanpa masuk peta).
- `aduan (1) <--- (1..N) riwayat_aduan` melalui `riwayat_aduan.id_aduan` (*append-only*, tidak menyediakan endpoint ubah/hapus riwayat).
- `aduan (0..1) <--- (0..N) aduan` melalui `aduan.potensi_duplikat_dari` (penanda tinjauan duplikasi tanpa penggabungan otomatis).
- `unit_penanggung_jawab (1) <--- (0..N) pengguna` melalui `pengguna.id_unit` (opsional, untuk memetakan operator ke bidang terkait).

## 4. Cara Impor Cepat ke XAMPP (phpMyAdmin)

1. Nyalakan **Apache** dan **MySQL** di XAMPP Control Panel.
2. Buka `http://localhost/phpmyadmin` → tab **Import** → pilih file `backend/schema.sql` → klik **Go** (atau biarkan `backend/scripts/seed_db.py` membuat tabel dan mengisi data master otomatis).
