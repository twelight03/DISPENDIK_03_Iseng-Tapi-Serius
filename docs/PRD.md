# Product Requirements Document (PRD): LENTERA

Dokumen kebutuhan produk untuk **LENTERA (Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan)** pada tantangan **DISPENDIK-03**, Surabaya Innovathon 2026.

## 1. Tujuan Produk

LENTERA adalah platform pendukung pengelolaan dan analisis aduan pendidikan internal untuk Dinas Pendidikan Kota Surabaya. Sistem ini menghubungkan proses penghimpunan laporan lintas kanal, klasifikasi topik berbasis Natural Language Processing (NLP) dan Machine Learning, pemetaan geospasial berbasis satuan pendidikan (NPSN), rekomendasi prioritas, pemantauan tindak lanjut, hingga penyusunan evaluasi kebijakan berbasis data.

LENTERA **tidak menggantikan** kanal pengaduan publik yang sudah berjalan (WargaKu, SP4N-LAPOR!, Hotline Lapor Cak Eri, dan Pengaduan Sahabat Dispendik), melainkan menghimpun dan mengolah data dari kanal tersebut menjadi informasi terstruktur untuk petugas dan pimpinan Dispendik.

## 2. Latar Belakang Masalah

Berdasarkan brief tantangan DISPENDIK-03 dan dokumen proposal:

- Pemerintah Kota Surabaya mencatat menerima 13.091 aduan masyarakat lintas sektor hingga akhir Juli 2026 melalui ekosistem kanal pengaduan yang tersedia, namun laporan terkait pendidikan belum terpilah terstruktur berdasarkan jenis persoalan, satuan pendidikan, maupun sebaran wilayah.
- **Fragmentasi pencatatan lintas kanal**: Format pencatatan tiap kanal berbeda sehingga menyulitkan penelusuran riwayat dan deteksi laporan ganda.
- **Ketiadaan standardisasi taksonomi dan identitas sekolah**: Isi laporan berbentuk teks bebas dengan singkatan atau variasi penulisan nama sekolah tanpa kewajiban mencantumkan Nomor Pokok Sekolah Nasional (NPSN).
- **Keterbatasan pemetaan spasial**: Pola keluhan berulang pada sekolah atau kecamatan tertentu sulit terdeteksi secara dini.
- **Tindak lanjut belum terhubung dengan evaluasi**: Waktu respons, status penanganan, dan eskalasi lintas instansi belum tercatat dalam satu alur pemantauan terukur.

## 3. Pengguna dan Peran (Persona)

1. **Operator Pengelola Aduan Dispendik (`operator`)**
   - Menginput laporan manual dan mengimpor berkas CSV/Excel.
   - Memeriksa laporan yang ditandai memiliki indikasi kemiripan/duplikasi.
   - Memverifikasi hasil klasifikasi NLP dan pencocokan NPSN (khususnya tingkat keyakinan Sedang dan Rendah).
   - Menetapkan prioritas akhir, menugaskan unit penanggung jawab, memperbarui status penanganan, dan memverifikasi penyelesaian kasus.
2. **Pimpinan / Pengambil Keputusan (`pimpinan`)**
   - Memantau ringkasan eksekutif, tren bulanan, serta peta sebaran dan pola berulang sekolah/wilayah.
   - Menelaah indikator kinerja penanganan (waktu respons, persentase penyelesaian terverifikasi) dan draf rekomendasi perbaikan layanan sebagai bahan perumusan kebijakan.
   - Akses bersifat tinjauan (*read-only* terhadap mutasi operasional harian agar pemisahan wewenang terjaga).

## 4. Kebutuhan Fungsional (7 Modul Inti)

