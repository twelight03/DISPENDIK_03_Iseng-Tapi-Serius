# Page Specification: Spesifikasi 7 Halaman LENTERA

Rincian struktur antarmuka, kolom tabel, filter, aksi tombol, perbedaan hak peran (`Operator` vs `Pimpinan`), dan panggilan `lenteraApi.js` untuk Global Shell serta 7 halaman aplikasi LENTERA.

## 0. Global App Shell (`App.jsx`)

- **Sidebar Rail (`248px` desktop, drawer mobile)**:
  - Header brand: Logo geometris LENTERA (`#163A5F`), teks `LENTERA`, subjudul `Dispendik Surabaya`.
  - **Navigasi Role-Based menggunakan `<NavLink>` (tag semantik `<a href>` dengan `aria-current="page"`)**:
    - **Mode Operator**: `Dashboard` (`/`), `Pemetaan Aduan` (`/pemetaan`), `Data Aduan` (`/data-aduan`), `Klasifikasi Aduan` (`/klasifikasi`, badge jumlah belum terverifikasi), `Prioritas Penanganan` (`/prioritas`), `Monitoring Tindak Lanjut` (`/monitoring`), `Evaluasi & Laporan` (`/evaluasi`).
    - **Mode Pimpinan**: `Dashboard` (`/`), `Pemetaan Aduan` (`/pemetaan`), `Monitoring Tindak Lanjut` (`/monitoring`), `Evaluasi & Laporan` (`/evaluasi`), dan menu khusus `Data Master` (`/data-master`). Klik logo LENTERA membuka/menutup sidebar pada desktop.
  - Footer rail: `DISPENDIK-03 · Data Simulasi`.
- **Sticky Top Utility Bar (`56px`)**:
  - Tombol menu mobile (`lg:hidden`, `aria-expanded`, menutup dengan `Escape`).
  - Input pencarian global (`Cari ID aduan, sekolah, NPSN, atau topik`) dengan dropdown hasil maksimal 6 baris yang membuka `ComplaintDetailDialog`.
  - Tag status `DATA SIMULASI` + Role Switcher (`Operator` | `Pimpinan`).

---

## 1. Dashboard (`DashboardView.jsx`)

- **Keputusan Utama**: Mengidentifikasi aduan mendesak yang belum tertangani lebih dulu, lalu memantau sebaran dan lonjakan bulanan.
- **API**: `getComplaints()` dan `getEvaluationSummary()`.
- **Blok Konten**:
  1. **Header Halaman**: Judul menyesuaikan peran (`Dashboard Operasional Aduan Pendidikan` untuk Operator; `Ringkasan Eksekutif Pengelolaan Aduan Pendidikan` untuk Pimpinan). Tombol: `Input aduan` (hanya Operator -> `ingestion`) dan `Buka peta penuh` (-> `map`).
  2. **Unified KPI Strip (4 kolom dalam 1 panel bersekat `1px`)**:
     - `Total aduan terhimpun` (data simulasi lintas 4 kanal)
     - `Belum ditindaklanjuti` (subteks jumlah menunggu verifikasi)
     - `Dalam proses` (termasuk menunggu konfirmasi)
     - `Selesai terverifikasi` (persentase penyelesaian)
  3. **Blok Prioritas Utama (Mode Operator): `Aduan Mendesak Perlu Tindakan Segera`**:
     - Menampilkan maksimal 5 kasus dengan `priority === 'Tinggi'` atau kategori `Kekerasan dan Perundungan` / `Pungutan Pendidikan` yang masih berstatus `Belum Ditindaklanjuti`.
     - Kolom/item: `ID Aduan` (`IBM Plex Mono`), sekolah/wilayah, kategori, tag prioritas, ringkasan 1 baris, dan tombol aksi cepat `Tindak lanjuti`.
     - Pada mode `Pimpinan`, posisi teratas difokuskan pada ringkasan peta + tren kota, lalu daftar kasus mendesak tampil di bawahnya.
  4. **Grid Asimetris 2 Kolom (`7fr` : `5fr`)**:
     - Kiri: **Sebaran aduan satuan pendidikan** (peta ringkas Surabaya dengan link `Buka peta penuh`) dan tabel **Aduan terbaru** (`ID`, `Sekolah & NPSN`, `Kategori`, `Prioritas`, `Status`).
     - Kanan: Grafik **Lonjakan aduan bulanan sepanjang 2026 (DATA SIMULASI)** dan daftar **Kategori aduan terbanyak** (horizontal bar tipis + angka `IBM Plex Mono`).

---

## 2. Data Aduan (`IngestionView.jsx`)

