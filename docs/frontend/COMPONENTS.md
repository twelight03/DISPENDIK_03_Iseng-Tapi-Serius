# Components Specification: Standarisasi Komponen LENTERA

Panduan komponen antarmuka yang dapat dipakai ulang (*reusable*) di seluruh 7 halaman LENTERA sesuai sistem desain **Editorial Municipal Blue** (`DESIGN.md`).

## 1. Komponen Shell Navigasi

### `SidebarRail`
- **Lokasi**: Sisi kiri tetap (`w-[248px]`) pada desktop `lg+`, berubah menjadi laci (*drawer*) overlay pada mobile/tablet.
- **Permukaan & Border**: `#F1F4F8` dengan garis kanan `1px solid #D9E0E8`.
- **Grup Navigasi**: 3 kelompok berlabel tenang (`Pemantauan`, `Pengelolaan Aduan`, `Tindak Lanjut & Kebijakan`). Setiap item navigasi menggunakan React Router `<NavLink>` (merender tag semantik `<a href="...">` dengan `aria-current="page"` saat aktif), dengan tinggi minimal `44px` pada mobile dan `38px` pada desktop. Elemen `<button>` hanya digunakan untuk tindakan (membuka modal, menyimpan formulir, mengubah status, membuka laci mobile).
- **Penanda Aktif**: Latar `#FFFFFF`, border `1px solid #D9E0E8`, indikator vertikal kiri `3px solid #163A5F`, teks `SemiBold` `#163A5F`, serta `aria-current="page"`.
- **Aksesibilitas Mobile**: Tombol hamburger di topbar memiliki `aria-expanded`; saat drawer terbuka, tombol `Escape` atau klik backdrop menutup drawer dan mengembalikan fokus ke tombol pembuka.

### `TopUtilityBar`
- **Tinggi**: `56px`, latar `#FFFFFF`, garis bawah `1px solid #D9E0E8`.
- **Komponen Anak**:
  - `GlobalSearch`: input `type="search"` dengan placeholder jelas, dropdown hasil (`role="listbox"` / daftar `<button>`) yang dapat dipilih dengan keyboard, menampilkan ID aduan dalam `IBM Plex Mono`.
  - `SimulationBadge`: tag konstan `DATA SIMULASI` (`#FEF9EC`, teks `#92400E`, border `#FDE68A`, titik `#92400E` `6px` statis tanpa animasi pulse).
  - `RoleSwitcher`: segmented control `role="group"` untuk berpindah antara `Operator` dan `Pimpinan`.

---

## 2. Komponen Tampilan Data

### `KpiStrip`
- **Bentuk**: 1 kontainer horizontal terpadu (`rounded-[8px]`, latar `#FFFFFF`, border `1px solid #D9E0E8`), dibagi secara internal oleh garis vertikal `1px solid #D9E0E8` (`divide-y sm:divide-y-0 sm:divide-x`).
- **Tujuan**: Menghindari repetisi 4 kartu terpisah yang sama rata; menjaga fokus halaman tetap pada keputusan kerja (seperti antrean aduan mendesak).
- **Tipografi**: Label `12px Medium #4B5563`, angka `24px-26px SemiBold tabular-nums #111827`, keterangan pelengkap `12px #596370`.

### `DataTable`
- **Header Tabel**: Latar `#F4F6F9`, teks `12px SemiBold #4B5563`, padding horizontal `16px`, tinggi baris header `38px`.
- **Baris Data**: Latar `#FFFFFF`, garis bawah `1px solid #E5EAF0`, hover `#F8FAFC`. Baris yang dapat diklik memakai `<button>` di kolom utama atau handler keyboard `Enter`/`Space` dengan `:focus-visible`.
- **Responsif**: Dibungkus kontainer `overflow-x-auto` agar tidak pernah menyebabkan horizontal overflow pada layar laptop sempit atau ponsel.
- **Kolom ID & Kode**: Selalu menggunakan `IBM Plex Mono` (`AD-xxxx`, `NPSN`).

### `PriorityBadge`, `StatusBadge`, `ConfidenceTierBadge`
- **Aturan Anti-Slop**: Tidak berbentuk pil kapsul penuh dengan glow. Menggunakan radius `4px`, padding `3px 8px`, titik status statis `6px`, border `1px`, dan teks kontras minimal `6:1`.
- **Pemetaan Warna**:
  - **Prioritas Tinggi / Kritis**: tinta `#B42318`, latar `#FEF3F2`, border `#FECDCA`.
  - **Prioritas Sedang / Keyakinan Sedang**: tinta `#92400E`, latar `#FEF9EC`, border `#FDE68A`.
  - **Selesai / Terverifikasi / Keyakinan Tinggi**: tinta `#0E6245`, latar `#ECFDF5`, border `#A7F3D0`.
  - **Dalam Proses**: tinta `#1D4ED8`, latar `#EFF6FF`, border `#BFDBFE`.
  - **Keyakinan Rendah**: tinta `#B42318`, latar `#FEF3F2`, border `#FECDCA` (wajib disertai teks `Rendah` dan nilai `%`).

