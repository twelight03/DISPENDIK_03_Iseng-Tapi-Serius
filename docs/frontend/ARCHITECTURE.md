# Architecture: Arsitektur Frontend LENTERA

Dokumen ini menjelaskan struktur folder, tanggung jawab tiap lapisan, manajemen state, routing semantik, hubungan antarkomponen, dan integrasi service backend pada aplikasi web LENTERA.

## 1. Prinsip Arsitektur

- **Pemisahan Tanggung Jawab (Separation of Concerns)**: Komponen UI tidak boleh memanggil `fetch()` secara langsung, tidak boleh mengimpor array data mentah (`mockComplaints.js`), dan tidak boleh menanamkan logika transformasi bisnis di dalam JSX.
- **Single Source of Truth**: Seluruh bentuk payload, enum, dan aturan validasi mengikuti `DATA_CONTRACT.md`.
- **Frontend-First, Backend-Ready**: Seluruh komunikasi data melewati `src/services/lenteraApi.js` sehingga perpindahan dari mode simulasi lokal ke REST API Python/MySQL hanya membutuhkan pengaturan `VITE_API_BASE_URL`.

## 2. Struktur Folder dan Tanggung Jawab

```text
src/
├── components/              # Komponen antarmuka murni & dapat dipakai ulang (tanpa API call langsung)
│   ├── layout/              # AppShell, SidebarRail (<NavLink>), TopUtilityBar, GlobalSearch, RoleSwitcher
│   ├── feedback/            # LoadingSkeleton, EmptyState, ErrorBanner, StatusToast
│   ├── badges/              # PriorityBadge, StatusBadge, ConfidenceTierBadge, SimulationBadge
│   ├── nlp/                 # NlpDisclosurePanel (<details> 6 tahap + TF-IDF + SVM terkalibrasi + NER)
│   ├── map/                 # SurabayaMap (Leaflet + OpenStreetMap + GeoJSON BPS/BIG)
│   └── ComplaintDetailDialog.jsx
├── pages/                   # 7 komponen halaman utama yang dipetakan ke React Router
│   ├── DashboardPage.jsx
│   ├── IngestionPage.jsx
│   ├── ClassificationPage.jsx
│   ├── MapPage.jsx
│   ├── PriorityPage.jsx
│   ├── MonitoringPage.jsx
│   └── EvaluationPage.jsx
├── context/                 # Context global ringan (RoleContext: operator | pimpinan)
├── hooks/                   # Custom hooks penghubung UI ke lenteraApi (useComplaints, useEvaluation)
├── services/                # Layer akses data & normalisasi skema sesuai DATA_CONTRACT.md
│   ├── lenteraApi.js        # Router otomatis antara mockAdapter dan restAdapter
│   ├── mockAdapter.js       # Implementasi simulasi lokal (saat VITE_API_BASE_URL kosong)
│   ├── restAdapter.js       # Implementasi HTTP fetch ke backend REST API
│   └── normalizers.js       # Penjamin bentuk record kanonik (termasuk fallback field lama)
├── utils/                   # Logika bisnis murni (kalkulasi prioritas 4 kriteria, parser CSV/XLSX, state machine status, format tanggal)
├── data/                    # Data simulasi dan referensi lokal (referenceData.js, mockComplaints.js)
├── App.jsx                  # Konfigurasi BrowserRouter, Routes, dan RoleProvider
├── index.css                # Token CSS Editorial Municipal Blue (:root) dan aturan aksesibilitas dasar
└── main.jsx                 # Entry point React
```

## 3. Aliran Data dan Hubungan Antarkomponen

```text
[Page Component (src/pages/*)]
       |
       +--> Membaca peran aktif dari [RoleContext]
       +--> Memanggil custom hook [useComplaints / useEvaluation]
                  |
                  v
           [lenteraApi.js]
            |           |
   (tanpa env URL)   (dengan VITE_API_BASE_URL)
            |           |
            v           v
     [mockAdapter]   [restAdapter (fetch JSON)]
            |           |
            +-----+-----+
                  v
           [normalizers.js] ---> Menjamin bentuk sesuai DATA_CONTRACT.md
                  |
                  v
[UI Pure Components (src/components/*)] <--- Props data terstandar + callback aksi
```

## 4. Routing Semantik (React Router)

Navigasi antarhalaman menggunakan `react-router-dom` (`BrowserRouter`, `Routes`, `Route`, `NavLink`). Item menu sidebar wajib dirender sebagai `<NavLink>` (menghasilkan tag semantik `<a href="...">` dengan `aria-current="page"` saat aktif), sedangkan `<button>` hanya dipakai untuk tindakan (buka modal, simpan formulir, ubah status, buka laci mobile).