- **Keputusan Utama**: Memasukkan laporan baru (manual atau `.csv` / `.xlsx`) dan memvalidasi kelengkapan serta indikasi kemiripan laporan sebelum klasifikasi.
- **API**: `createComplaint(payload)`, `importComplaintsBatch(rows, meta)`, `getComplaints()`.
- **Tata Letak 2 Kolom (`7fr` : `5fr`)**:
  - **Kolom Kiri (Panel Input)**:
    - Segmented toggle: `Input manual` | `Impor CSV / Excel`.
    - **Mode Input Manual**:
      - Pemilih kanal sumber (4 pilihan): `WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, `Pengaduan Sahabat Dispendik`.
      - Field sejajar: `Tanggal laporan` (date/datetime input) dan `ID laporan kanal asli` (opsional).
      - Textarea `Isi laporan warga (teks bebas)` dengan catatan jujur bahwa teks asli pelapor tetap disimpan utuh.
      - Tombol: `Reset formulir` (sekunder) dan `Simpan dan klasifikasikan` (primer, nonaktif jika peran `Pimpinan` dengan pesan `Mode tinjauan pimpinan`).
    - **Mode Impor CSV / Excel**:
      - Dropdown `Sumber kanal berkas` (*Deteksi otomatis dari kolom kanal* atau tetapkan 1 kanal untuk berkas ekspor tunggal tanpa kolom kanal).
      - Input unggah berkas `accept=".csv,.xlsx"` (maks. `5 MB`, maks. `2.000` baris per unggahan). Format `.xls` lama ditolak dengan panduan ekspor ke `.xlsx` / `.csv`.
      - Penanganan sheet `.xlsx`: otomatis membaca sheet pertama; jika workbook memiliki lebih dari 1 sheet, tampilkan dropdown `Pilih sheet` sebelum validasi dijalankan.
      - **Channel Normalizer 10 variabel lintas 4 platform**: otomatis mengenali variasi header Indonesia/Inggris (`Tanggal laporan`, `Isi laporan`, `ID laporan/tiket`, `Nama pelapor`, `Kategori`, `Lokasi kejadian`, `Instansi/OPD tujuan`, `Lampiran`, `Status penanganan`, `Riwayat/percakapan`), menampilkan pratinjau pemetaan kolom, dan menyimpan kolom asing ke `rawPayload`.
      - Dilengkapi tombol `Muat contoh 4 kanal` dan `Unduh template CSV`, serta ringkasan jumlah baris valid vs bermasalah beserta nomor barisnya.
  - **Kolom Kanan (`Antrean Validasi Masuk`)**:
    - Menampilkan daftar laporan yang baru dihimpun lengkap dengan ID internal (`AD-xxxx`), status validasi format, serta penanda **`Diduga mirip AD-xxxx`** jika ada kesamaan kata kunci dan sekolah (tidak digabung otomatis; operator dapat klik untuk meninjau).

---

## 3. Klasifikasi Aduan (`ClassificationView.jsx`)

- **Keputusan Utama**: Memverifikasi atau mengoreksi kategori, subkategori, cakupan objek, dan identitas sekolah/NPSN hasil klasifikasi otomatis.
- **API**: `getComplaints()`, `verifyClassification(id, patch)`.
- **Tata Letak Master-Detail Workbench**:
  - **Panel Kiri (`340px` desktop, antrean triase)**:
    - Tab filter: `Perlu verifikasi`, `Keyakinan rendah/sedang`, `Semua`.
    - Daftar item menampilkan: `ID Aduan`, kanal, tier keyakinan (`Tinggi`, `Sedang`, `Rendah`), dan cuplikan 2 baris teks laporan.
  - **Panel Kanan (Inspektor Verifikasi)**:
    - Header kasus: `ID Aduan`, kanal, tanggal, dan badge tier keyakinan.
    - Teks aduan asli pelapor (read-only, max measure `72ch`).
    - Kontrol koreksi (aktif untuk `Operator`, read-only untuk `Pimpinan`):
      - Select `Kategori Utama` (9 kategori) dan `Subkategori` (dinamis sesuai kategori).
      - Select `Cakupan Objek Aduan` (6 cakupan: Sekolah Spesifik, Beberapa Sekolah, Tingkat Wilayah, Tingkat Kota atau Kebijakan, Instansi atau Layanan, Belum Teridentifikasi).
      - Input pencarian/select `Sekolah & NPSN` dari data referensi Kemendikdasmen.
    - **Panel Lipat Teknis (`<details>` tertutup secara default)**: **`Lihat detail pemrosesan NLP`**:
      - Menampilkan 6 tahap preprocessing, token dominan `TF-IDF`, distribusi probabilitas `CalibratedClassifierCV(LinearSVC)`, serta skor kemiripan pencocokan `NPSN`.
    - Sticky footer bar: `Tandai perlu tinjauan` (sekunder) dan `Konfirmasi hasil` (primer).

---

## 4. Pemetaan Aduan (`MapView.jsx`)

- **Keputusan Utama**: Mendeteksi sekolah dan kecamatan dengan konsentrasi atau pengulangan keluhan tinggi, serta memantau aduan yang belum memiliki identitas sekolah/NPSN.
- **API**: `getComplaints(filters)`.
- **Tata Letak Cartographic + Docked Spatial Inspector**:
  - **Kolom Peta (`8fr`)**:
    - Filter bar atas: dropdown `Kategori`, dropdown `Kecamatan`, periode, dan toggle `Hanya pola berulang (>= 2 kasus)`.
    - Peta Surabaya interaktif berbasis **Leaflet + OpenStreetMap + batas wilayah kecamatan Surabaya (GeoJSON BPS / BIG)** menggunakan koordinat `(lat, lng)` resmi Kemendikdasmen, dengan marker sekolah berukuran proporsional terhadap volume kasus dan warna prioritas.
    - Popover sekolah aktif: nama sekolah (`SMP Negeri 2 Surabaya`), `NPSN` (`20532559`), `kecamatan` (`Krembangan`), jumlah kasus, peringatan pola berulang, dan tombol aksi `Lihat daftar kasus`.
    - Legenda ringkas di sudut bawah peta (`Prioritas tinggi`, `Sedang`, `Rendah`).
  - **Panel Kanan (`4fr`)**:
    - Tab switch: `Terpetakan (Sekolah & Wilayah)` | **`Aduan belum terpetakan`**.
    - Tab `Terpetakan`: peringkat sekolah berpola berulang + bar sebaran per kecamatan.
    - Tab **`Aduan belum terpetakan`**: daftar interaktif laporan tanpa NPSN/koordinat yang tetap bisa difilter per kategori dan kecamatan serta diklik untuk melihat detailnya (tanpa dipaksakan titik peta).

---

## 5. Prioritas Penanganan (`PriorityView.jsx`)

- **Keputusan Utama**: Mengaudit rumus dan alasan skor prioritas 4 faktor sebelum menetapkan tingkat prioritas final.
- **API**: `getComplaints()`, `updatePriority(id, payload)`.
- **Tata Letak Split Queue + Criteria Inspector**:
  - **Kolom Kiri (Antrean Terurut Skor)**:
    - Filter cepat: `Semua`, `Prioritas tinggi`, `Lintas instansi`.
    - Tabel kolom: `ID`, `Sekolah / Cakupan`, `Kategori`, `Skor` (`IBM Plex Mono`), `Prioritas`, `Kewenangan`.
  - **Kolom Kanan (Audit Skor dan Penetapan)**:
    - Header kasus + banner kewenangan (penanda jelas bila kategori termasuk **Koordinasi Lintas Instansi** seperti Inspektorat, DP3APPKB, atau Dinas Sosial).
    - **Kotak Rumus Transparan**: `Skor = 0.35 x Urgensi + 0.30 x Dampak + 0.20 x Frekuensi + 0.15 x Kewenangan`.
    - **Rincian 4 Faktor**: Setiap faktor menampilkan bar nilai (`0-100`) dan satu baris alasan nyata (contoh: `Frekuensi 85: terdapat 4 aduan serupa dalam 30 hari di SMPN 2 Surabaya`).
    - Rekomendasi sistem + kontrol penyesuaian prioritas oleh operator (`Tinggi`, `Sedang`, `Rendah`) + tombol `Simpan prioritas` dan catatan kewenangan akhir tetap di petugas Dispendik.

---

## 6. Monitoring Tindak Lanjut (`MonitoringView.jsx`)

- **Keputusan Utama**: Menugaskan unit pelaksana, memantau waktu respons, dan memastikan kasus hanya ditutup setelah ada catatan serta verifikasi penyelesaian.
- **API**: `getComplaints()`, `updateStatus(id, payload)`.
- **Tata Letak Status Tabs + Table + Action Inspector**:
  - **Tab Status**: `Belum Ditindaklanjuti`, `Dalam Proses`, `Menunggu Konfirmasi`, `Selesai`, `Semua` (masing-masing menampilkan jumlah item).
  - **Tabel Pelacakan**: `ID`, `Sekolah / Objek`, `Unit Penanggung Jawab` (`assignedUnit`), `Waktu Respons` (`responseHours`), `Status` (`status`).
  - **Panel Aksi Tindak Lanjut**:
    - Select `Unit Penanggung Jawab` (Bidang Sarpras, Tim SPMB, Bidang GTK, Bidang Kurikulum, Koordinasi DP3APPKB/Inspektorat/Dinsos).
    - Segmented control status yang mematuhi **Aturan Transisi Status (`DATA_CONTRACT.md`)**: opsi target yang tidak diizinkan dari status aktif ditampilkan `disabled` dengan keterangan aturan urutan:
      - `Belum Ditindaklanjuti` -> `Dalam Proses`: wajib memilih `Unit Penanggung Jawab`.
      - `Dalam Proses` -> `Menunggu Konfirmasi`: wajib mengisi `Catatan perkembangan / hasil penanganan`.
      - `Menunggu Konfirmasi` -> `Selesai`: wajib memenuhi **Mandatory Completion Gate**.
      - `Menunggu Konfirmasi` -> `Dalam Proses` *(pengembalian / perbaikan)*: wajib mengisi `Alasan pengembalian` yang tercatat ke riwayat audit.
      - Saat berstatus `Selesai`: kontrol perubahan status dikunci (*read-only*) pada alur normal disertai catatan bahwa kasus berulang dicatat sebagai aduan baru.
    - Textarea `Catatan perkembangan / hasil penanganan` (atau field alasan pengembalian saat mengembalikan ke `Dalam Proses`).
    - **Mandatory Completion Gate (khusus saat memilih status `Selesai`)**:
      - Wajib mengisi `Catatan hasil penanganan` (tidak boleh kosong).
      - Wajib mencentang checkbox `Saya mengonfirmasi hasil penanganan telah diverifikasi sesuai laporan`.
      - Tombol `Simpan pembaruan` dalam keadaan `disabled` dengan teks petunjuk validasi hingga kedua syarat terpenuhi.
    - **Riwayat Penanganan**: Daftar kronologis berisi waktu, aktor, dan catatan setiap perubahan.

---

## 7. Evaluasi dan Laporan (`EvaluationView.jsx`)

- **Keputusan Utama**: Mengukur kinerja penanganan layanan, mengidentifikasi masalah berulang, menyusun rekomendasi perbaikan, dan mengaudit performa model NLP secara terpisah.
- **API**: `getEvaluationSummary(period)`.
- **Struktur 2 Tab**:
  - **Tab 1: `Kinerja Layanan & Rekomendasi` (Default)**:
    - Header dengan pemilih periode, label konsisten **`DATA SIMULASI`**, dan tombol `Unduh laporan CSV` / `Cetak ringkasan PDF` (output unduhan juga menyertakan header `DATA SIMULASI`).
    - **Strip 5 Indikator Kinerja** (sesuai proposal halaman 18): Jumlah ditindaklanjuti, Jumlah belum selesai, Rata-rata waktu penanganan, Jumlah aduan berulang, Persentase penyelesaian terverifikasi.
    - **Tabel Pola Permasalahan Berulang**: Sekolah/wilayah, kategori dominan, jumlah kasus, dan status rata-rata.
    - **Draf Rekomendasi Perbaikan Berbasis Data**: Daftar rekomendasi terstruktur yang diturunkan langsung dari data kategori dan lokasi dominan, disertai catatan tata kelola bahwa keputusan akhir tetap berada pada Dinas Pendidikan Kota Surabaya.
  - **Tab 2: `Kinerja Model NLP` (Sekunder, dengan label `DATA SIMULASI`)**:
    - 4 metrik evaluasi model: `Macro F1-Score`, `Accuracy`, `Precision`, `Recall` (menggunakan `IBM Plex Mono`).
    - Ringkasan temuan **Confusion Matrix** (pasangan kategori yang paling sering tertukar akibat kemiripan kosakata, seperti `Pungutan Pendidikan` dan `Administrasi Pendidikan`).
    - Progres pemeriksaan sampel berkala oleh operator untuk menjaga mutu klasifikasi.

---

## 8. Data Master Khusus Pimpinan (`MasterDataPage.jsx`, `/data-master`)

- **Keputusan Utama**: Mengelola daftar **Unit Penanggung Jawab** dan **Daftar Kecamatan Surabaya** secara mandiri oleh peran `Pimpinan` agar otomatis tersinkronisasi ke halaman `Monitoring Tindak Lanjut` dan `Pemetaan Aduan`.
- **Akses**: Hanya tampil di sidebar dan dapat diakses pada mode `Pimpinan` (beralih ke `Operator` otomatis mengarahkan ke Dashboard).
- **Fitur CRUD**: Tambah, edit inline, dan hapus item (dengan validasi duplikat dan proteksi minimal 1 item tersisa), disertai catatan sinkronisasi batas poligon GeoJSON BPS (31 kecamatan bawaan).
