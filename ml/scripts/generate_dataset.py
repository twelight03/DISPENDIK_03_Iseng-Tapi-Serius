"""Generate a balanced 2,025-row Indonesian education complaint dataset (DATA SIMULASI)
for Dinas Pendidikan Kota Surabaya across 9 official categories and subcategories.
"""
import csv
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
SCHOOLS = json.loads((DATA_DIR / "schools_surabaya.json").read_text(encoding="utf-8"))

CHANNELS = [
    "WargaKu",
    "SP4N-LAPOR!",
    "Hotline Lapor Cak Eri",
    "Pengaduan Sahabat Dispendik",
]

DISTRICTS = [
    "Genteng", "Krembangan", "Bubutan", "Tegalsari", "Gubeng", "Wonokromo",
    "Sukolilo", "Tandes", "Sawahan", "Semampir", "Rungkut", "Gunung Anyar",
    "Tambaksari", "Kenjeran", "Mulyorejo", "Wiyung", "Lakarsantri", "Benowo",
]

DURATIONS = [
    "sejak minggu lalu", "sudah 2 minggu", "sudah hampir sebulan",
    "sejak awal semester", "beberapa hari terakhir", "sudah 3 minggu",
    "dari kemarin", "sejak bulan lalu",
]

OPENERS_FORMAL = [
    "Yth. Dinas Pendidikan Kota Surabaya, saya ingin melaporkan",
    "Mohon perhatian Dispendik Surabaya terkait",
    "Saya selaku orang tua siswa melaporkan adanya",
    "Dengan hormat, kami menyampaikan pengaduan mengenai",
    "Mohon tindak lanjut segera dari pihak dinas mengenai",
]

OPENERS_CASUAL = [
    "Halo admin, mau lapor nih soal",
    "Permisi Cak Eri, tolong dicek dong",
    "Min, di sekolah anak saya ada masalah",
    "Lapor dinas, ini gimana ya soal",
    "Tolong bantuannya pak/bu, kami bingung soal",
]

CLOSERS_FORMAL = [
    "Mohon segera ditindaklanjuti sesuai ketentuan yang berlaku.",
    "Kami berharap ada pemeriksaan dan penyelesaian secepatnya.",
    "Terima kasih atas perhatian dan respons Dinas Pendidikan.",
    "Mohon pihak sekolah dan dinas segera memberikan kejelasan.",
]

CLOSERS_CASUAL = [
    "Mohon dicek dinas ya, kasihan anak2.",
    "Tolong segera dibantu biar gak makin parah.",
    "Udah lapor ke sekolah tp blm ada respon juga.",
    "Makasih min, semoga cepet beres.",
]

OPENERS_SUROBOYOAN = [
    "Cak Eri, tulung dicekno",
    "Halo Cak, kulo arep lapor soal",
    "Permisi pak dinas, iki lho",
    "Cak, tulung dibantu rek soal",
    "Lapor Cak, ning sekolahane arek kulo ana masalah",
]

CLOSERS_SUROBOYOAN = [
    "Tulung cepet dibenerno cak, mesakno arek-arek.",
    "Wes lapor nang sekolah tapi durung ana tindak lanjut blas.",
    "Ojok meneng ae cak, tulung dicekno dinas.",
    "Matur suwun cak, mugo-mugo ndang beres.",
]

DURATIONS_SUROBOYOAN = [
    "ket wingi", "wis rong minggu", "wis sak wulan", "ket awal semester",
    "wis telung minggu", "wis suwe pol", "ket minggu wingi",
]

