# Data Contract: Sumber Kebenaran Struktur Data LENTERA

Dokumen ini adalah **satu-satunya sumber kebenaran (*Single Source of Truth*)** untuk seluruh nama field, tipe data, enum resmi, format tanggal, struktur respons API, relasi sekolah, dan aturan validasi antara frontend React dan backend Python + MySQL.

Semua dokumen lain (`DESIGN.md`, `MOCK_DATA.md`, `PAGE_SPECIFICATION.md`, `ARCHITECTURE.md`) serta kode di `src/services/lenteraApi.js` wajib mengikuti kontrak nama atribut di dokumen ini.

## 1. Enum Resmi (Wajib Seragam)

### `Channel` (4 Kanal Sumber Resmi)
- `"WargaKu"`
- `"SP4N-LAPOR!"`
- `"Hotline Lapor Cak Eri"`
- `"Pengaduan Sahabat Dispendik"`

*(Catatan: gunakan nama lengkap `"Pengaduan Sahabat Dispendik"` di seluruh enum, form, filter, dan payload API; jangan menyingkatnya menjadi `"Sahabat Dispendik"`.)*

### `Category` dan `Subcategory` (9 Kategori Utama)
1. `"Penerimaan Siswa"`: `["Zonasi", "Pendaftaran", "Seleksi", "Hasil seleksi"]`
2. `"Sarana dan Prasarana"`: `["Ruang kelas", "Toilet/sanitasi", "Laboratorium", "Perpustakaan"]`
3. `"Pungutan Pendidikan"`: `["Pungutan tidak resmi", "Biaya pendidikan", "Transparansi biaya"]`
4. `"Tenaga Pendidik"`: `["Kedisiplinan", "Kompetensi", "Perilaku"]`
5. `"Pembelajaran"`: `["Proses belajar mengajar", "Kurikulum", "Jadwal"]`
6. `"Kekerasan dan Perundungan"`: `["Perundungan", "Kekerasan fisik/verbal", "Diskriminasi"]`
7. `"Bantuan Pendidikan"`: `["Beasiswa", "Bantuan siswa", "Ketidaktepatan penerima"]`
8. `"Administrasi Pendidikan"`: `["Dokumen siswa", "Mutasi", "Pelayanan administrasi"]`
9. `"Lainnya"`: `["Permasalahan di luar kategori yang tersedia"]`

### `ObjectScope` (6 Cakupan Objek)
- `"Sekolah Spesifik"`
- `"Beberapa Sekolah"`
- `"Tingkat Wilayah"`
- `"Tingkat Kota / Kebijakan"`
- `"Instansi / Layanan"`
- `"Belum Teridentifikasi"`

### `ConfidenceTier` dan `VerificationStatus`
- `confidenceScore`: angka desimal `0.000` sampai `1.000` (contoh: `0.942` tampil di UI sebagai `94,2%`).
- `confidenceTier`:
  - `"Tinggi"` (`confidenceScore >= 0.80`)
  - `"Sedang"` (`0.60 <= confidenceScore < 0.80`)
  - `"Rendah"` (`confidenceScore < 0.60`)
- `verificationStatus`: `"Menunggu Verifikasi"` | `"Terverifikasi Operator"` | `"Perlu Tinjauan"`

### `Priority` dan `Status`
- `priority`: `"Tinggi"` | `"Sedang"` | `"Rendah"`
- `status`: `"Belum Ditindaklanjuti"` | `"Dalam Proses"` | `"Menunggu Konfirmasi"` | `"Selesai"`

## 2. Format Tanggal dan Waktu

- **Dalam payload JSON API**: Selalu menggunakan **ISO-8601 dengan offset WIB (`+07:00`)**, contoh: `"2026-12-08T09:42:00+07:00"`.
- **Saat input tanggal tanpa jam (CSV/XLSX/form)**: Dinormalisasi menjadi `"YYYY-MM-DDT00:00:00+07:00"`.
- **Di tampilan UI**: Diformat memakai `Intl.DateTimeFormat('id-ID', ...)` (contoh: `"08 Des 2026, 09:42"`).

