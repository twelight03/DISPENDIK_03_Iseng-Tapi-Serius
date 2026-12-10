# User Flow: Alur Pengguna LENTERA

Dokumen ini memetakan alur kerja pengguna secara end-to-end di dalam aplikasi web LENTERA, mulai dari pemilihan peran hingga pelaporan evaluasi dan rekomendasi kebijakan.

## 1. Peta Alur Utama (End-to-End Flow)

```text
[Masuk / Pilih Peran: Operator | Pimpinan]
                    |
                    +---> (Jika Pimpinan) ---> [Dashboard Eksekutif] ---> [Peta Sebaran] ---> [Evaluasi & Laporan]
                    |
                    +---> (Jika Operator)
                             |
                             v
                   [1. Dashboard: Cek Aduan Mendesak]
                             |
                             v
                   [2. Data Aduan: Input Manual / Impor CSV & Excel (.xlsx)]
                             | (Pilih sheet .xlsx + validasi kolom wajib + cek indikasi duplikat)
                             v
                   [3. Klasifikasi Aduan: NLP & ML]
                             | (Triage keyakinan Rendah/Sedang + buka detail lipat NLP jika perlu)
                             v
                   [4. Pemetaan Aduan: Peta Sekolah & Tab Belum Terpetakan]
                             | (Deteksi pola berulang per sekolah/kecamatan)
                             v
                   [5. Prioritas Penanganan: Audit Rumus 4 Kriteria]
                             | (Konfirmasi / sesuaikan prioritas + cek kewenangan instansi)
                             v
                   [6. Monitoring Tindak Lanjut: Penugasan & Status]
                             | (Ikuti aturan urutan status + Mandatory Completion Gate sebelum "Selesai")
                             v
                   [7. Evaluasi & Laporan: Kinerja Layanan + Kinerja Model NLP]
```

## 2. Skenario Alur per Tahap

### Alur A: Pemilihan Peran dan Pencarian Global
1. Pengguna membuka aplikasi LENTERA (pada tahap prototipe langsung masuk ke workspace dengan pengalih peran **Operator** atau **Pimpinan** di topbar; saat backend auth aktif, halaman masuk mengarahkan sesuai akun petugas).
2. Di halaman mana pun, pengguna dapat mengetik pada kotak **Pencarian Global** (berdasarkan ID `AD-xxxx`, nama sekolah, `NPSN`, atau kata kunci topik).
3. Hasil pencarian tampil sebagai daftar dropdown; klik salah satu baris atau tekan `Enter` untuk langsung membuka `ComplaintDetailDialog` kasus tersebut.

### Alur B: Penanganan Aduan Mendesak dari Dashboard
1. Operator membuka **Dashboard**.
2. Sistem menampilkan KPI strip ringkas di atas, diikuti blok utama **Aduan Mendesak Perlu Tindakan Segera** (kasus prioritas tinggi, perundungan, atau pungutan yang belum ditindaklanjuti).
3. Operator mengklik salah satu kasus mendesak untuk membuka detailnya atau langsung menavigasi ke halaman **Prioritas Penanganan** / **Monitoring Tindak Lanjut**.

