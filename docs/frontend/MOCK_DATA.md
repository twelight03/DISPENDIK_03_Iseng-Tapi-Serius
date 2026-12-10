# Mock Data Specification: Struktur Data Simulasi LENTERA

Dokumen ini mendefinisikan struktur data simulasi yang dipakai frontend selama `VITE_API_BASE_URL` belum dihubungkan ke backend Python + MySQL. Seluruh nama field, enum, dan relasi sekolah mengikuti **`DATA_CONTRACT.md`** sebagai sumber kebenaran tunggal, dan seluruh angka wajib ditandai sebagai **DATA SIMULASI**.

## 1. Sumber Data Simulasi dan Referensi

1. **Enum dan Referensi Baku (`DATA_CONTRACT.md`)**:
   - **4 Kanal Resmi**: `WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, `Pengaduan Sahabat Dispendik`.
   - **9 Kategori Utama**: `Penerimaan Siswa`, `Sarana dan Prasarana`, `Pungutan Pendidikan`, `Tenaga Pendidik`, `Pembelajaran`, `Kekerasan dan Perundungan`, `Bantuan Pendidikan`, `Administrasi Pendidikan`, `Lainnya`.
   - **6 Cakupan Objek**: `Sekolah Spesifik`, `Beberapa Sekolah`, `Tingkat Wilayah`, `Tingkat Kota / Kebijakan`, `Instansi / Layanan`, `Belum Teridentifikasi`.
   - **4 Status Penanganan**: `Belum Ditindaklanjuti`, `Dalam Proses`, `Menunggu Konfirmasi`, `Selesai`.
2. **Referensi Satuan Pendidikan Kemendikdasmen (Terverifikasi & Dilacak Sumbernya)**:
   - Bersumber dari **Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan** (unduhan berkala format CSV, XLSX, PDF, atau JSON yang disinkronkan ke tabel master lokal karena portal tersebut belum menyediakan endpoint REST publik langsung).
   - Memuat 8 kolom resmi (`NPSN`, `Nama satuan pendidikan`, `Status negeri/swasta`, `Jenjang pendidikan`, `Kabupaten/kota`, `Kecamatan`, `Kelurahan`, `Alamat`) ditambah metadata pelacakan sumber koordinat (`source`, `coordinateSource`, `lastVerifiedAt`, `verificationStatus`).
   - Contoh data baku terverifikasi:
     - `SMP Negeri 2 Surabaya`: `npsn: "20532559"`, SMP Negeri, Jl. Kepanjen No. 1, Kel. `Krembangan Selatan`, Kec. `Krembangan`, `Kota Surabaya`
     - `SMP Negeri 1 Surabaya`: `npsn: "20532613"`, SMP Negeri, Jl. Pacar No. 4-6, Kel. `Ketabang`, Kec. `Genteng`, `Kota Surabaya`
     - `SDN Kertajaya`: `npsn: "20533605"`, SD Negeri, Jl. Pucang Jajar No. 4-6, Kel. `Kertajaya`, Kec. `Gubeng`, `Kota Surabaya`
   - Contoh struktur `SchoolReference` di `src/data/referenceData.js`:
     ```json
     {
       "npsn": "20532559",
       "schoolName": "SMP Negeri 2 Surabaya",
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
   - *(Setiap titik sekolah lain yang ditambahkan wajib melacak `source`, `coordinateSource`, `lastVerifiedAt`, dan `verificationStatus` secara jujur; keabsahan NPSN tidak otomatis berarti koordinat sudah terverifikasi.)*

## 2. Contoh Record Aduan Kanonik (Sesuai `DATA_CONTRACT.md`)

Seluruh adapter di `src/services/lenteraApi.js` (baik `mockAdapter.js` maupun `restAdapter.js`) wajib mengembalikan objek dengan nama field kanonik berikut:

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
      "actor": "Sistem LENTERA (Simulasi)",
      "action": "Laporan diterima dari kanal WargaKu dan diproses NLP."
    }
  ]
}
```

## 3. Normalisasi Field Prototipe Lama

Jika melakukan migrasi dari data lama di `src/data/mockComplaints.js`, `src/services/normalizers.js` mengonversi nama atribut lama ke kontrak kanonik `DATA_CONTRACT.md`:

- `sourceId` -> `originalChannelId`
- `date` -> `reportedAt` (diubah ke format ISO-8601 `+07:00`)
- `confidence` (`0-100`) -> `confidenceScore` (`0.00-1.00`)
- `assignee` -> `assignedUnit`
- Menghapus koordinat SVG manual `mapX` dan `mapY`, lalu memplot peta langsung dari `(lat, lng)` sekolah resmi.

## 4. Skenario Edge-Case Wajib dalam Mock Data

Agar UI dapat diuji secara menyeluruh sebelum backend selesai, data simulasi wajib mencakup minimal 7 skenario berikut:

1. **Kasus Mendesak Belum Ditindaklanjuti**: Contoh perundungan (`Kekerasan dan Perundungan`) atau pungutan tidak resmi dengan `priority: "Tinggi"` dan `status: "Belum Ditindaklanjuti"` untuk blok utama Dashboard.
2. **Keyakinan Rendah / Sedang (`confidenceScore < 0.80`)**: Aduan dengan bahasa singkat agar masuk ke antrean `Perlu verifikasi` pada `ClassificationPage`.
3. **Indikasi Laporan Ganda (`potentialDuplicateOf !== null`)**: Dua aduan dari kanal berbeda (misalnya `WargaKu` dan `SP4N-LAPOR!`) untuk menguji penandaan duplikasi tanpa penggabungan otomatis.
4. **Aduan Belum Terpetakan (`npsn: null, lat: null, lng: null`)**: Laporan tingkat wilayah atau kebijakan kota untuk menguji tab interaktif `Aduan belum terpetakan` di `MapPage`.
5. **Kasus Lintas Instansi (`crossAgency: true`)**: Aduan pungutan atau perundungan yang membutuhkan koordinasi dengan Inspektorat atau DP3APPKB pada `PriorityPage`.
6. **Sekolah dengan Pola Berulang**: Minimal 2 sampai 4 aduan mengarah ke `SMP Negeri 2 Surabaya` (`20532559`) atau `SMP Negeri 1 Surabaya` (`20532613`) agar deteksi pola berulang tampil nyata di peta dan evaluasi.
7. **Kasus Selesai Terverifikasi**: Kasus dengan `status: "Selesai"`, `completionVerification.verified: true`, dan catatan hasil penanganan terisi di `history`.
8. **Kasus Menunggu Konfirmasi & Pengembalian (`Menunggu Konfirmasi`)**: Kasus untuk menguji aturan transisi status (lanjut ke `Selesai` melalui Mandatory Completion Gate atau dikembalikan ke `Dalam Proses` dengan alasan perbaikan).
9. **Sekolah dengan `verificationStatus: "Perlu Verifikasi Koordinat"`**: Minimal 1 data referensi sekolah dengan NPSN resmi Kemendikdasmen yang `coordinateSource`-nya masih menunggu konfirmasi lapangan agar pelacakan sumber koordinat teruji di UI.

## 5. Panduan Migrasi ke Backend Nyata

Saat backend (FastAPI/Flask + Scikit-learn + MySQL) siap:

1. Jangan ubah komponen di `src/pages/` atau `src/components/`.
2. Implementasikan endpoint REST sesuai kontrak di `DATA_CONTRACT.md` dan `DESIGN.md` (`/complaints`, `/complaints/import`, `/complaints/:id/classification`, `/complaints/:id/priority`, `/complaints/:id/status`, `/evaluation`).
3. Pastikan backend menjalankan `CalibratedClassifierCV(LinearSVC(), method="sigmoid")` untuk menghasilkan `confidenceScore` terkalibrasi, serta mengembalikan objek `nlpTrace` dan `priorityBreakdown`.
4. Isi `VITE_API_BASE_URL` di berkas `.env` frontend sehingga `src/services/lenteraApi.js` otomatis beralih dari `mockAdapter` ke `restAdapter`.
