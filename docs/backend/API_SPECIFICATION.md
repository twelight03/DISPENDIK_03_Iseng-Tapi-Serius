# API Specification: Kontrak Endpoint REST Backend LENTERA

Dokumen ini merinci seluruh endpoint REST API (`/api/v1`) yang disediakan oleh backend **FastAPI** dan dikonsumsi oleh `frontend/src/services/lenteraApi.js`. Seluruh nama field, enum, format tanggal (`ISO-8601 +07:00`), dan aturan validasi mengikuti `docs/DATA_CONTRACT.md`.

## 1. Format Amplop Respons & Error Standar

### Respons Sukses (`200 OK` / `201 Created`)
```json
{
  "data": {},
  "meta": {
    "isSimulation": true,
    "total": 11,
    "generatedAt": "2026-12-09T15:30:00+07:00"
  },
  "error": null
}
```

### Respons Error (`400` / `404` / `422`)
```json
{
  "data": null,
  "meta": {
    "isSimulation": true,
    "generatedAt": "2026-12-09T15:30:00+07:00"
  },
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Isi catatan hasil penanganan dan centang konfirmasi verifikasi penyelesaian sebelum menutup kasus.",
    "fieldErrors": {
      "completionNote": "Wajib diisi"
    }
  }
}
```

Kode error standar:
- `VALIDATION_ERROR` (`422`): field wajib kosong, enum tidak valid, ukuran/format file ditolak, atau *Mandatory Completion Gate* belum terpenuhi.
- `INVALID_STATUS_TRANSITION` (`422`): perpindahan status melompati urutan *Status State Machine* atau mencoba mengubah status final `Selesai`.
- `NOT_FOUND` (`404`): ID aduan, unit, atau kecamatan tidak ditemukan.
- `CONFLICT` (`409`): duplikasi nama pada data master `responsible_units` atau `districts`.

---

## 2. Endpoint Aduan (`/api/v1/complaints`)

### `GET /api/v1/complaints`
Mengambil daftar aduan dengan dukungan **paging (default 10 data per halaman)**, **filter multi-pilih (checkbox)**, dan **pengurutan prioritas**.
- **Query params opsional**:
  - **Paging**: `page` (default `1`), `pageSize` (default `10`, maks `100`).
  - **Filter multi-pilih (dipisah koma atau repeated query param)**: `status`, `category`, `subcategory`, `priority`, `channel`, `kecamatan`.
  - **Pencarian**: `q` (cari ID, sekolah, NPSN, kategori, subkategori, atau isi teks aduan).
  - **Pengurutan (`sortBy`)**: `priority_desc` (Prioritas Tinggi → Rendah), `priority_asc` (Prioritas Rendah → Tinggi), `newest` (terbaru, default), `oldest` (terlama), `confidence_asc` (keyakinan terendah dulu untuk antrean verifikasi).
- **Respons `200`**: `data` berisi array objek kanonik `Complaint` (sesuai `DATA_CONTRACT.md`), disertai `meta.pagination`: `{ "page": 1, "pageSize": 10, "total": 11, "totalPages": 2 }`.

### `POST /api/v1/complaints`
Menerima input manual 1 aduan, menjalankan normalisasi kanal, klasifikasi (menggunakan *stub/placeholder* saat `ML_MODE=stub` di Tahap 1, atau pipeline NLP 6 tahap + `CalibratedClassifierCV(LinearSVC)` saat `ML_MODE=model` di Tahap 2), pencocokan NPSN, kalkulasi prioritas 4 kriteria, serta pemeriksaan indikasi laporan ganda.
- **Request Body**:
  ```json
  {
    "channel": "WargaKu",
    "reportedAt": "2026-12-09T10:30:00+07:00",
    "rawText": "Toilet SMP Negeri 2 Surabaya rusak parah dan sudah 3 minggu tidak diperbaiki.",
    "originalChannelId": "WG-2026-0930",
    "reporterName": null,
    "sourceCategory": null,
    "sourceLocationText": "Krembangan",
    "sourceTargetAgency": "Dinas Pendidikan",
    "rawPayload": {}
  }
  ```
- **Validasi**: `channel` wajib 1 dari 4 enum resmi, `reportedAt` valid ISO-8601, `rawText` minimal 10 karakter.
- **Respons `201`**: `data` berisi objek `Complaint` baru lengkap dengan `id` (`AD-2026-xxxx`), `nlpTrace`, `priorityBreakdown`, dan `potentialDuplicateOf`.