## 3. Skema Objek Utama

### A. `Complaint` (Objek Aduan Kanonik)

```json
{
  "id": "AD-2026-0912",
  "originalChannelId": "WG-2026-0912",
  "channel": "WargaKu",
  "reportedAt": "2026-12-08T09:42:00+07:00",
  "rawText": "Toilet SMP Negeri 2 Surabaya rusak parah dan sudah 3 minggu tidak diperbaiki, mohon segera ditindaklanjuti.",
  "category": "Sarana dan Prasarana",
  "subcategory": "Toilet/sanitasi",
  "confidenceScore": 0.942,
  "confidenceTier": "Tinggi",
  "verificationStatus": "Menunggu Verifikasi",
  "objectScope": "Sekolah Spesifik",
  "schoolName": "SMP Negeri 2 Surabaya",
  "npsn": "20532559",
  "kecamatan": "Krembangan",
  "kelurahan": "Krembangan Selatan",
  "lat": -7.2345,
  "lng": 112.7327,
  "priority": "Tinggi",
  "priorityScore": 91.2,
  "priorityBreakdown": {
    "formula": "0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan",
    "authorityLabel": "Dinas Pendidikan Kota Surabaya",
    "crossAgency": false,
    "factors": [
      { "key": "urgensi", "weight": 0.35, "score": 92, "reason": "Sanitasi dasar tidak layak selama 3 minggu." },
      { "key": "dampak", "weight": 0.30, "score": 88, "reason": "Memengaruhi kenyamanan dan kesehatan siswa." },
      { "key": "frekuensi", "weight": 0.20, "score": 85, "reason": "Terdapat aduan berulang pada fasilitas sanitasi." },
      { "key": "kewenangan", "weight": 0.15, "score": 100, "reason": "Berada penuh di bawah kewenangan Dinas Pendidikan." }
    ]
  },
  "status": "Belum Ditindaklanjuti",
  "assignedUnit": "Bidang Sarana dan Prasarana",
  "responseHours": null,
  "potentialDuplicateOf": null,
  "completionVerification": {
    "verified": false,
    "note": "",
    "verifiedBy": null,
    "verifiedAt": null
  },
  "nlpTrace": {
    "calibrationMethod": "CalibratedClassifierCV (sigmoid)",
    "caseFolded": "toilet smp negeri 2 surabaya rusak parah dan sudah 3 minggu tidak diperbaiki mohon segera ditindaklanjuti",
    "normalized": "toilet smp negeri 2 surabaya rusak parah 3 minggu tidak diperbaiki",
    "tokens": ["toilet", "smp", "negeri", "2", "surabaya", "rusak", "parah", "tidak", "diperbaiki"],
    "stemmed": ["toilet", "smp", "negeri", "2", "surabaya", "rusak", "parah", "tidak", "perbaik"],
    "tfidfTopTerms": [
      { "term": "toilet", "weight": 0.42 },
      { "term": "rusak", "weight": 0.38 },
      { "term": "tidak_perbaik", "weight": 0.31 }
    ],
    "svmProbabilities": [
      { "category": "Sarana dan Prasarana", "score": 0.942 },
      { "category": "Administrasi Pendidikan", "score": 0.031 },
      { "category": "Pembelajaran", "score": 0.018 }
    ],
    "npsnMatchSimilarity": 0.985
  },
  "history": [
    {
      "time": "2026-12-08T09:42:00+07:00",
      "actor": "Sistem LENTERA",
      "action": "Laporan diterima dari kanal WargaKu dan diproses oleh modul NLP."
    }
  ]
}
```

### B. `SchoolReference` (Relasi Data Induk Satuan Pendidikan Kemendikdasmen)

Relasi dilakukan melalui **`Complaint.npsn` -> `SchoolReference.npsn`** (`nullable` pada `Complaint` ketika `objectScope` bukan `Sekolah Spesifik` atau belum teridentifikasi).

