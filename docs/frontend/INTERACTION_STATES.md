# Interaction States: Matriks Kondisi Antarmuka LENTERA

Dokumen ini memastikan seluruh komponen dan 7 halaman LENTERA tangguh di setiap kondisi interaksi, ukuran layar, dan penggunaan keyboard tanpa mouse.

## 1. Kondisi Data (`Loading`, `Empty`, `Error`, `Success`)

### Loading State
- **Saat memuat data awal (`getComplaints` / `getEvaluationSummary`)**:
  - Tampilkan blok *skeleton* terstruktur dengan tinggi yang sama dengan konten target (`KpiStrip` atau baris tabel) agar tidak terjadi lompatan tata letak (*layout shift*).
  - Hindari spinner kosong di tengah layar tanpa keterangan. Sertakan teks status yang jelas untuk pembaca layar, misalnya `Memuat daftar aduan pendidikan...`.
- **Saat mengirim form atau menyimpan verifikasi**:
  - Tombol aksi berubah ke label proses (`Menyimpan...` / `Memproses klasifikasi...`) dan menjadi `disabled` untuk mencegah pengiriman ganda.

### Empty State
Setiap kondisi kosong harus menyebutkan **penyebabnya** dan **satu tindakan lanjut yang jelas**:

| Konteks | Pesan Penyebab | Tindakan Lanjut |
|---|---|---|
| Belum ada data aduan sama sekali | `Belum ada aduan yang terhimpun dalam sistem.` | Tombol `Input atau impor data aduan` (-> `Data Aduan`). |
| Hasil pencarian / filter tabel kosong | `Tidak ada aduan yang cocok dengan kata kunci atau filter aktif.` | Tombol `Reset filter` untuk menampilkan semua data kembali. |
| Antrean `Perlu verifikasi` habis | `Seluruh aduan berkeyakinan sedang dan rendah telah diverifikasi.` | Tautan `Lihat semua aduan terklasifikasi`. |
| Tab `Aduan belum terpetakan` kosong | `Seluruh aduan pada filter ini sudah terpetakan ke satuan pendidikan atau wilayah.` | Tautan `Kembali ke daftar terpetakan`. |
| Filter peta tidak menemukan sekolah | `Tidak ada satuan pendidikan yang sesuai dengan filter kategori atau kecamatan.` | Tombol `Tampilkan semua sekolah`. |

### Error State
- **Kegagalan API / Jaringan**: Tampilkan banner error kontras tinggi (`#FEF3F2`, border `#FECDCA`, tinta `#B42318`) dengan keterangan spesifik (misalnya `Gagal memuat data aduan dari server. Periksa koneksi lalu coba lagi.`) dan tombol `Coba lagi`.
- **Validasi Form Input Manual (`Data Aduan`)**:
  - Jika teks aduan kosong atau kurang dari panjang minimum, fokus diarahkan ke `<textarea>`, border berubah ke `#B42318`, dan pesan error muncul tepat di bawah field (`Isi laporan warga wajib diisi sebelum diproses.`).
- **Gagal Parsing CSV / Excel (`.xlsx`)**:
  - Tolak format selain `.csv` dan `.xlsx` (misalnya `.xls`) atau berkas melebihi `5 MB` / `2.000` baris dengan pesan yang menyebut batas dan cara perbaikannya.
  - Jika sheet `.xlsx` kosong atau tidak memuat kolom wajib (`channel`, `reportedAt`, `rawText`), tampilkan daftar kolom yang hilang dan sarankan memilih sheet yang tepat bila workbook memiliki banyak sheet.
  - Untuk kegagalan per baris (tanggal tidak valid atau teks kosong), tampilkan ringkasan baris bermasalah beserta nomor barisnya tanpa menghentikan baris lain yang valid.
- **Fallback Peta**: Jika komponen peta gagal merender, tampilkan ringkasan daftar sekolah dan kecamatan berbentuk tabel agar data tetap bisa dibaca.

### Success State
- Setelah aksi berhasil (simpan aduan baru, konfirmasi klasifikasi, simpan prioritas, atau pembaruan status), tampilkan notifikasi status non-menghalangi dengan `role="status"` dan `aria-live="polite"` (misalnya `Klasifikasi AD-2026-0912 berhasil dikonfirmasi.`) yang mencerminkan aksi yang baru dilakukan.

---

## 2. Kondisi Disabled, Aturan Transisi Status, dan Mandatory Completion Gate