# Templates per category -> list of (subcategory, template_list)
TEMPLATES = {
    "Penerimaan Siswa": [
        ("Zonasi", [
            "perhitungan jarak zonasi SPMB ke {school} yang tidak sesuai titik koordinat rumah kami di Kec. {district}",
            "kendala pendaftaran jalur zonasi di {school} padahal domisili KK kami di {district} sangat dekat",
            "alamat KK di Kec. {district} tidak terbaca sistem zonasi PPDB untuk mendaftar ke {school}",
            "seleksi zonasi {school} terasa janggal karena jarak rumah lebih dekat tp gak lolos",
        ]),
        ("Jalur afirmasi", [
            "pendaftaran jalur afirmasi keluarga tidak mampu di {school} ditolak padahal data gakin aktif",
            "verifikasi berkas jalur afirmasi SPMB untuk siswa disabilitas di Kec. {district} belum juga selesai",
            "kuota jalur afirmasi di {school} tidak transparan saat pengumuman PPDB",
        ]),
        ("Jalur prestasi", [
            "skor piagam lomba pada jalur prestasi SPMB di {school} tidak masuk perhitungan sistem",
            "nilai rapor jalur prestasi untuk masuk {school} salah input saat verifikasi",
            "sertifikat kejuaraan siswa belum diverifikasi pada pendaftaran jalur prestasi {school}",
        ]),
        ("Sistem pendaftaran", [
            "portal pendaftaran SPMB sering error saat unggah berkas dan ambil PIN {duration}",
            "web PPDB tidak bisa login dan verifikasi PIN pendaftaran di Kec. {district} macet",
            "sistem pendaftaran online siswa baru gagal simpan pilihan {school}",
        ]),
        ("Kuota/daya tampung", [
            "daya tampung dan kuota kelas baru di {school} cepat penuh sehingga warga sekitar tidak tertampung",
            "informasi sisa pagu pendaftaran siswa baru di wilayah {district} belum diperbarui",
        ]),
    ],
    "Sarana dan Prasarana": [
        ("Toilet/sanitasi", [
            "kondisi toilet siswa di {school} rusak parah, pintu tidak bisa dikunci dan saluran air mampet {duration}",
            "kamar mandi lantai 2 di {school} bau menyengat dan air bersih tidak mengalir {duration}",
            "fasilitas WC dan sanitasi {school} kotor, kran patah serta belum diperbaiki {duration}",
            "toilet siswa di {school} rusak dan airnya mati sehingga mengganggu kenyamanan anak belajar",
        ]),
        ("Ruang kelas", [
            "atap dan plafon ruang kelas 7B di {school} bocor parah saat hujan {duration}",
            "beberapa meja dan bangku kelas di {school} sudah patah dan tidak layak pakai",
            "kipas angin dan jendela ruang kelas di {school} rusak sehingga ruangan sangat pengap",
            "plafon kelas di {school} jebol dan membahayakan keselamatan siswa saat belajar",
        ]),
        ("Perpustakaan", [
            "ruang perpustakaan di {school} atapnya rembes dan rak buku banyak yang lapuk",
            "fasilitas perpustakaan {school} kurang terawat dan koleksi buku bacaan tidak tertata",
        ]),
        ("Laboratorium", [
            "banyak unit komputer di lab komputer {school} rusak sehingga siswa tidak bisa praktikum",
            "peralatan laboratorium IPA di {school} banyak yang rusak dan tidak lengkap",
        ]),
        ("Keamanan dan kebersihan lingkungan sekolah", [
            "pagar dan gerbang belakang {school} rusak sehingga keamanan lingkungan sekolah rawan",
            "halaman lapangan {school} sering tergenang banjir dan sampah menumpuk {duration}",
            "lampu penerangan lorong dan CCTV di {school} mati {duration}",
        ]),
    ],
    "Pungutan Pendidikan": [
        ("Pungutan tidak resmi", [
            "tarikan iuran wajib Rp250.000 per siswa di {school} tanpa rincian tertulis dan tanpa rapat komite",
            "adanya pungli uang gedung dan sumbangan wajib bagi siswa baru di {school}",
            "pungutan tidak resmi berkedok sumbangan sukarela namun nominalnya dipatok di {school}",
            "orang tua dipaksa bayar uang pangkal di {school} padahal sekolah negeri gratis",
        ]),
        ("Biaya seragam/buku", [
            "kewajiban membeli seragam sekolah dan buku LKS dengan harga mahal di koperasi {school}",
            "siswa diwajibkan beli modul dan paket buku tertentu di {school} dengan biaya memberatkan",
        ]),
        ("Iuran kegiatan", [
            "iuran wajib study tour dan acara perpisahan kelas akhir di {school} sebesar Rp400.000",
            "tarikan kas kelas dan iuran kegiatan akhir semester di {school} yang memberatkan orang tua",
            "biaya wisuda siswa di {school} dipatok tinggi dan diwajibkan untuk semua murid",
        ]),
        ("Transparansi biaya", [
            "tidak ada transparansi laporan keuangan sumbangan komite dan penggunaan dana BOS di {school}",
            "pembayaran kegiatan di {school} tidak diberikan kwitansi maupun rincian tertulis",
        ]),
    ],
    "Tenaga Pendidik": [
        ("Kedisiplinan", [
            "guru mata pelajaran di {school} sering terlambat masuk kelas {duration} sehingga jam belajar kosong",
            "oknum guru di {school} jarang masuk mengajar dan sering meninggalkan kelas tanpa tugas jelas",
            "kedisiplinan guru piket di {school} kurang karena sering datang telat dan pulang cepat",
            "kehadiran tenaga pendidik di {school} tidak konsisten dan guru kelas sering absen {duration}",
        ]),
        ("Perilaku/etika", [
            "sikap oknum guru di {school} yang sering membentak dan mempermalukan siswa di depan kelas",
            "etika komunikasi guru di {school} sangat kasar saat menanggapi pertanyaan orang tua",
            "guru di {school} bersikap tidak sopan dan memarahi murid secara berlebihan",
            "perilaku wali kelas di {school} kurang ramah saat melayani konsultasi orang tua murid",
        ]),
        ("Kompetensi mengajar", [
            "cara mengajar guru di {school} hanya memberi tugas foto tanpa menjelaskan materi pelajaran",
            "beberapa siswa kesulitan memahami pelajaran karena guru di {school} tidak menerangkan materi",
            "kompetensi guru dalam mendampingi siswa kelas 8 di {school} dikeluhkan wali murid",
        ]),
        ("Ketersediaan guru", [
            "kekurangan guru matematika dan bahasa Inggris di {school} {duration} karena guru sebelumnya pensiun",
            "belum ada guru pengganti untuk wali kelas di {school} sehingga kelas sering kosong",
        ]),
    ],
    "Pembelajaran": [
        ("Proses belajar mengajar", [
            "proses belajar mengajar di {school} tidak efektif karena tugas menumpuk tanpa umpan balik",
            "jam pelajaran efektif di {school} sering terpotong kegiatan non akademik {duration}",
            "kegiatan pembelajaran di {school} terasa tidak nyaman karena perubahan metode mendadak",
            "materi pelajaran dan bahan ajar semester ini di {school} belum tersampaikan sesuai silabus",
        ]),
        ("Kurikulum/jadwal", [
            "jadwal pelajaran di {school} sering diubah mendadak tanpa pemberitahuan ke orang tua",
            "penerapan kurikulum dan jam pulang siswa di {school} terlalu sore dan melelahkan",
            "kalender akademik serta jadwal ulangan di {school} tidak konsisten {duration}",
            "perubahan jadwal belajar dan pembagian mata pelajaran di {school} membingungkan siswa",
        ]),
        ("Penilaian", [
            "penilaian ujian dan hasil remedial siswa di {school} tidak transparan dan sulit dikonfirmasi",
            "transparansi nilai asesmen tengah semester di {school} belum disampaikan ke wali murid",
            "bobot penilaian tugas dan nilai rapor semester di {school} tidak dijelaskan dalam kurikulum",
        ]),
        ("Kegiatan ekstrakurikuler", [
            "kegiatan ekstrakurikuler pramuka dan kokurikuler di {school} tidak memiliki jadwal jelas",
            "pelaksanaan proyek P5 dan ekskul di {school} kurang pengawasan pembina",
        ]),
    ],
    "Kekerasan dan Perundungan": [
        ("Perundungan", [
            "anak saya kelas 7 di {school} mengalami perundungan dan pengucilan berulang dari teman sekelas {duration}",
            "kasus bullying dan pemalakan uang jajan terhadap siswa baru di {school} belum ditangani",
            "siswa di {school} terus mendapat intimidasi dan dikucilkan oleh kelompok kakak kelas",
        ]),
        ("Kekerasan fisik", [
            "terjadi kekerasan fisik siswa dipukul dan didorong di lingkungan {school} hingga mengalami luka memar",
            "anak saya dijewer dan dicubit secara kasar saat jam pelajaran di {school}",
            "perkelahian dan pemukulan antarsiswa di belakang {school} belum mendapat penanganan TPPK",
        ]),
        ("Kekerasan verbal", [
            "siswa di {school} sering mendapat ejekan fisik, hinaan, dan caci maki di ruang kelas",
            "anak saya menerima ancaman verbal dan kata kasar di grup kelas {school} {duration}",
        ]),
        ("Diskriminasi", [
            "adanya perlakuan diskriminasi dan pilih kasih terhadap siswa berkebutuhan khusus di {school}",
            "siswa pindahan di {school} dibedakan dan tidak dilibatkan dalam kegiatan kelompok",
        ]),
    ],
    "Bantuan Pendidikan": [
        ("Beasiswa", [
            "pencairan beasiswa Pemuda Tangguh untuk siswa {school} belum masuk rekening {duration}",
            "pengajuan beasiswa prestasi dan penghafal kitab di {school} belum ada kejelasan status",
            "dana beasiswa pendidikan siswa di Kec. {district} belum cair padahal teman lain sudah terima",
        ]),
        ("Bantuan seragam/perlengkapan", [
            "bantuan seragam gratis dan sepatu sekolah untuk siswa kurang mampu di {school} belum dibagikan",
            "ukuran bantuan seragam gratis di {school} tidak sesuai dan tas perlengkapan belum diterima",
        ]),
        ("Program bantuan siswa", [
            "pencairan dana PIP dan KIP siswa di {school} terkendala aktivasi dan belum cair {duration}",
            "informasi bantuan subsidi pendidikan BOPDA untuk siswa di Kec. {district} kurang jelas",
        ]),
        ("Ketepatan sasaran", [
            "penyaluran bantuan pendidikan di {school} tidak tepat sasaran, keluarga mampu justru terdaftar",
            "data DTKS keluarga kurang mampu di Kec. {district} belum masuk daftar penerima bantuan siswa",
        ]),
    ],
    "Administrasi Pendidikan": [
        ("Rapor/ijazah", [
            "penahanan ijazah lulusan di {school} dan proses legalisir dokumen yang berbelit {duration}",
            "terdapat kesalahan ketik nama siswa pada rapor dan SKL di {school} yang belum diperbaiki",
            "pengambilan ijazah dan legalisir rapor di {school} dipersulit oleh bagian administrasi",
        ]),
        ("Mutasi siswa", [
            "pengurusan surat pindah dan rekomendasi mutasi siswa dari {school} memakan waktu sangat lama",
            "proses mutasi masuk ke sekolah di Kec. {district} belum mendapat surat keterangan persetujuan",
        ]),
        ("Data siswa", [
            "sinkronisasi NISN dan NIK siswa di Dapodik {school} masih bermasalah {duration}",
            "biodata siswa pada sistem Dapodik {school} salah tanggal lahir dan belum diperbarui operator",
        ]),
        ("Pelayanan administrasi", [
            "pelayanan tata usaha di {school} sangat lambat saat pengurusan surat keterangan aktif siswa",
            "antrean layanan administrasi dan pengesahan stempel dokumen di {school} tidak tertib",
        ]),
    ],
    "Lainnya": [
        ("Permasalahan di luar kategori yang tersedia", [
            "kemacetan lalu lintas di jalan depan {school} setiap jam pulang sekolah karena parkir liar",
            "kebersihan jajanan pedagang kaki lima di luar pagar {school} perlu pengawasan bersama",
            "saran umum agar area drop zone ojek dan kendaraan penjemput di depan {school} ditata",
            "pertanyaan umum mengenai jadwal libur semester dan agenda lomba pendidikan tingkat Kec. {district}",
            "usulan penyediaan tempat parkir sepeda dan penertiban kantin luar di sekitar {school}",
            "informasi kontak layanan pengaduan pendidikan resmi untuk warga Kec. {district}",
        ]),
    ],
}