```json
{
  "npsn": "20532559",
  "schoolName": "SMP Negeri 2 Surabaya",
  "aliases": ["smpn 2 surabaya", "smpn 2 sby", "smp 2 surabaya", "spendabaya"],
  "status": "Negeri",
  "level": "SMP",
  "kabupatenKota": "Kota Surabaya",
  "kecamatan": "Krembangan",
  "kelurahan": "Krembangan Selatan",
  "address": "Jl. Kepanjen No. 1",
  "lat": -7.2345,
  "lng": 112.7327,
  "source": "Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan",
  "coordinateSource": "Verifikasi Referensi Sekolah / Geocoding Alamat Resmi",
  "lastVerifiedAt": "2026-12-08T00:00:00+07:00",
  "verificationStatus": "Terverifikasi"
}
```

**Sumber Resmi & Batasan Integrasi Data Sekolah:**
- **Sumber Induk**: **Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan** menyediakan 8 kolom resmi (`NPSN`, `Nama satuan pendidikan`, `Status negeri/swasta`, `Jenjang pendidikan`, `Kabupaten/kota`, `Kecamatan`, `Kelurahan`, `Alamat`) yang diperbarui berkala dalam format unduhan **CSV, XLSX, PDF, dan JSON**.
- **Batasan Integrasi**: Portal tersebut **tidak menyediakan endpoint REST publik** yang dapat dipanggil langsung secara *real-time* oleh aplikasi. Oleh karena itu, data induk disinkronkan secara berkala melalui impor berkas resmi ke tabel master lokal (`schools` di MySQL / `src/data/referenceData.js` pada tahap prototipe).
- **Pelacakan Provenance Koordinat**: Keabsahan `npsn` tidak otomatis menjamin keabsahan koordinat peta. Setiap catatan sekolah wajib melacak `source`, `coordinateSource`, `lastVerifiedAt`, dan `verificationStatus` (`"Terverifikasi"` | `"Perlu Verifikasi Koordinat"`). Koordinat `lat` / `lng` wajib berasal dari verifikasi referensi sekolah atau geocoding alamat resmi (atau bernilai `Perlu Verifikasi Koordinat` bila belum dicek lapangan).

**Data Referensi Resmi Terverifikasi (Portal Data Kemendikdasmen)** yang digunakan sebagai contoh baku di seluruh dokumen dan data simulasi:

| NPSN | Nama Resmi | Jenjang / Status | Alamat | Kelurahan | Kecamatan | Kabupaten/Kota | Sumber & Status Koordinat |
|---|---|---|---|---|---|---|---|
| `20532559` | `SMP Negeri 2 Surabaya` | SMP / Negeri | Jl. Kepanjen No. 1 | Krembangan Selatan | Krembangan | Kota Surabaya | Portal Data Kemendikdasmen (`Terverifikasi`) |
| `20532613` | `SMP Negeri 1 Surabaya` | SMP / Negeri | Jl. Pacar No. 4-6 | Ketabang | Genteng | Kota Surabaya | Portal Data Kemendikdasmen (`Terverifikasi`) |
| `20533605` | `SDN Kertajaya` | SD / Negeri | Jl. Pucang Jajar No. 4-6 | Kertajaya | Gubeng | Kota Surabaya | Portal Data Kemendikdasmen (`Terverifikasi`) |

### C. Format Envelope Respons API

Seluruh endpoint REST mengembalikan format amplop seragam berikut:

```json
{
  "data": {},
  "meta": {
    "isSimulation": true,
    "total": 48,
    "page": 1,
    "pageSize": 20,
    "generatedAt": "2026-12-08T09:45:00+07:00"
  },
  "error": null
}
```