---

## 3. Komponen Formulir dan Kontrol Interaktif

- **Label & Input**: Setiap `<input>`, `<select>`, dan `<textarea>` wajib memiliki `<label htmlFor="...">` yang terlihat (bukan placeholder saja).
- **Border Kontrol**: Default `1px solid #758394` (lolos WCAG 1.4.11 non-text contrast `3.87:1` di atas putih), fokus `2px solid #163A5F` (`outline-offset: 2px`).
- **Radius**: `6px` untuk semua tombol, input, select, dan segmented control.
- **Tombol (`Button`)**:
  - **Primary**: Latar `#163A5F`, hover `#0F2A47`, teks `#FFFFFF` (`11.64:1`). Digunakan hanya untuk 1 aksi utama per panel/halaman.
  - **Secondary**: Latar `#FFFFFF`, border `1px solid #758394`, teks `#111827`, hover `#F4F6F9`.
  - **Disabled**: Opasitas `0.55`, `cursor: not-allowed`, disertai pesan alasan di dekat tombol bila terkait validasi (seperti Mandatory Completion Gate).
  - **Tinggi Minimum**: `44px` pada mobile, minimal `36px` pada desktop.

---

## 4. Komponen Khusus Domain LENTERA

### `NlpDisclosurePanel` (Panel Lipat NLP & ML)
- **Elemen Native**: Dibangun menggunakan `<details>` dan `<summary>` agar dapat dibuka-tutup lewat klik maupun keyboard (`Enter`/`Space`) secara bawaan.
- **State Default**: Tertutup (`open={false}`) di **Klasifikasi Aduan** dan `ComplaintDetailDialog` supaya petugas harian langsung melihat hasil akhir tanpa terganggu istilah teknis.
- **Konten Saat Dibuka**:
  1. Ringkasan 6 tahap preprocessing (Case folding, Cleaning, Normalisasi, Tokenisasi, Stopword penjaga kata negasi, Stemming).
  2. Daftar kata kunci dominan beserta bobot `TF-IDF` (`IBM Plex Mono`).
  3. Distribusi probabilitas kategori dari `CalibratedClassifierCV(LinearSVC)` dengan keterangan metode kalibrasi.
  4. Hasil ekstraksi entitas sekolah/lokasi dan skor kemiripan pencocokan `NPSN`.

### `ComplaintDetailDialog`
- **Elemen Native**: `<dialog>` dengan `.showModal()`, backdrop `#111827` opacity `45%`, dapat ditutup lewat tombol `Tutup`, klik backdrop, maupun tombol `Escape`.
- **Isi**: Ringkasan identitas kasus (`ID`, tanggal, kanal), teks asli utuh, kategori & cakupan objek, `NlpDisclosurePanel` (tertutup secara default), rincian skor prioritas 4 faktor, dan riwayat penanganan kronologis.

### `SurabayaMap`
- **Sumber Geografis Resmi**: Menggunakan **Leaflet + OpenStreetMap tiles + batas wilayah kecamatan Surabaya (GeoJSON BPS / BIG)** sehingga posisi kecamatan dan titik koordinat `(lat, lng)` sekolah Kemendikdasmen akurat secara geografis. Dilarang menempatkan koordinat titik peta secara manual hanya untuk dekorasi.
- **Fallback Offline**: Jika tile peta eksternal tidak dapat dimuat (mode offline), gunakan proyeksi matematis langsung dari `(lat, lng)` ke SVG GeoJSON batas kecamatan Surabaya disertai label `Peta skematik offline`.
- **Interaksi**: Setiap marker sekolah mendukung kontrol fokus keyboard (`Tab` + `Enter`) dan `aria-label` berisi nama sekolah, `NPSN`, jumlah aduan, dan prioritas.
- **Popover Detail**: Menampilkan nama sekolah, `NPSN` (`IBM Plex Mono`), kecamatan, jumlah laporan, indikator pola berulang, serta tombol aksi untuk membuka daftar kasus sekolah terkait.

### `Charts` (Recharts)
- **Prinsip Judul**: Setiap judul grafik menyatakan pertanyaan yang dijawabnya (misalnya `Lonjakan aduan bulanan sepanjang 2026 (DATA SIMULASI)`), bukan judul generik seperti `Statistik`.
- **Warna**: Maksimal menggunakan `#163A5F` (utama) dan `#6482A3` (sekunder) di atas garis bantu `#E5EAF0`, dengan label sumbu `#4B5563` agar kontras tetap terjaga.