### `POST /api/v1/complaints/import`
Mengimpor batch aduan dari berkas `.csv` / `.xlsx` (atau JSON array hasil parse frontend).
- **Mode 1 (`multipart/form-data`)**: `file` (`.csv`/`.xlsx`, maks `5 MB` / `2.000` baris), `sheetName` (opsional, default sheet pertama).
- **Mode 2 (`application/json`)**: `{ "rows": [ ... ] }`.
- **Normalisasi Header Otomatis (*Channel Normalizer*)**: menerima variasi header kanal (`isi_laporan`/`deskripsi`/`pesan` -> `rawText`; `tgl_lapor`/`tanggal` -> `reportedAt`; `no_tiket`/`tracking_id` -> `originalChannelId`; `lokasi`/`lokasi_kejadian` -> `sourceLocationText`; `opd_tujuan`/`instansi_tujuan` -> `sourceTargetAgency`), dan menyimpan kolom tambahan ke `rawPayload`.
- **Respons `201`**: `data` berisi daftar objek `Complaint` yang berhasil disimpan + `meta.invalidRows` berisi daftar nomor baris bermasalah yang dilewati.

### `PATCH /api/v1/complaints/{id}/classification`
Konfirmasi atau koreksi klasifikasi dan identitas sekolah/NPSN oleh operator.
- **Request Body**:
  ```json
  {
    "category": "Sarana dan Prasarana",
    "subcategory": "Toilet/sanitasi",
    "objectScope": "Sekolah Spesifik",
    "npsn": "20532559",
    "verificationStatus": "Terverifikasi Operator"
  }
  ```
- **Aturan**: Jika `objectScope !== "Sekolah Spesifik"`, backend mengosongkan `npsn`, `lat`, `lng` menjadi `null`. Setiap perubahan menambah entri di `complaint_histories`.

### `PATCH /api/v1/complaints/{id}/priority`
Penetapan atau penyesuaian tingkat prioritas akhir oleh operator.
- **Request Body**:
  ```json
  {
    "priority": "Tinggi",
    "note": "Eskalasi berdasarkan arahan kepala bidang."
  }
  ```

### `PATCH /api/v1/complaints/{id}/status`
Memperbarui unit penanggung jawab dan status sesuai **Status State Machine**.
- **Request Body**:
  ```json
  {
    "status": "Selesai",
    "assignedUnit": "Bidang Sarana dan Prasarana",
    "progressNote": "",
    "returnReason": "",
    "completionVerification": {
      "verified": true,
      "note": "Perbaikan toilet selesai dikerjakan dan diverifikasi pihak sekolah."
    }
  }
  ```
- **Aturan Wajib**:
  - `Belum Ditindaklanjuti` -> `Dalam Proses`: wajib `assignedUnit` (mencatat `responseHours`).
  - `Dalam Proses` -> `Menunggu Konfirmasi`: wajib `progressNote`.
  - `Menunggu Konfirmasi` -> `Dalam Proses`: wajib `returnReason`.
  - `Menunggu Konfirmasi` -> `Selesai`: wajib `completionVerification.verified === true` dan `completionVerification.note` non-kosong.
  - Pelanggaran urutan atau mutasi dari `Selesai` ditolak dengan HTTP `422` (`INVALID_STATUS_TRANSITION`).

---

## 3. Endpoint Evaluasi, Sekolah, & Data Master Pimpinan

### `GET /api/v1/evaluation?period=2026`
Mengembalikan ringkasan evaluasi:
- 5 indikator kinerja layanan (`handled`, `unresolved`, `avgResponseHours`, `recurringCases`, `verifiedPct`).
- Tren bulanan (`monthlyTrend`), tabel pola berulang, draf rekomendasi berbasis data.
- Metrik evaluasi model NLP terbaru dari tabel `model_evaluations` (`macroF1`, `accuracy`, `precision`, `recall`, `confusionMatrix`).

### `GET /api/v1/schools?q=&kecamatan=&level=`
Pencarian data master satuan pendidikan Kemendikdasmen (beserta `npsn`, koordinat, dan `verificationStatus`).

### Endpoint Data Master Khusus Pimpinan
- **`GET /api/v1/master/units`**, **`POST /api/v1/master/units`**, **`PATCH /api/v1/master/units/{id}`**, **`DELETE /api/v1/master/units/{id}`**
  - Mengelola daftar `Unit Penanggung Jawab` yang dipakai pada dropdown halaman Monitoring.
- **`GET /api/v1/master/districts`**, **`POST /api/v1/master/districts`**, **`PATCH /api/v1/master/districts/{id}`**, **`DELETE /api/v1/master/districts/{id}`**
  - Mengelola daftar `Kecamatan Surabaya` yang dipakai pada dropdown halaman Pemetaan Aduan.
- **Proteksi Peran**: Operasi `POST`/`PATCH`/`DELETE` pada `/api/v1/master/*` hanya diizinkan untuk peran `pimpinan` (mengembalikan `403 FORBIDDEN` untuk peran `operator` saat autentikasi aktif).