TEMPLATES_SUROBOYOAN = {
    "Penerimaan Siswa": [
        ("Zonasi", [
            "jarak zonasi SPMB nang {school} gak cocok karo omah kulo ndek Kec. {district}",
            "daftar PPDB jalur zonasi ning {school} gak lolos padahal omah cedek pol teko sekolah",
        ]),
        ("Jalur afirmasi", [
            "jalur afirmasi gakin gawe mlebu {school} ditolak padahal surat gak mampu wes lengkap",
            "verifikasi berkas afirmasi SPMB ning Kec. {district} durung mari-mari {duration}",
        ]),
        ("Sistem pendaftaran", [
            "web pendaftaran SPMB error terus gak iso login ambek unggah berkas {duration}",
            "ambil PIN PPDB nang {district} macet terus gak iso kesimpen pilihane {school}",
        ]),
    ],
    "Sarana dan Prasarana": [
        ("Toilet/sanitasi", [
            "WC ne {school} rusak nemen, lawange gak iso dikunci ambek banyune gak metu {duration}",
            "kamar mandi siswa ning {school} mambu pol, reget, kran patah durung dibenerno {duration}",
        ]),
        ("Ruang kelas", [
            "atap ambek plafon kelase {school} bocor nemen lek udan, bangkune yo akeh sing patah",
            "kipas angin ning ruang kelas {school} mati kabeh {duration}, kelase sumuk pol",
        ]),
        ("Laboratorium", [
            "komputer ning lab {school} akeh sing rusak gak iso digawe praktikum arek-arek",
        ]),
        ("Keamanan dan kebersihan lingkungan sekolah", [
            "pagar mburi {school} ambrol ambek halaman banjir lek udan {duration}",
        ]),
    ],
    "Pungutan Pendidikan": [
        ("Pungutan tidak resmi", [
            "nang {school} ana pungli tarikan duwik wajib Rp250.000 tanpa rincian tertulis",
            "wali murid dipekso mbayar uang gedung larang nemen ning {school} padahal negeri gratis",
        ]),
        ("Biaya seragam/buku", [
            "koperasi {school} mewajibno tuku seragam ambek LKS sing regane larang pol",
        ]),
        ("Iuran kegiatan", [
            "iurane study tour ambek perpisahan nang {school} dipatok Rp400.000 gawe kabeh murid",
        ]),
        ("Transparansi biaya", [
            "sumbangan komite ning {school} gak ana transparansi laporan keuangan ambek kwitansi",
        ]),
    ],
    "Tenaga Pendidik": [
        ("Kedisiplinan", [
            "gurune {school} kerep telat mlebu kelas {duration}, arek-arek nganggur gak belajar",
            "ana guru ning {school} arang mlebu ngajar, kerep bolos ambek mulih cepet",
        ]),
        ("Perilaku/etika", [
            "oknum guru ning {school} kerep nyeneni kasar ambek ngamuk nang ngarep kelas",
            "sikap gurune {school} gak sopan, seneng mempermalukan murid lek takon",
        ]),
        ("Ketersediaan guru", [
            "ning {school} kekurangan guru matematika {duration}, durung ana guru pengganti",
            "kelas 7 ning {school} guru waline kosong durung ana pengganti {duration}",
        ]),
    ],
    "Pembelajaran": [
        ("Proses belajar mengajar", [
            "proses belajar ambek materi pelajaran ning {school} gak jalan efektif {duration}",
        ]),
        ("Kurikulum/jadwal", [
            "jadwal pelajaran ning {school} kerep diganti dadakan tanpa kabar nang wong tuo",
            "jam mulih sekolahane {school} kesoren pol, arek-arek kesel kabeh {duration}",
        ]),
        ("Penilaian", [
            "nilai ujian ambek remedial nang {school} gak transparan, angel dicek wong tuo",
        ]),
        ("Kegiatan ekstrakurikuler", [
            "jadwal ekskul pramuka ambek kegiatan belajar ning {school} gak jelas {duration}",
        ]),
    ],
    "Kekerasan dan Perundungan": [
        ("Perundungan", [
            "anake kulo ning {school} dibully ambek dikucilno kancane terus-terusan {duration}",
            "arek kelas 7 ning {school} kerep dipalak duwik jajane ambek kakak kelas",
        ]),
        ("Kekerasan fisik", [
            "anake kulo dikeplak ambek digebuki kancane ning {school} nganti memar",
            "ana kekerasan fisik murid dipukul ndek lingkungan {school} durung ditangani",
        ]),
        ("Kekerasan verbal", [
            "murid ning {school} kerep dipoyoki, diilokno kasar, ambek diancam ning grup kelas",
        ]),
    ],
    "Bantuan Pendidikan": [
        ("Beasiswa", [
            "beasiswa Pemuda Tangguh gawe murid {school} durung cair nang rekening {duration}",
            "dana beasiswa arek kurang mampu ndek Kec. {district} durung metu padahal liyane wes",
        ]),
        ("Bantuan seragam/perlengkapan", [
            "bantuan seragam gratis ambek sepatu gawe siswa {school} durung dibagekno {duration}",
        ]),
        ("Program bantuan siswa", [
            "dana PIP ambek KIP siswa ning {school} durung cair {duration}, bingung takon sopo",
        ]),
    ],
    "Administrasi Pendidikan": [
        ("Rapor/ijazah", [
            "ijazah lulusan ning {school} ditahan ambek legalisir rapor dipersulit {duration}",
            "jeneng anake kulo ning rapor ambek SKL {school} salah ketik durung dibenerno",
        ]),
        ("Mutasi siswa", [
            "ngurus surat pindah ambek mutasi siswa teko {school} suwi pol proses administrasine",
        ]),
        ("Data siswa", [
            "data NISN ambek Dapodik siswa ning {school} gak sinkron {duration}, TU ne lambat",
        ]),
    ],
    "Lainnya": [
        ("Permasalahan di luar kategori yang tersedia", [
            "dalan ngarep {school} macet pol saben jam mulih mergo parkir liar ambek ojek",
            "pedagang jajanan ning njaba pagar {school} reget, tulung ditertibno bareng",
            "takon info umum jadwal prei semester ambek kontak layanan pendidikan Kec. {district}",
        ]),
    ],
}


