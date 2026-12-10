# LENTERA: Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan

Prototipe aplikasi web untuk penghimpunan, klasifikasi otomatis berbasis NLP dan Machine Learning, pemetaan geospasial satuan pendidikan (NPSN), penetapan prioritas, pemantauan tindak lanjut, serta evaluasi kebijakan aduan pendidikan di Dinas Pendidikan Kota Surabaya.

## Identitas Proyek

- **Nama Solusi**: LENTERA (Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan)
- **Ajang dan Kode Tantangan**: Surabaya Innovathon 2026 (Tahap Audisi), Kode Masalah `DISPENDIK-03`
- **Pemilik Masalah**: Pemerintah Kota Surabaya (Dinas Pendidikan Kota Surabaya)
- **Nama Tim**: Iseng Tapi Serius (Universitas Kuningan)
- **Ketua Tim**: Dafa Fadhlurrahman
- **Anggota Tim**: Lingga Muhamad Asayu, Dea Puspitasari, Zakiatul Mustafidah

## Indeks Dokumentasi Spesifikasi

Seluruh spesifikasi frontend dan kontrak integrasi backend disusun dalam 10 dokumen berikut:

| Dokumen | Cakupan |
|---|---|
| `README.md` | Identitas proyek, teknologi, struktur folder, instalasi, dan cara menjalankan aplikasi. |
| `ARCHITECTURE.md` | Struktur folder, hubungan antarkomponen, state management, React Router, dan integrasi service. |
| `DATA_CONTRACT.md` | Sumber kebenaran struktur data, enum resmi, format tanggal, relasi sekolah, dan aturan validasi. |
| `DESIGN.md` | Sistem desain Editorial Municipal Blue, token CSS, tipografi, aturan anti-slop, dan kontrak API. |
| `PRD.md` | Tujuan produk, latar belakang masalah, persona, kebutuhan fungsional, non-fungsional, dan batasan. |
| `USER_FLOW.md` | Alur kerja pengguna dari masuk peran hingga penutupan kasus dan pelaporan evaluasi. |
| `PAGE_SPECIFICATION.md` | Rincian tata letak, kolom tabel, filter, tombol aksi, dan aturan validasi untuk 7 halaman. |
| `COMPONENTS.md` | Standarisasi komponen UI (sidebar `<NavLink>`, modal, tabel, form, badge, panel lipat NLP, peta, grafik). |
| `MOCK_DATA.md` | Struktur data simulasi selama frontend belum terhubung backend dan panduan migrasi API. |
| `INTERACTION_STATES.md` | Matriks kondisi loading, empty, error, success, disabled, keyboard navigation, dan responsivitas. |

## Stack Teknologi Frontend

Berdasarkan `package.json` proyek:

- **Framework UI & Routing**: React `^19.3.1` + React Router (`react-router-dom`)
- **Build Tool & Dev Server**: Vite `^8.4.1` (`@vitejs/plugin-react` `^6.3.1`)
- **Styling**: Tailwind CSS `^4.3.5` (`@tailwindcss/vite` `^4.3.5`)
- **Peta Geospasial**: Leaflet + OpenStreetMap + GeoJSON batas wilayah Surabaya (BPS / BIG)
- **Impor Spreadsheet**: Parser `.csv` dan `.xlsx` (seperti SheetJS / `xlsx` di frontend atau `openpyxl` di backend, dengan pemilihan sheet dan batas `5 MB`)
- **Visualisasi Grafik**: Recharts `^3.11.3`
- **Ikon**: Lucide React `^1.88.0` (dipakai secara selektif dengan label teks jelas sesuai `DESIGN.md`)
- **Tipografi**: `Public Sans` (UI dan teks laporan) + `IBM Plex Mono` (khusus ID aduan, NPSN, koordinat, dan metrik teknis)

## Struktur Direktori Target

```text
src/
├── components/           # Komponen antarmuka terstandar (Badges, SurabayaMap, ComplaintDetailDialog, dll.)
├── data/                 # Data simulasi dan referensi lokal (referenceData.js, mockComplaints.js)
├── services/             # Layer abstraksi API siap backend (lenteraApi.js)
├── utils/                # Helper pemrosesan lokal & kalkulasi prioritas (lenteraEngine.js)
├── views/                # 7 halaman utama sesuai alur LENTERA
│   ├── DashboardView.jsx
│   ├── IngestionView.jsx
│   ├── ClassificationView.jsx
│   ├── MapView.jsx
│   ├── PriorityView.jsx
│   ├── MonitoringView.jsx
│   └── EvaluationView.jsx
├── App.jsx               # Shell navigasi, topbar, role switcher, dan routing tampilan
├── index.css             # Token CSS Editorial Municipal Blue (:root) dan utilitas dasar
└── main.jsx              # Entry point React
```

## Instalasi dan Menjalankan Aplikasi

1. Pastikan **Node.js** (disarankan versi 20 LTS atau lebih baru) sudah terpasang.
2. Pasang dependensi proyek:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan lokal:
   ```bash
   npm run dev
   ```
4. Buka URL lokal yang tampil di terminal (umumnya `http://localhost:5173`).
5. Untuk membangun berkas produksi (*production build*):
   ```bash
   npm run build
   npm run preview
   ```

## Konfigurasi Koneksi Backend (Opsional)

Frontend dirancang **frontend-first** melalui `src/services/lenteraApi.js`:

- **Mode Simulasi (default)**: Saat `VITE_API_BASE_URL` tidak diatur, aplikasi otomatis memakai adapter data simulasi lokal (`src/data/mockComplaints.js` dan `src/utils/lenteraEngine.js`).
- **Mode Backend Terintegrasi**: Buat berkas `.env` di root proyek dan isi URL backend (misalnya FastAPI/Flask + Scikit-learn `TfidfVectorizer` + `CalibratedClassifierCV(LinearSVC)` + MySQL). Untuk data referensi sekolah, sinkronkan berkas unduhan resmi `CSV/XLSX/JSON` dari Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan ke tabel master `schools` (karena tidak tersedia endpoint REST publik langsung):
  ```env
  VITE_API_BASE_URL=http://localhost:8000/api/v1
  ```

## Catatan Data Simulasi

Seluruh data aduan, jumlah laporan, pemetaan, dan angka evaluasi yang tampil pada tahap prototipe adalah **DATA SIMULASI** untuk keperluan demonstrasi alur kerja dan uji solusi, bukan statistik aktual pengaduan masyarakat Pemerintah Kota Surabaya.