- **Mode Pimpinan (`role === 'pimpinan'`)**:
  - Kontrol mutasi operasional (tombol input aduan baru, konfirmasi klasifikasi, ubah prioritas, ubah status penanganan) disembunyikan atau dinonaktifkan dengan keterangan peran jelas (`Mode tinjauan pimpinan: perubahan data dilakukan oleh Operator Dispendik`).
- **Aturan Transisi Status (State Machine) pada `MonitoringView`**:
  - Tombol status target yang melanggar urutan transisi (misalnya melompat dari `Belum Ditindaklanjuti` langsung ke `Selesai` atau `Menunggu Konfirmasi`) berada dalam kondisi `disabled` (`cursor: not-allowed`) dengan teks bantu urutan proses.
  - Tombol `Simpan pembaruan` tetap `disabled` hingga syarat tiap perpindahan terpenuhi: `Unit Penanggung Jawab` terisi saat masuk `Dalam Proses`, catatan perkembangan terisi saat masuk `Menunggu Konfirmasi`, dan alasan pengembalian terisi saat mengembalikan `Menunggu Konfirmasi` ke `Dalam Proses`.
  - Kasus yang sudah berstatus `Selesai` menonaktifkan kontrol perubahan status pada alur normal dan menampilkan keterangan bahwa kasus berulang dicatat sebagai aduan baru.
- **Mandatory Completion Gate pada Status `Selesai` (`MonitoringView`)**:
  - Saat operator memilih status target **`Selesai`** dari `Menunggu Konfirmasi`:
    - Field `Catatan hasil penanganan` wajib berisi teks non-kosong.
    - Checkbox `Konfirmasi verifikasi penyelesaian` wajib dicentang.
    - Selama salah satu belum terpenuhi, tombol `Simpan pembaruan` memiliki `disabled={true}`, `cursor: not-allowed`, dan teks petunjuk di bawahnya (`Isi catatan hasil penanganan dan centang verifikasi sebelum menutup kasus.`).

---

## 3. Kondisi Interaktif (`Hover`, `Active`, `Focus`, `Keyboard`)

- **Pointer dan Kursor**:
  - Semua elemen interaktif aktif (`<button>`, `<a href>` / `<NavLink>`, `<select>`, `<summary>`, marker peta Leaflet, checkbox, label terkait) wajib menggunakan `cursor: pointer`. Navigasi halaman memakai `<NavLink>` (`<a href>`), sedangkan aksi dan dialog memakai `<button>`.
  - Elemen nonaktif (`disabled`) menggunakan `cursor: not-allowed`.
- **Hover dan Active**:
  - Primary button `#163A5F` berubah ke `#0F2A47` saat hover; baris tabel berubah dari `#FFFFFF` ke `#F8FAFC`.
  - Perubahan warna tidak pernah menjadi satu-satunya penanda; elemen interaktif tetap memiliki border, underline, atau bentuk tombol yang jelas.
- **Keyboard Accessibility**:
  - Urutan `Tab` dan `Shift+Tab` mengikuti urutan visual dari atas ke bawah dan kiri ke kanan.
  - Seluruh kontrol wajib menampilkan `:focus-visible` ring `2px solid #163A5F` dengan `outline-offset: 2px`.
  - Panel lipat `<details>` (`Lihat detail pemrosesan NLP`) dapat dibuka/tutup dengan `Enter` atau `Space`.
  - `ComplaintDetailDialog` (`<dialog>`) dan drawer navigasi mobile dapat ditutup dengan tombol `Escape` dan mengembalikan fokus ke elemen pemicu sebelumnya.
  - Marker sekolah pada peta memiliki `aria-label` lengkap dan dapat dipilih lewat keyboard.

---

## 4. Responsivitas dan Preferensi Gerak

- **Breakpoint Laptop dan Desktop (`>= 1024px`)**: Sidebar rail `248px` tampil permanen di kiri; area konten maksimal `1360px` tanpa horizontal scroll.
- **Breakpoint Tablet dan Mobile (`< 1024px`)**:
  - Sidebar berubah menjadi drawer overlay yang dibuka dari tombol menu topbar (`aria-expanded`).
  - Seluruh tombol, item menu, dan tab filter memiliki tinggi area sentuh minimal `44px`.
  - Tabel lebar dibungkus `overflow-x-auto` agar tidak merusak lebar halaman.
- **Motion (`prefers-reduced-motion`)**:
  - Transisi hover dan buka-tutup drawer maksimal `150ms`.
  - Saat `prefers-reduced-motion: reduce` aktif, seluruh transisi dinonaktifkan secara langsung tanpa animasi berkedip atau berulang.