| Kode | Modul | Kebutuhan Fungsional Utama |
|---|---|---|
| `FR-01` | Dashboard | Menampilkan ringkasan KPI terpadu, blok **Aduan Mendesak Perlu Tindakan Segera** di posisi prioritas untuk Operator, peta sebaran ringkas, tren bulanan 2026, dan distribusi kategori terbanyak. |
| `FR-02` | Data Aduan | Mendukung input manual 4 kanal (`WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, `Pengaduan Sahabat Dispendik`), impor berkas `.csv` dan `.xlsx` (termasuk pemilihan sheet bila multi-sheet, batas `5 MB` / `2.000` baris, validasi header wajib `channel`, `reportedAt`, `rawText`), pemberian ID internal (`AD-xxxx`), dan penandaan indikasi laporan ganda tanpa penggabungan paksa. |
| `FR-03` | Klasifikasi Aduan | Memproses teks aduan ke dalam 9 kategori utama dan subkategori, mengidentifikasi cakupan objek (Sekolah Spesifik, Beberapa Sekolah, Tingkat Wilayah, Tingkat Kota atau Kebijakan, Instansi atau Layanan, Belum Teridentifikasi), mencocokkan nama sekolah ke NPSN, serta menampilkan tingkat keyakinan terkalibrasi (**Tinggi 80-100%**, **Sedang 60-79%**, **Rendah 0-59%**). Detail teknis preprocessing, TF-IDF, probabilitas SVM, dan NER disediakan dalam panel lipat (`<details>`). |
| `FR-04` | Pemetaan Aduan | Memvisualisasikan persebaran aduan berdasarkan lokasi sekolah (NPSN dan koordinat) dengan filter kategori, kecamatan, dan pola berulang, serta menyediakan tab/daftar khusus **`Aduan belum terpetakan`** agar laporan tanpa NPSN tetap dianalisis tanpa dipaksakan titik koordinat. |
| `FR-05` | Prioritas Penanganan | Menghitung skor rekomendasi prioritas berdasarkan 4 kriteria transparan (`0.35 x Urgensi + 0.30 x Dampak + 0.20 x Frekuensi + 0.15 x Kewenangan`) beserta alasan per faktor, menandai kasus di luar kewenangan Dispendik (lintas instansi), dan mengizinkan operator mengubah atau menetapkan prioritas akhir. |
| `FR-06` | Monitoring Tindak Lanjut | Mengatur unit penanggung jawab, aturan transisi status terurut (`Belum Ditindaklanjuti` -> `Dalam Proses` -> `Menunggu Konfirmasi` -> `Selesai`, serta opsi pengembalian ke `Dalam Proses` dengan alasan wajib), catatan perkembangan, SLA waktu respons, dan riwayat audit. Perpindahan status ke `Selesai` wajib melewati **Mandatory Completion Gate** (catatan hasil penanganan terisi dan kotak centang verifikasi penyelesaian aktif), dan kasus `Selesai` dikunci final pada alur normal. |
| `FR-07` | Evaluasi dan Laporan | Menyajikan 5 indikator kinerja penanganan, tabel pola masalah berulang, draf rekomendasi perbaikan berbasis data, ekspor laporan, serta tab sekunder **Kinerja Model NLP** (`Accuracy`, `Precision`, `Recall`, `Macro F1-Score`, temuan *Confusion Matrix*, dan status audit sampel). |

## 5. Kebutuhan Non-Fungsional

- **`NFR-01` (Kalibrasi Model Klasifikasi)**: Pada integrasi backend, model `LinearSVC` wajib dibungkus dengan `CalibratedClassifierCV` (Platt scaling / sigmoid) agar skor keyakinan merepresentasikan estimasi probabilitas terkalibrasi, bukan sekadar margin mentah.
- **`NFR-02` (Kewenangan Manusia Tetap Utama)**: LENTERA berfungsi sebagai *decision support system*. Penetapan kategori final, penggabungan kasus mirip, prioritas akhir, dan penutupan kasus tetap diputuskan oleh operator atau pejabat berwenang.
- **`NFR-03` (Pelabelan Data Simulasi Konsisten)**: Selama backend menggunakan data simulasi, label `DATA SIMULASI` wajib tampil konsisten pada topbar, footer rail, header grafik, metrik model, dan header laporan yang diekspor.
- **`NFR-04` (Aksesibilitas WCAG AA)**: Seluruh teks normal minimal memiliki rasio kontras `4.5:1`, teks besar dan border kontrol minimal `3.0:1`, navigasi penuh dengan keyboard (`Tab`, `Enter`, `Space`, `Escape`), dan target sentuh mobile minimal `44px`.
- **`NFR-05` (Kesiapan Integrasi Backend)**: Seluruh halaman frontend hanya berkomunikasi melalui layer `src/services/lenteraApi.js` sehingga peralihan ke REST API Python/MySQL cukup mengonfigurasi `VITE_API_BASE_URL`.

## 6. Batasan dan Asumsi Prototipe

- **Tahap Data**: Prototipe frontend dan demonstrasi menggunakan data simulasi melalui input manual dan impor CSV/Excel. Integrasi API langsung ke kanal WargaKu, SP4N-LAPOR!, Hotline Lapor Cak Eri, dan Pengaduan Sahabat Dispendik adalah pengembangan lanjutan setelah memperoleh persetujuan pengelola kanal.
- **Referensi Sekolah**: Master data satuan pendidikan bersumber dari **Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan** (8 kolom resmi: `NPSN`, `Nama satuan pendidikan`, `Status negeri/swasta`, `Jenjang pendidikan`, `Kabupaten/kota`, `Kecamatan`, `Kelurahan`, `Alamat`) yang tersedia sebagai unduhan berkala (`CSV, XLSX, PDF, JSON`). Karena tidak tersedia endpoint REST publik langsung, data disinkronkan ke tabel master lokal, dan setiap titik sekolah melacak metadata `source`, `coordinateSource`, `lastVerifiedAt`, serta `verificationStatus`.
- **Kebijakan Teks Asli**: Teks aduan asli pelapor selalu disimpan utuh dan tidak ditimpa oleh hasil *preprocessing* NLP.

## 7. Rencana Pengembangan dan Uji Solusi (Surabaya Innovathon 2026)

1. **24 November - 6 Desember 2026**: Persiapan prototipe antarmuka, basis data simulasi, modul klasifikasi, pemetaan, dan tindak lanjut.
2. **7 - 9 Desember 2026**: Test Solusi bersama pemilik masalah dan inovator.
3. **10 - 14 Desember 2026**: Iterasi dan penyempurnaan antarmuka, aturan prioritas, serta kinerja model berdasarkan masukan uji solusi.
4. **15 Desember 2026**: Pitch Deck dan presentasi akhir.
5. **17 Desember 2026**: Awarding dan Exhibition prototipe LENTERA.