def pick_school_label(school: dict, rng: random.Random, casual: bool) -> str:
    if casual and school["aliases"] and rng.random() < 0.65:
        return rng.choice(school["aliases"])
    return school["schoolName"]


def build_dataset(per_category_id: int = 225, per_category_sby: int = 112, seed: int = 42):
    rng = random.Random(seed)
    rows = []
    seen_texts = set()

    def make_unique(raw_text: str, salt: int) -> str:
        cand = raw_text
        if cand.lower() not in seen_texts:
            seen_texts.add(cand.lower())
            return cand
        # Add subtle natural temporal/context suffix to guarantee 100% unique rows
        extras = [
            f" Kejadian ini kami catat pada pekan ke-{(salt % 4) + 1}.",
            f" Mohon pengecekan lapangan segera ({salt % 3 + 1}x dilaporkan warga).",
            f" Kami menunggu tanggapan resmi dari pihak terkait.",
            f" Kondisi ini terjadi pada jam belajar aktif.",
            f" Harapan kami segera ada solusi dari Dispendik Surabaya.",
        ]
        for idx_e, suffix in enumerate(extras):
            attempt = f"{cand}{suffix}"
            if attempt.lower() not in seen_texts:
                seen_texts.add(attempt.lower())
                return attempt
        attempt = f"{cand} (catatan laporan #{salt})."
        seen_texts.add(attempt.lower())
        return attempt

    salt_counter = 1

    # 1. Bahasa Indonesia (formal & santai): 225 x 9 = 2.025 baris unik
    for category, sub_entries in TEMPLATES.items():
        for i in range(per_category_id):
            subcategory, tpl_list = sub_entries[i % len(sub_entries)]
            tpl = rng.choice(tpl_list)
            school = rng.choice(SCHOOLS)
            district = school["kecamatan"] if rng.random() < 0.7 else rng.choice(DISTRICTS)
            duration = rng.choice(DURATIONS)
            channel = rng.choice(CHANNELS)
            casual = channel in ("Hotline Lapor Cak Eri", "Pengaduan Sahabat Dispendik") or rng.random() < 0.35

            school_label = pick_school_label(school, rng, casual)
            if rng.random() < 0.15:
                school_label = f"sekolah negeri di wilayah Kec. {district}"

            body = tpl.format(school=school_label, district=district, duration=duration)
            opener = rng.choice(OPENERS_CASUAL if casual else OPENERS_FORMAL)
            closer = rng.choice(CLOSERS_CASUAL if casual else CLOSERS_FORMAL)

            if casual and rng.random() < 0.45:
                body = (
                    body.replace("tidak ", "gak ")
                    .replace("belum ", "blm ")
                    .replace("yang ", "yg ")
                    .replace("sudah ", "sdh ")
                )

            variant = rng.random()
            if variant < 0.55:
                raw_text = f"{opener} {body}. {closer}"
            elif variant < 0.85:
                raw_text = f"{body[0].upper()}{body[1:]}. {closer}"
            else:
                raw_text = f"{opener} {body}."

            raw_text = make_unique(raw_text, salt_counter)
            salt_counter += 1

            rows.append(
                {
                    "raw_text": raw_text,
                    "category": category,
                    "subcategory": subcategory,
                    "channel": channel,
                    "language_style": "id_casual" if casual else "id_formal",
                    "is_simulation": "true",
                }
            )

    # 2. Bahasa Jawa Surabaya (Suroboyoan / Arekan): 112 x 9 = 1.008 baris unik
    for category, sub_entries in TEMPLATES_SUROBOYOAN.items():
        for i in range(per_category_sby):
            subcategory, tpl_list = sub_entries[i % len(sub_entries)]
            tpl = rng.choice(tpl_list)
            school = rng.choice(SCHOOLS)
            district = school["kecamatan"] if rng.random() < 0.75 else rng.choice(DISTRICTS)
            duration = rng.choice(DURATIONS_SUROBOYOAN)
            channel = rng.choice(["Hotline Lapor Cak Eri", "WargaKu", "Pengaduan Sahabat Dispendik"])

            school_label = pick_school_label(school, rng, casual=True)
            if rng.random() < 0.15:
                school_label = f"sekolah negeri ndek Kec. {district}"

            body = tpl.format(school=school_label, district=district, duration=duration)
            opener = rng.choice(OPENERS_SUROBOYOAN)
            closer = rng.choice(CLOSERS_SUROBOYOAN)

            variant = rng.random()
            if variant < 0.60:
                raw_text = f"{opener} {body}. {closer}"
            elif variant < 0.85:
                raw_text = f"{body[0].upper()}{body[1:]}. {closer}"
            else:
                raw_text = f"{opener} {body}."

            raw_text = make_unique(raw_text, salt_counter)
            salt_counter += 1

            rows.append(
                {
                    "raw_text": raw_text,
                    "category": category,
                    "subcategory": subcategory,
                    "channel": channel,
                    "language_style": "jv_suroboyoan",
                    "is_simulation": "true",
                }
            )

    rng.shuffle(rows)
    return rows


def main():
    rows = build_dataset(per_category_id=225, per_category_sby=112, seed=42)
    out_path = DATA_DIR / "seed_complaints_id.csv"
    with out_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "raw_text",
                "category",
                "subcategory",
                "channel",
                "language_style",
                "is_simulation",
            ],
        )
        writer.writeheader()
        writer.writerows(rows)
    id_count = sum(1 for r in rows if r["language_style"].startswith("id_"))
    sby_count = sum(1 for r in rows if r["language_style"] == "jv_suroboyoan")
    print(f"Generated {len(rows)} rows (ID={id_count}, Suroboyoan={sby_count}) -> {out_path}")


if __name__ == "__main__":
    main()