| Rute URL | Label Menu (`<NavLink>`) | Peran Diizinkan | Halaman Target |
|---|---|---|---|
| `/` | `Dashboard` | Operator & Pimpinan | `DashboardPage.jsx` |
| `/pemetaan` | `Pemetaan Aduan` | Operator & Pimpinan | `MapPage.jsx` |
| `/data-aduan` | `Data Aduan` | Khusus Operator | `IngestionPage.jsx` |
| `/klasifikasi` | `Klasifikasi Aduan` | Khusus Operator | `ClassificationPage.jsx` |
| `/prioritas` | `Prioritas Penanganan` | Khusus Operator | `PriorityPage.jsx` |
| `/monitoring` | `Monitoring Tindak Lanjut` | Operator & Pimpinan *(read-only Pimpinan)* | `MonitoringPage.jsx` |
| `/evaluasi` | `Evaluasi & Laporan` | Operator & Pimpinan | `EvaluationPage.jsx` |
| `/data-master` | `Data Master` | Khusus Pimpinan *(CRUD Unit & Kecamatan)* | `MasterDataPage.jsx` |

- Rute tidak dikenal (`*`) diarahkan dengan aman ke `/` atau tampilan `404` ringan dengan tautan kembali ke Dashboard.
- Modal detail kasus (`ComplaintDetailDialog`) tetap dapat dipicu dari halaman mana pun tanpa merusak rute aktif.

## 5. Manajemen State

State aplikasi dibagi menjadi 4 kategori tegas agar tidak tercampur:

1. **URL / Navigation State**: Dikelola oleh React Router (halaman aktif, query filter peta atau tab status via `useSearchParams` bila diperlukan).
2. **Server / Async State (`useComplaints`, `useEvaluation`)**: Menyimpan `items`, `isLoading`, `error`, `isSimulation`, serta fungsi mutasi (`createComplaint`, `verifyClassification`, `updatePriority`, `updateStatus`). Wajib menangani state `loading`, `empty`, dan `error`.
3. **Global UI Context (`RoleContext`)**: Menyimpan peran aktif (`operator` atau `pimpinan`) dan fungsi pengalihnya. (Saat autentikasi backend diaktifkan, peran dibaca dari sesi pengguna/JWT, bukan pengalih bebas).
4. **Local Component State**: State sesaat di dalam satu komponen saja (isi draft form input, checkbox Mandatory Completion Gate, toggle panel lipat `<details>`, drawer mobile terbuka/tertutup).

## 6. Pemisahan UI, Business Logic, dan Data

- **UI (`src/components/`, `src/pages/`)**: Hanya merender markup semantik, styling Tailwind + token CSS, dan memanggil callback.
- **Business Logic (`src/utils/`)**:
  - `priorityCalculator.js`: Menghitung skor berbobot (`0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan`) dan menghasilkan alasan per faktor.
  - `spreadsheetParser.js`: Memparsing dan memvalidasi berkas `.csv` serta `.xlsx` (termasuk pemilihan sheet, batas `5 MB` / `2.000` baris, *Channel Normalizer* otomatis untuk 10 variabel lintas 4 platform Indonesia/Inggris, pemilih kanal default untuk ekspor tunggal, penyimpanan kolom tambahan ke `rawPayload`, dan template CSV).
  - `statusTransition.js`: Menjaga aturan urutan transisi status sesuai state machine di `DATA_CONTRACT.md` (termasuk validasi pengembalian ke `Dalam Proses` dan Mandatory Completion Gate ke `Selesai`).
  - `formatters.js`: Memformat tanggal ISO-8601 ke format Indonesia (`Intl.DateTimeFormat('id-ID')`) dan angka tabular.
- **Data Access (`src/services/`)**: Mengisolasi format HTTP request/response dan validasi payload agar backend dapat diganti atau diperbarui tanpa menyentuh JSX.

## 7. Strategi Integrasi Service Backend

1. `lenteraApi.js` memeriksa `import.meta.env.VITE_API_BASE_URL`.
2. Seluruh respons dari `restAdapter` diproses melalui `normalizers.js` sebelum diserahkan ke hooks, memastikan field `confidenceScore` (0.0 sampai 1.0), `reportedAt` (ISO-8601), `assignedUnit`, dan `priorityBreakdown` selalu seragam.
3. Metadata `{ isSimulation: boolean }` selalu disertakan di respons agar komponen `SimulationBadge` dan header ekspor laporan menampilkan label **`DATA SIMULASI`** secara otomatis saat berjalan di mode simulasi.
4. **Sinkronisasi Master Data Sekolah**: Karena **Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan** menyediakan unduhan berkala (`CSV`, `XLSX`, `PDF`, `JSON`) tanpa endpoint REST publik langsung, tabel `schools` di backend (dan `src/data/referenceData.js` di prototipe) disinkronkan melalui skrip/impor berkala beserta metadata `source`, `coordinateSource`, `lastVerifiedAt`, dan `verificationStatus`.