### Alur C: Penghimpunan Data Baru (`Data Aduan`)
1. Operator membuka menu **Data Aduan**.
2. **Jalur Input Manual**:
   - Pilih salah satu dari 4 kanal sumber (`WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, `Pengaduan Sahabat Dispendik`).
   - Isi tanggal pelaporan, ID laporan kanal asli (opsional), dan teks laporan warga.
   - Klik **Simpan dan klasifikasikan**.
   - Jika ada field wajib kosong, error inline tampil tepat di bawah field terkait.
3. **Jalur Impor CSV / Excel**:
   - Pindah ke mode **Impor CSV / Excel**, pilih berkas `.csv` atau `.xlsx` (maksimal `5 MB` dan `2.000` baris).
   - Jika berkas `.xlsx` memiliki lebih dari 1 sheet, pilih sheet target pada dropdown sebelum validasi (default membaca sheet pertama).
   - Sistem memvalidasi header wajib (`channel`, `reportedAt`, `rawText`), format tanggal, dan isi teks tiap baris.
   - Baris yang lolos langsung diberi ID internal (`AD-xxxx`); baris yang gagal validasi ditandai beserta nomor barisnya agar operator dapat memperbaiki sebelum diproses.
4. **Penanganan Indikasi Duplikat**:
   - Jika laporan baru memiliki kemiripan tinggi dengan laporan yang sudah masuk, sistem menampilkan penanda **`Diduga mirip AD-xxxx`** di panel antrean validasi untuk ditinjau operator tanpa menggabungkan data secara otomatis.

### Alur D: Triase dan Verifikasi Klasifikasi (`Klasifikasi Aduan`)
1. Operator membuka **Klasifikasi Aduan** (lencana angka di sidebar menunjukkan jumlah aduan yang belum diverifikasi).
2. Secara default antrean difilter ke **Perlu verifikasi** (memprioritaskan keyakinan `Rendah 0-59%` dan `Sedang 60-79%`).
3. Operator memilih satu aduan dari daftar kiri, lalu memeriksa di panel kanan:
   - Teks laporan asli.
   - Prediksi **Kategori Utama**, **Subkategori**, **Cakupan Objek**, dan **Sekolah / NPSN**.
4. Bila operator atau juri ingin memeriksa alasan prediksi model, klik panel lipat **`Lihat detail pemrosesan NLP`** untuk melihat preprocessing 6 tahap, bobot `TF-IDF`, probabilitas terkalibrasi `CalibratedClassifierCV(LinearSVC)`, dan skor kemiripan `NPSN`.
5. Jika prediksi benar, klik **Konfirmasi hasil**; jika perlu koreksi, ubah dropdown kategori/sekolah lalu klik **Simpan koreksi**. Status berubah menjadi `Terverifikasi Operator` dan tercatat di riwayat audit.

### Alur E: Pemetaan Spasial dan Aduan Non-Spasial (`Pemetaan Aduan`)
1. Operator atau Pimpinan membuka **Pemetaan Aduan**.
2. Pengguna dapat menyaring peta berdasarkan kategori, kecamatan, periode, atau mengaktifkan toggle **Hanya pola berulang**.
3. Mengklik marker sekolah pada peta membuka popover informasi (nama sekolah, `NPSN`, jumlah aduan, peringatan pola berulang, serta tautan ke daftar kasus sekolah terkait).
4. Untuk aduan yang menyebut wilayah umum, kebijakan tingkat kota, atau instansi tanpa nama sekolah, pengguna berpindah ke tab **`Aduan belum terpetakan`** di panel kanan dan menyaringnya berdasarkan kategori atau kecamatan tanpa memaksakan titik koordinat.

### Alur F: Audit Skor dan Penetapan Prioritas (`Prioritas Penanganan`)
1. Operator membuka **Prioritas Penanganan** dan memilih kasus dari antrean yang terurut berdasarkan skor prioritas.
2. Di panel rincian, operator meninjau formula berbobot (`0.35 x Urgensi + 0.30 x Dampak + 0.20 x Frekuensi + 0.15 x Kewenangan`) beserta alasan masing-masing faktor.
3. Jika kasus berada di luar kewenangan penuh Dispendik (misalnya melibatkan Inspektorat, DP3APPKB, atau Dinas Sosial), penanda **Koordinasi Lintas Instansi** tampil jelas.
4. Operator menerima rekomendasi sistem atau memilih penyesuaian (`Tinggi`, `Sedang`, `Rendah`), lalu klik **Simpan prioritas**.

### Alur G: Penugasan dan Penutupan Kasus (`Monitoring Tindak Lanjut`)
1. Operator membuka **Monitoring Tindak Lanjut** dan memilih tab status (`Belum Ditindaklanjuti`, `Dalam Proses`, `Menunggu Konfirmasi`, `Selesai`, `Semua`).
2. Setelah memilih kasus, operator mengikuti **Aturan Transisi Status**:
   - Dari `Belum Ditindaklanjuti` ke **`Dalam Proses`**: operator wajib menentukan **Unit Penanggung Jawab**.
   - Dari `Dalam Proses` ke **`Menunggu Konfirmasi`**: operator wajib menulis catatan perkembangan penanganan.
   - Dari `Menunggu Konfirmasi`: operator dapat melanjutkan ke **`Selesai`** (melalui Mandatory Completion Gate) atau mengembalikan ke **`Dalam Proses`** dengan wajib mengisi alasan perbaikan.
   - Status yang tidak sah dilewati tampil dalam keadaan `disabled`.
3. Saat akan menutup kasus ke status **`Selesai`**, sistem memberlakukan **Mandatory Completion Gate**:
   - Operator wajib mengisi **Catatan hasil penanganan**.
   - Operator wajib mencentang **Saya mengonfirmasi tindak lanjut telah diverifikasi sesuai laporan**.
   - Tombol **Simpan pembaruan** tetap nonaktif (`disabled`) disertai petunjuk validasi hingga kedua syarat terpenuhi.
4. Setelah disimpan sebagai **`Selesai`**, status bersifat final (dikunci *read-only* pada alur normal) dan waktu penyelesaian, nama petugas verifikator, serta catatan tercatat permanen dalam **Riwayat Penanganan**. Jika kejadian berulang di masa mendatang, operator mencatatnya sebagai laporan baru.

### Alur H: Evaluasi Layanan, Kinerja Model, dan Ekspor (`Evaluasi & Laporan`)
1. Pimpinan atau Operator membuka **Evaluasi & Laporan**.
2. Pada tab default **Kinerja Layanan & Rekomendasi**, pengguna meninjau 5 indikator kinerja, tabel pola permasalahan berulang, dan draf rekomendasi perbaikan berbasis data, lalu dapat mengklik **Unduh laporan** (mencantumkan label `DATA SIMULASI`).
3. Untuk kebutuhan audit teknis, pengguna berpindah ke tab sekunder **Kinerja Model NLP** untuk memeriksa `Accuracy`, `Precision`, `Recall`, `Macro F1-Score`, catatan *Confusion Matrix*, dan cakupan sampel audit operator.
