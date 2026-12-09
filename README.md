# LENTERA: Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan

Prototipe aplikasi web pengelolaan dan analisis aduan pendidikan untuk **Dinas Pendidikan Kota Surabaya** pada ajang **Surabaya Innovathon 2026** (Kode Masalah: `DISPENDIK-03`).

LENTERA dirancang sebagai platform internal pendukung pengambilan keputusan (*decision support system*) untuk menghimpun laporan lintas 4 kanal resmi (**WargaKu**, **SP4N-LAPOR!**, **Hotline Lapor Cak Eri**, dan **Pengaduan Sahabat Dispendik**), mengklasifikasikan topik aduan berbasis NLP & Machine Learning, memetakan sebaran satuan pendidikan berbasis **NPSN**, menghitung rekomendasi prioritas, memantau tindak lanjut, hingga menyajikan evaluasi kinerja layanan.

> **Catatan Data Simulasi:** Seluruh data aduan, statistik, peta sebaran, dan angka evaluasi pada tahap prototipe ini adalah **DATA SIMULASI** untuk keperluan demonstrasi dan uji solusi, bukan statistik aktual pengaduan masyarakat Pemerintah Kota Surabaya.

---

## Identitas Tim

- **Kode & Judul Masalah:** `DISPENDIK-03` - Aduan layanan pendidikan dan penerimaan siswa tidak terpetakan
- **Nama Tim:** Iseng Tapi Serius
- **Instansi:** Universitas Kuningan
- **Ketua Tim:** Dafa Fadhlurrahman
- **Anggota Tim:** Lingga Muhamad Asayu, Dea Puspitasari, Zakiatul Mustafidah

---

## Fitur Prototipe Frontend

Aplikasi menyediakan **7 halaman inti** sesuai alur LENTERA ditambah **Data Master khusus Pimpinan** dengan navigasi *Role-Based Sidebar* (`Operator` | `Pimpinan`):

1. **Dashboard (`/`)**: Strip 4 KPI terpadu, peta ringkas Surabaya, grafik tren bulanan 2026 + kategori terbanyak, strip ringkasan 4 kanal interaktif, dan tabel aduan ringkas yang dapat diklik untuk membuka modal detail lengkap.
2. **Pemetaan Aduan (`/pemetaan`)**: Peta interaktif Surabaya (Leaflet + OpenStreetMap monokrom tanpa API key + batas resmi 31 kecamatan GeoJSON BPS kode `3578`), filter kecamatan/kategori/jenjang (`SD`/`SMP`/`SMA`), filter lanjutan (prioritas, periode, pola berulang `>= 2`), mode *Titik Sekolah* & *Kepadatan Kecamatan*, daftar lengkap kasus sekolah terpilih, serta tab **`Belum terpetakan`** untuk aduan tanpa NPSN.
3. **Data Aduan (`/data-aduan`)**: Input manual lintas 4 kanal, impor batch `.csv` & `.xlsx` (SheetJS, dukungan multi-sheet, batas `5 MB` / `2.000` baris, validasi header & baris), serta *Antrean Validasi Masuk* dengan penandaan indikasi laporan ganda tanpa penggabungan otomatis.
4. **Klasifikasi Aduan (`/klasifikasi`)**: Meja triase *Human-in-the-Loop* untuk verifikasi dan koreksi 9 kategori utama, subkategori dinamis, 6 cakupan objek, pencocokan sekolah/NPSN Kemendikdasmen, serta panel lipat 4 lapis NLP (6 tahap preprocessing penjaga kata negasi, TF-IDF, probabilitas `CalibratedClassifierCV(LinearSVC)`, dan NER/NPSN).
5. **Prioritas Penanganan (`/prioritas`)**: Antrean terurut skor prioritas, kotak rumus transparan (`0.35 * Urgensi + 0.30 * Dampak + 0.20 * Frekuensi + 0.15 * Kewenangan`), penanda koordinasi lintas instansi (`DP3APPKB`, `Inspektorat`, `Dinas Sosial`), dan penetapan prioritas akhir oleh operator.
6. **Monitoring Tindak Lanjut (`/monitoring`)**: Penugasan unit penanggung jawab, pelacakan SLA waktu respons, *Status State Machine* berurutan (`Belum Ditindaklanjuti` -> `Dalam Proses` -> `Menunggu Konfirmasi` -> `Selesai`), **Mandatory Completion Gate** (catatan hasil + konfirmasi verifikasi wajib sebelum `Selesai`), dan riwayat audit kronologis.
7. **Evaluasi & Laporan (`/evaluasi`)**: 5 indikator kinerja layanan, tabel pola permasalahan berulang, draf rekomendasi perbaikan berbasis data, ekspor laporan `.csv` berlabel `DATA SIMULASI`, cetak ringkasan, serta tab **Kinerja Model NLP** (`Macro F1-Score`, `Accuracy`, `Precision`, `Recall`, *Confusion Matrix*, dan progres audit operator).
8. **Data Master Khusus Pimpinan (`/data-master`)**: Pengelolaan CRUD **Unit Penanggung Jawab** dan **Daftar Kecamatan Surabaya** yang tersinkronisasi langsung ke halaman Monitoring dan Pemetaan.

---

## Stack Teknologi

- **Frontend (`frontend/`)**:
  - React `19` + React Router `7`
  - Vite `6` + Tailwind CSS `4`
  - Leaflet + OpenStreetMap + GeoJSON Batas Wilayah Surabaya (`3578`)
  - Recharts (visualisasi tren bulanan & analitik)
  - SheetJS (`xlsx`) untuk parsing `.csv` dan `.xlsx`
  - Lucide React (ikon antarmuka)
- **Backend (Rencana Tahap Berikutnya - `backend/`)**:
  - Python FastAPI + Scikit-learn (`TfidfVectorizer` + `CalibratedClassifierCV(LinearSVC)`) + MySQL

---

## Struktur Direktori

```text
DISPENDIK - 03/
├── frontend/
│   ├── public/data/
│   │   └── surabaya-kecamatan.geojson   # Batas resmi 31 kecamatan Surabaya (BPS 3578)
│   ├── src/
│   │   ├── components/                  # AppShell, ComplaintDetailDialog, Badges, Map, NLP Panel
│   │   ├── context/                     # RoleContext (operator | pimpinan)
│   │   ├── data/                        # Data simulasi & referensi NPSN Kemendikdasmen
│   │   ├── pages/                       # 7 halaman inti + MasterDataPage
│   │   ├── services/                    # lenteraApi.js (mockAdapter & restAdapter siap backend)
│   │   └── utils/                       # lenteraEngine.js, spreadsheetParser.js, statusTransition.js
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## Cara Menjalankan Secara Lokal

1. Pastikan **Node.js** versi 20 LTS atau lebih baru sudah terpasang.
2. Masuk ke folder `frontend` dan pasang dependensi:
   ```bash
   cd frontend
   npm install
   ```
3. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
4. Buka browser ke `http://localhost:5173`.
5. Untuk membangun versi produksi:
   ```bash
   npm run build
   npm run preview
   ```

---

## Integrasi Backend (Opsional)

Secara default, aplikasi berjalan dalam **mode simulasi lokal** melalui `frontend/src/services/lenteraApi.js`. Saat backend REST API (FastAPI + Scikit-learn + MySQL) siap, buat berkas `frontend/.env` dan atur URL API berikut:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```