Saat terjadi kegagalan, `data` bernilai `null` dan `error` berisi:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Catatan hasil penanganan dan konfirmasi verifikasi wajib diisi sebelum menutup kasus.",
  "fieldErrors": {
    "completionNote": "Wajib diisi"
  }
}
```

## 4. Aturan Validasi Wajib (Frontend dan Backend)

1. **Input Manual & Impor CSV / Excel `.xlsx` (`POST /complaints`, `POST /complaints/import`)**:
   - Format berkas impor yang didukung: `.csv` (UTF-8, pemisah koma `,` atau titik koma `;`) dan `.xlsx` (Excel OpenXML). Format lama `.xls` ditolak dengan pesan error jelas.
   - Penanganan sheet `.xlsx`: sistem membaca sheet pertama secara default; jika berkas memiliki lebih dari 1 sheet, operator wajib memilih sheet target terlebih dahulu sebelum validasi baris dijalankan.
   - Header kolom wajib (*case-insensitive*, spasi tepi di-trim): `channel`, `reportedAt`, `rawText`. Kolom opsional: `originalChannelId`, `schoolName`, `npsn`.
   - Batas unggahan: ukuran berkas maksimal `5 MB` dan maksimal `2.000` baris per proses impor.
   - `channel` wajib salah satu dari 4 enum `Channel`.
   - `rawText` wajib non-kosong (minimal 10 karakter setelah trim).
   - `reportedAt` wajib valid ISO-8601 (atau format tanggal Excel/CSV yang dapat diparsing); baris dengan tanggal tidak valid atau teks kosong ditandai untuk perbaikan operator tanpa memblokir baris valid lainnya.
   - `potentialDuplicateOf` bersifat penanda tinjauan (*flag*), tidak pernah menggabungkan 2 aduan secara otomatis.
2. **Verifikasi Klasifikasi (`PATCH /complaints/:id/classification`)**:
   - `category` dan `subcategory` wajib cocok dengan pasangan pada enum `Category`.
   - Jika `objectScope === "Sekolah Spesifik"`, operator memilih `npsn` yang valid dari tabel `SchoolReference`.
   - Jika `objectScope !== "Sekolah Spesifik"`, `npsn`, `lat`, dan `lng` boleh `null` agar aduan tetap diproses pada daftar `Aduan belum terpetakan`.
3. **Pembaruan Status & Mandatory Completion Gate (`PATCH /complaints/:id/status`)**:
   - Setiap perpindahan status wajib mengikuti **Aturan Transisi Status** pada bagian 4.1 di bawah.
   - Jika `status === "Selesai"`, maka `completionVerification.verified === true` dan `completionVerification.note.trim().length > 0` bersifat **wajib**. Permintaan tanpa kedua syarat ini harus ditolak dengan HTTP `422` (`VALIDATION_ERROR`).

### 4.1 Aturan Transisi Status (*Status State Machine*)

Operator tidak dapat melompat atau mengubah status secara sembarangan. Matriks transisi resmi yang berlaku di frontend maupun backend:

| Status Saat Ini | Status Target Diizinkan | Syarat Wajib Sebelum Simpan | Catatan Audit |
|---|---|---|---|
| `Belum Ditindaklanjuti` | `Dalam Proses` | `assignedUnit` wajib terisi (non-kosong). | Mencatat unit pelaksana dan waktu mulai respons (`responseHours`). |
| `Dalam Proses` | `Menunggu Konfirmasi` | Catatan perkembangan (`progressNote` / `note`) wajib diisi (non-kosong). | Catatan perkembangan ditambahkan ke array `history`. |
| `Menunggu Konfirmasi` | `Selesai` | **Mandatory Completion Gate**: `completionVerification.verified === true` dan `completionVerification.note.trim().length > 0`. | Mencatat `verifiedBy`, `verifiedAt`, dan menutup kasus sebagai final. |
| `Menunggu Konfirmasi` | `Dalam Proses` *(pengembalian / perbaikan)* | Alasan pengembalian (`returnReason`) wajib diisi (non-kosong). | Digunakan bila hasil tindak lanjut belum memadai; alasan tercatat di `history`. |
| `Selesai` | *(Tidak ada - Status Final)* | Tidak dapat diubah mundur pada alur operasional normal. | Jika masalah terulang kembali di masa depan, catat sebagai aduan baru agar metrik pola berulang akurat. |

- Setiap permintaan yang melanggar urutan di atas (misalnya `Belum Ditindaklanjuti` -> `Selesai`, `Belum Ditindaklanjuti` -> `Menunggu Konfirmasi`, atau mengubah status dari `Selesai`) wajib ditolak dengan HTTP `422` dan kode error **`INVALID_STATUS_TRANSITION`**.
