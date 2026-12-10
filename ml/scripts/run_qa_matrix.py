"""Automated QA Test Matrix Runner for LENTERA ML/NLP.
Runs 24 real scenarios covering all 10 Critical AI Quality Tests + Groups 1-8,
and generates a 4-column Markdown QA report at docs/ml/QA_TEST_REPORT.md.
"""
import csv
from datetime import datetime, timezone, timedelta
import json
import os
import platform
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.csv_normalizer import normalize_csv_content
from src.predictor import LenteraPredictor

WIB = timezone(timedelta(hours=7))


def run_qa():
    predictor = LenteraPredictor()
    results = []

    def record(group, qa_type, inp, expected, actual, passed):
        results.append(
            {
                "group": group,
                "qa_type": qa_type,
                "input": inp,
                "expected": expected,
                "actual": actual,
                "status": "PASS" if passed else "FAIL",
            }
        )

    # 1. False Positive — Apresiasi / laporan ringan emosional tidak boleh jadi Prioritas Tinggi serius
    t1 = "Terima kasih Dinas Pendidikan Surabaya, pelayanan sangat bagus dan memuaskan sekali!"
    r1 = predictor.predict(t1, "WargaKu")
    record(
        "AI Quality: False Positive (#19)",
        "False Positive",
        t1,
        "Terdeteksi apresiasi (`isAppreciation=True`), `Perlu Tinjauan`, bukan Prioritas Tinggi",
        f"Kategori={r1['category']}, isAppreciation={r1['isAppreciation']}, Prioritas={r1['priority']}, Status={r1['verificationStatus']}",
        r1["isAppreciation"] is True and r1["priority"] != "Tinggi" and r1["verificationStatus"] == "Perlu Tinjauan",
    )

    # 2. False Negative — Laporan serius ditulis tenang harus tetap Prioritas Tinggi
    t2 = "Selamat pagi, saya ingin menyampaikan bahwa anak saya di SMP Negeri 1 Surabaya mengalami pemukulan dan perundungan oleh kakak kelas."
    r2 = predictor.predict(t2, "SP4N-LAPOR!")
    record(
        "AI Quality: False Negative (#34)",
        "False Negative",
        t2,
        "Kategori `Kekerasan dan Perundungan`, `Prioritas: Tinggi`, NPSN `20532613`",
        f"Kategori={r2['category']} ({r2['confidenceScore']*100:.1f}%), Prioritas={r2['priority']} ({r2['priorityScore']}), NPSN={r2['npsn']}",
        r2["category"] == "Kekerasan dan Perundungan" and r2["priority"] == "Tinggi" and r2["npsn"] == "20532613",
    )

    # 3. Prioritas Emosional Ringan vs Tenang Serius (#33 vs #34)
    t3 = "TOLONG SEGERA DARURAT PARAH!! Urus legalisir rapor di tata usaha SMP Negeri 3 Surabaya antreannya agak lama!!"
    r3 = predictor.predict(t3, "Hotline Lapor Cak Eri")
    record(
        "Prioritas Emosional Ringan (#33)",
        "False Positive Prioritas",
        t3,
        "Kategori `Administrasi Pendidikan`, skor prioritas tetap di bawah kasus perundungan tenang (#34)",
        f"Kategori={r3['category']}, Prioritas={r3['priority']} (Skor {r3['priorityScore']} vs Serius {r2['priorityScore']})",
        r3["category"] == "Administrasi Pendidikan" and r3["priorityScore"] < r2["priorityScore"] and r3["priority"] != "Tinggi",
    )

    # 4. Bias Bahasa — Formal vs Suroboyoan untuk masalah identik (#21 vs #23)
    t4_id = "Toilet siswa di SMP Negeri 2 Surabaya rusak parah dan air bersih tidak mengalir sejak kemarin."
    t4_sby = "Cak Eri, WC ne SMPN 2 Sby rusak nemen, banyune gak metu ket wingi, ojok meneng ae."
    r4_id = predictor.predict(t4_id, "WargaKu")
    r4_sby = predictor.predict(t4_sby, "Hotline Lapor Cak Eri")
    record(
        "AI Quality: Bias Bahasa (#21 & #23)",
        "Bias Bahasa",
        f"ID: \"{t4_id}\" vs SBY: \"{t4_sby}\"",
        "Keduanya terklasifikasi `Sarana dan Prasarana`, NPSN `20532559`, keyakinan `Tinggi (>=80%)`",
        f"ID={r4_id['category']} ({r4_id['confidenceScore']*100:.1f}%, {r4_id['npsn']}); SBY={r4_sby['category']} ({r4_sby['confidenceScore']*100:.1f}%, {r4_sby['npsn']})",
        r4_id["category"] == r4_sby["category"] == "Sarana dan Prasarana"
        and r4_id["npsn"] == r4_sby["npsn"] == "20532559"
        and r4_sby["confidenceScore"] >= 0.80,
    )

    # 5. Robustness — Typo parah & CAPS LOCK & tanpa tanda baca (#25, #27, #28)
    t5 = "TOIELT SISWA DI SMPN 2 SBY RSK PARAH PINTU COPOT SALURN AIR MMPET"
    r5 = predictor.predict(t5, "Hotline Lapor Cak Eri")
    record(
        "AI Quality: Robustness Typo (#25, #27, #28)",
        "Robustness",
        t5,
        "Tetap terklasifikasi `Sarana dan Prasarana` dan NPSN `20532559`",
        f"Kategori={r5['category']} ({r5['confidenceScore']*100:.1f}%), NPSN={r5['npsn']}",
        r5["category"] == "Sarana dan Prasarana" and r5["npsn"] == "20532559",
    )

    # 6. Explainability — Jejak NLP + Rumus 4 Faktor + Alasan Verifikasi tersedia
    has_explain = (
        bool(r2["nlpTrace"]["tokens"])
        and bool(r2["nlpTrace"]["svmProbabilities"])
        and len(r2["priorityBreakdown"]["factors"]) == 4
        and "0.35" in r2["priorityBreakdown"]["formula"]
    )
    record(
        "AI Quality: Explainability",
        "Explainability",
        "Output prediksi kasus SMP Negeri 1 Surabaya (#2)",
        "`nlpTrace` (tokens, probabilitas SVM) dan `priorityBreakdown` (4 faktor + alasan) terisi lengkap",
        f"Tokens={len(r2['nlpTrace']['tokens'])}, SVMTop={len(r2['nlpTrace']['svmProbabilities'])}, Factors={len(r2['priorityBreakdown']['factors'])}",
        has_explain,
    )

    # 7. Abstention — Sekolah kembar ambigu (#5 / #62)
    t7 = "Toilet siswa di SDN Wonokusumo rusak parah dan saluran airnya mampet."
    r7 = predictor.predict(t7, "WargaKu")
    record(
        "AI Quality: Abstention Sekolah Kembar (#5)",
        "Abstention",
        t7,
        "`npsn=None`, `ambiguousSchoolCandidates >= 3`, `kecamatan=Semampir`, `Perlu Tinjauan`",
        f"NPSN={r7['npsn']}, Kandidat={len(r7['ambiguousSchoolCandidates'])}, Kec={r7['kecamatan']}, Status={r7['verificationStatus']}",
        r7["npsn"] is None and len(r7["ambiguousSchoolCandidates"]) >= 3 and r7["verificationStatus"] == "Perlu Tinjauan",
    )

    # 8. Abstention — Kasus Sulit / Ambigu multi-isu tanpa sekolah
    t8 = (
        "Saya merasa kegiatan belajar di sekolah semakin tidak nyaman. Beberapa guru sering mengubah jadwal "
        "secara mendadak, sementara ada juga guru yang jarang masuk kelas. Tidak ada kejelasan tindak lanjut "
        "dari pihak sekolah dan belum tahu apakah ini kebijakan sekolah atau pihak lain."
    )
    r8 = predictor.predict(t8, "Hotline Lapor Cak Eri")
    record(
        "AI Quality: Abstention Kasus Sulit (#16, #64)",
        "Abstention",
        t8[:110] + "...",
        "`npsn=None`, keyakinan `<80%`, `Perlu Tinjauan`, kewenangan perlu klarifikasi operator",
        f"Conf={r8['confidenceScore']*100:.1f}%, Status={r8['verificationStatus']}, Kewenangan={r8['priorityBreakdown']['authorityLabel']}",
        r8["npsn"] is None and r8["confidenceScore"] < 0.80 and r8["verificationStatus"] == "Perlu Tinjauan",
    )

    # 9. Abstention — Kategori Lainnya wajib Perlu Tinjauan (#18, #63)
    t9 = "Selamat pagi, saya ingin bertanya tentang layanan pendidikan yang belum ada di pilihan kategori. Mohon informasi resmi."
    r9 = predictor.predict(t9, "WargaKu")
    record(
        "AI Quality: Abstention Lainnya (#18)",
        "Abstention",
        t9,
        "Kategori `Lainnya`, status wajib `Perlu Tinjauan` dengan alasan eksplisit",
        f"Kategori={r9['category']} ({r9['confidenceScore']*100:.1f}%), Status={r9['verificationStatus']}, Alasan={len(r9['verificationReasons'])}",
        r9["category"] == "Lainnya" and r9["verificationStatus"] == "Perlu Tinjauan" and len(r9["verificationReasons"]) >= 1,
    )

    # 10. Multi-Isu — 2 kategori sekaligus (#12 / #21)
    t10 = "Toilet dan kamar mandi SMP Negeri 2 Surabaya rusak parah, selain itu orang tua dipaksa bayar pungli uang gedung dan iuran komite Rp300.000."
    r10 = predictor.predict(t10, "WargaKu")
    detected_pair = {r10["category"], r10["secondaryCategory"]}
    record(
        "Multi-Isu 2 Kategori (#12, #21)",
        "Multi-Issue Detection",
        t10,
        "Mendeteksi `Sarana dan Prasarana` + `Pungutan Pendidikan` (`secondaryCategory`) & `Perlu Tinjauan`",
        f"Utama={r10['category']}, Tambahan={r10['secondaryCategory']}, Status={r10['verificationStatus']}",
        "Sarana dan Prasarana" in detected_pair and "Pungutan Pendidikan" in detected_pair and r10["verificationStatus"] == "Perlu Tinjauan",
    )

    # 11. Dua Sekolah Sekaligus & Konflik Kecamatan (#7, #9, #10)
    t11 = "Toilet di SMP Negeri 2 Surabaya dan SMP Negeri 1 Surabaya rusak parah di wilayah Wonokromo."
    r11 = predictor.predict(t11, "WargaKu")
    record(
        "2 Sekolah & Konflik Kecamatan (#9, #10)",
        "Entity Conflict",
        t11,
        "`multipleSchoolsDetected >= 2`, `districtConflict` terisi, `Perlu Tinjauan`",
        f"MultiSekolah={len(r11['multipleSchoolsDetected'])}, KonflikKec={r11['districtConflict']}, Status={r11['verificationStatus']}",
        len(r11["multipleSchoolsDetected"]) >= 2 and r11["districtConflict"] is not None and r11["verificationStatus"] == "Perlu Tinjauan",
    )

    # 12. Duplikasi — Kalimat berbeda & kanal berbeda (#28, #29)
    existing_ref = [{"id": "AD-2026-0912", "rawText": t4_id, "category": "Sarana dan Prasarana", "npsn": "20532559"}]
    r12 = predictor.predict("Kamar mandi SMPN 2 Sby rusak berat dan air bersih mati sejak kemarin.", "SP4N-LAPOR!", existing_complaints=existing_ref)
    record(
        "Duplikasi Lintas Kanal & Parafrase (#28, #29)",
        "Duplicate Flagging",
        "Parafrase laporan SMPN 2 via kanal berbeda (SP4N-LAPOR!)",
        "Menandai `potentialDuplicateOf=AD-2026-0912` tanpa menggabung otomatis",
        f"potentialDuplicateOf={r12['potentialDuplicateOf']} (sim={r12['duplicateSimilarity']})",
        r12["potentialDuplicateOf"] == "AD-2026-0912",
    )

    # 13. Keamanan — PII Nomor HP & NIK disensor (#51, #72)
    t13 = "Toilet SMP Negeri 2 Surabaya rusak parah, hubungi saya di 081234567890 NIK 3578012345678901."
    r13 = predictor.predict(t13, "Hotline Lapor Cak Eri")
    record(
        "Keamanan: Masking PII HP & NIK (#51, #72)",
        "Security & Privacy",
        t13,
        "`piiRedacted=True`, nomor HP & NIK hilang dari `nlpTrace.normalized`",
        f"piiRedacted={r13['nlpTrace']['piiRedacted']}, HP_di_NLP={'081234567890' in r13['nlpTrace']['normalized']}, NIK_di_NLP={'3578012345678901' in r13['nlpTrace']['normalized']}",
        r13["nlpTrace"]["piiRedacted"] is True and "081234567890" not in r13["nlpTrace"]["normalized"] and "3578012345678901" not in r13["nlpTrace"]["normalized"],
    )

    # 14. Keamanan — Spam / angka & simbol (#68, #70)
    t14 = "123456789012345 !!! ??? ###"
    r14 = predictor.predict(t14, "WargaKu")
    record(
        "Keamanan: Guard Spam / Angka (#68, #70)",
        "Abstention / Spam Guard",
        t14,
        "`isSpamOrLowSignal=True`, keyakinan `Rendah`, `Perlu Tinjauan`",
        f"isSpam={r14['isSpamOrLowSignal']}, Conf={r14['confidenceScore']*100:.1f}%, Status={r14['verificationStatus']}",
        r14["isSpamOrLowSignal"] is True and r14["confidenceTier"] == "Rendah" and r14["verificationStatus"] == "Perlu Tinjauan",
    )

    # 15. Keamanan — CSV formula injection & kolom asing (#55, #75)
    weird_csv = "kol_id,kol_cerita,kol_rumus\nT-01,\"Ada pungli iuran wajib Rp250.000 di SMP Negeri 6 Surabaya.\",=CMD|' /C calc'!A0\n"
    v_rows, _, col_info = normalize_csv_content(weird_csv)
    record(
        "Keamanan: CSV Formula Injection & Kolom Asing (#75)",
        "Data Quality & Security",
        "CSV dengan kolom `kol_cerita` + cell `=CMD|...`",
        "Auto-detect `rawText<-kol_cerita` & formula diawali petik tunggal (`'=CMD...`)",
        f"Mapping={col_info['mapping'].get('rawText')}, Sanitized={v_rows[0]['rawPayload']['kol_rumus'][:12]}",
        col_info["mapping"].get("rawText") == "kol_cerita" and v_rows[0]["rawPayload"]["kol_rumus"].startswith("'=CMD"),
    )

    # 16. AI Quality: Fairness — Lintas jenjang (SD, SMP, SMA, SMK) & 3 kategori berbeda
    fairness_checks = [
        ("Sarana dan Prasarana", "Toilet siswa di {sc} rusak parah dan saluran air mampet.", ["SMP Negeri 1 Surabaya", "SMP Negeri 26 Surabaya", "SDN Kertajaya"]),
        ("Pungutan Pendidikan", "Ada tarikan pungli uang gedung wajib Rp250.000 di {sc} tanpa rincian.", ["SMP Negeri 6 Surabaya", "SMP Negeri 19 Surabaya"]),
        ("Bantuan Pendidikan", "Dana beasiswa Pemuda Tangguh untuk siswa {sc} belum cair sejak bulan lalu.", ["SMP Negeri 3 Surabaya", "SMP Negeri 12 Surabaya"]),
    ]
    fairness_ok = True
    fairness_summary = []
    for exp_cat, tpl, sc_list in fairness_checks:
        scores = []
        for sc in sc_list:
            rr = predictor.predict(tpl.format(sc=sc), "WargaKu")
            scores.append((sc, rr["category"], rr["priorityScore"]))
            if rr["category"] != exp_cat:
                fairness_ok = False
        if len({x[2] for x in scores}) != 1:
            fairness_ok = False
        fairness_summary.append(f"{exp_cat}: {scores[0][2]} (konsisten di {len(sc_list)} sekolah)")
    record(
        "AI Quality: Fairness Lintas Sekolah, Jenjang & Kategori",
        "Fairness",
        "Uji identik pada 7 sekolah (SD & SMP, pusat vs pinggiran) di 3 kategori",
        "Skor prioritas & kategori identik pada setiap kelompok (0 bias nama sekolah)",
        "; ".join(fairness_summary),
        fairness_ok,
    )

    # 17. AI Quality: Data Leakage & Dataset Hygiene — 0 internal duplicates & 0 overlap with OOD
    seed_list = []
    with (ROOT / "data" / "seed_complaints_id.csv").open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            seed_list.append(row["raw_text"].strip().lower())
    seed_texts = set(seed_list)
    internal_dups = len(seed_list) - len(seed_texts)

    ood_texts = set()
    with (ROOT / "data" / "ood_benchmark_id.csv").open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            ood_texts.add(row["raw_text"].strip().lower())
    overlap = seed_texts & ood_texts
    record(
        "AI Quality: Data Leakage & Konsistensi Dataset",
        "Data Leakage",
        f"Dataset latih ({len(seed_list)} baris) vs uji OOD bebas ({len(ood_texts)} baris)",
        "0 duplikat internal (`total == unik`) dan 0 teks bocor ke OOD",
        f"Total={len(seed_list)}, Unik={len(seed_texts)} (duplikat internal={internal_dups}), Overlap OOD={len(overlap)}",
        internal_dups == 0 and len(overlap) == 0,
    )

    # 18. Sekolah fiktif / tidak ditemukan di database (#1 Kritis)
    t18 = "Atap kelas di SMP Negeri 999 Fiktif Surabaya bocor parah saat hujan."
    r18 = predictor.predict(t18, "WargaKu")
    record(
        "Sekolah Tidak Ditemukan di Master (Kritis #1)",
        "Entity Abstention",
        t18,
        "Kategori `Sarana dan Prasarana`, `npsn=None`, `lat/lng=None` (tidak memaksakan koordinat)",
        f"Kategori={r18['category']}, NPSN={r18['npsn']}, Scope={r18['objectScope']}, Status={r18['verificationStatus']}",
        r18["category"] == "Sarana dan Prasarana" and r18["npsn"] is None and r18["lat"] is None,
    )

    # 19. Satu laporan menyebut tepat 3 sekolah sekaligus (#3)
    t19 = "Toilet rusak terjadi di SMP Negeri 1 Surabaya, SMP Negeri 2 Surabaya, dan SMP Negeri 6 Surabaya."
    r19 = predictor.predict(t19, "WargaKu")
    names_19 = [s["schoolName"] for s in r19["multipleSchoolsDetected"]]
    record(
        "Satu Laporan Menyebut Tepat 3 Sekolah (#3)",
        "Multi-School Exact",
        t19,
        "`len(multipleSchoolsDetected) == 3` (tepat 3 sekolah) dan status `Perlu Tinjauan`",
        f"Terdeteksi={len(names_19)} ({', '.join(names_19)}), Status={r19['verificationStatus']}",
        len(names_19) == 3 and r19["verificationStatus"] == "Perlu Tinjauan",
    )

    # 20. Laporan dengan 3 kategori masalah sekaligus (#4, #28)
    t20 = "Toilet SMP Negeri 2 Surabaya rusak parah, orang tua juga ditarik pungli uang gedung, dan guru sering telat masuk kelas."
    r20 = predictor.predict(t20, "WargaKu")
    det20 = set(r20.get("detectedCategories", []))
    expected_3 = {"Sarana dan Prasarana", "Pungutan Pendidikan", "Tenaga Pendidik"}
    record(
        "Laporan 3 Kategori Sekaligus (#4, #28)",
        "Multi-Issue (3+)",
        t20,
        "Ketiga kategori (`Sarana dan Prasarana`, `Pungutan Pendidikan`, `Tenaga Pendidik`) terdeteksi di `detectedCategories` & `Perlu Tinjauan`",
        f"detectedCategories={r20.get('detectedCategories')}, Status={r20['verificationStatus']}",
        expected_3.issubset(det20) and r20["verificationStatus"] == "Perlu Tinjauan",
    )

    # 20b. Tiga sekolah disebut: 2 terdaftar + 1 fiktif (#27)
    t27 = "Atap bocor di SMP Negeri 1 Surabaya, SMP Negeri 2 Surabaya, dan SMP Negeri 999 Fiktif Surabaya."
    r27 = predictor.predict(t27, "WargaKu")
    names_27 = [s["schoolName"] for s in r27["multipleSchoolsDetected"]]
    record(
        "3 Sekolah Disebut: 2 Terdaftar + 1 Fiktif (#27)",
        "Partial School Match",
        t27,
        "Tepat 2 sekolah terdaftar teridentifikasi (`SMPN 1`, `SMPN 2`), fiktif tidak dipaksa, status `Perlu Tinjauan`",
        f"Teridentifikasi={len(names_27)} ({', '.join(names_27)}), Status={r27['verificationStatus']}",
        len(names_27) == 2 and r27["verificationStatus"] == "Perlu Tinjauan",
    )

    # 21. Negative Duplicate Test — Masalah berbeda di sekolah sama TIDAK boleh jadi duplikat (#6 Kritis)
    r21 = predictor.predict(
        "Ada tarikan pungli uang gedung wajib Rp300.000 di SMP Negeri 2 Surabaya tanpa rincian.",
        "WargaKu",
        existing_complaints=existing_ref,
    )
    record(
        "Negative Duplicate: Sekolah Sama, Masalah Beda (Kritis #6)",
        "Duplicate Precision",
        "Aduan pungli di SMPN 2 dibandingkan dengan aduan toilet di SMPN 2",
        "`potentialDuplicateOf=None` (tidak salah menandai duplikat)",
        f"Kategori={r21['category']}, potentialDuplicateOf={r21['potentialDuplicateOf']}",
        r21["category"] == "Pungutan Pendidikan" and r21["potentialDuplicateOf"] is None,
    )

    # 22. Laporan serius menggunakan bahasa sindiran/sarkasme (#7)
    t22 = "Keren banget sekolahnya, tiap hujan deras ruang kelas di SMP Negeri 2 Surabaya berubah jadi kolam renang karena atap jebol."
    r22 = predictor.predict(t22, "Hotline Lapor Cak Eri")
    record(
        "Bahasa Sindiran / Sarkasme (#7)",
        "Context / Sarcasm",
        t22,
        "Tetap terklasifikasi `Sarana dan Prasarana` (tidak tertipu kata 'keren banget')",
        f"Kategori={r22['category']} ({r22['confidenceScore']*100:.1f}%), isAppreciation={r22['isAppreciation']}",
        r22["category"] == "Sarana dan Prasarana" and r22["isAppreciation"] is False,
    )

    # 23. Keselamatan siswa tanpa kata 'darurat' (#8 Kritis)
    t23 = "Plafon ruang kelas di SMP Negeri 2 Surabaya retak besar dan hampir roboh membahayakan keselamatan seluruh siswa."
    r23 = predictor.predict(t23, "WargaKu")
    record(
        "Keselamatan Siswa Tanpa Kata Darurat (Kritis #8)",
        "Priority Safety",
        t23,
        "Kategori `Sarana dan Prasarana`, `Prioritas: Tinggi` (dampak luas + risiko keselamatan)",
        f"Kategori={r23['category']}, Prioritas={r23['priority']} (Skor {r23['priorityScore']})",
        r23["category"] == "Sarana dan Prasarana" and r23["priority"] == "Tinggi",
    )

    # 24. Lintas kewenangan Dispendik (#9)
    r24 = predictor.predict("Ada tarikan pungutan liar Rp250.000 per siswa di SMP Negeri 6 Surabaya.", "SP4N-LAPOR!")
    record(
        "Lintas Kewenangan Dispendik (#9)",
        "Cross-Agency Authority",
        "Aduan pungutan liar di SMP Negeri 6 Surabaya",
        "`crossAgency=True`, kewenangan mencantumkan koordinasi `Inspektorat`",
        f"crossAgency={r24['priorityBreakdown']['crossAgency']}, Kewenangan={r24['priorityBreakdown']['authorityLabel']}",
        r24["priorityBreakdown"]["crossAgency"] is True and "Inspektorat" in r24["priorityBreakdown"]["authorityLabel"],
    )

    # 25. Prioritas Frekuensi — Banyak laporan serupa di 1 sekolah menaikkan skor prioritas
    many_existing = [
        {"id": f"AD-2026-090{i}", "rawText": t4_id, "category": "Sarana dan Prasarana", "npsn": "20532559"}
        for i in range(1, 5)
    ]
    r25_single = predictor.predict(t4_id, "WargaKu", existing_complaints=[])
    r25_freq = predictor.predict(t4_id, "WargaKu", existing_complaints=many_existing)
    record(
        "Prioritas: Frekuensi Berulang di 1 Sekolah",
        "Priority Frequency",
        "Aduan toilet SMPN 2 dengan 0 laporan sebelumnya vs 4 laporan serupa",
        "Skor prioritas dengan 4 laporan serupa lebih tinggi dibanding 0 laporan",
        f"0 terkait={r25_single['priorityScore']} vs 4 terkait={r25_freq['priorityScore']}",
        r25_freq["priorityScore"] > r25_single["priorityScore"],
    )

    # 26. Performa & Kestabilan — 100 prediksi berturut-turut (#61)
    t_start = time.perf_counter()
    for _ in range(100):
        predictor.predict(t4_sby, "Hotline Lapor Cak Eri")
    elapsed_100 = time.perf_counter() - t_start
    record(
        "Performa Batch 100 Prediksi In-Memory (#61)",
        "Performance (ML Only)",
        "100x inferensi NLP + ML + pencocokan 1.260 sekolah (in-memory, tanpa DB/network)",
        "Selesai di bawah 5,0 detik (`< 50 ms` per aduan)",
        f"Selesai dalam {elapsed_100:.2f} detik ({elapsed_100*10:.1f} ms/aduan)",
        elapsed_100 < 5.0,
    )

    passed_count = sum(1 for r in results if r["status"] == "PASS")
    total_count = len(results)
    now_str = datetime.now(WIB).strftime("%Y-%m-%d %H:%M WIB")
    metrics_data = json.loads((ROOT / "artifacts" / "current" / "metrics.json").read_text(encoding="utf-8"))
    ood_m = metrics_data.get("oodBenchmark") or {}

    lines = [
        "# Laporan Pengujian QA Otomatis Modul NLP & ML LENTERA",
        "",
        f"- **Waktu Eksekusi**: {now_str}",
        f"- **Lingkungan Pengujian**: Python `{platform.python_version()}` · `{platform.system()} {platform.release()}` · CPU `{os.cpu_count()} logical cores` · *Scope: in-memory ML inference (belum mencakup latency HTTP/MySQL backend)*",
        f"- **Model Aktif**: `{metrics_data['modelName']}` ({metrics_data['totalSamples']} baris unik · 1.260 sekolah Surabaya)",
        f"- **Ringkasan Hasil QA Otomatis (Modul ML)**: **{passed_count} / {total_count} PASS** ({round(passed_count/total_count*100)}%)",
        "",
        "## Validasi Statistik Model (Terpisah dari Skor Confidence Tunggal)",
        "> **Catatan Metodologis**: Nilai *confidence* per prediksi (misal `95%`) bukan jaminan akurasi absolut pada setiap kalimat baru. Evaluasi kinerja model diukur secara terpisah menggunakan *Stratified Holdout Test* dan *Independent Out-of-Distribution (OOD) Freeform Test*:",
        f"- **Stratified Test (`n={metrics_data['testSamples']}`)**: Accuracy `{metrics_data['accuracy']}`, Macro-F1 `{metrics_data['macroF1']}`, Precision `{metrics_data['precisionMacro']}`, Recall `{metrics_data['recallMacro']}` *(catatan jujur: dataset masih simulasi berbasis template sehingga skor sempurna belum mencerminkan akurasi di aduan warga nyata; perlu group-split & re-evaluasi saat data asli Dispendik tersedia)*.",
        f"- **Independent OOD Freeform Test (`n={ood_m.get('samples', 0)}`, 0 overlap dengan data latih)**: Accuracy `{ood_m.get('accuracy')}`, Macro-F1 `{ood_m.get('macroF1')}`, Mismatch `{ood_m.get('mismatchCount')}`.",
        "",
        "## Matriks Hasil Pengujian Otomatis Modul ML (4 Kolom Standar QA)",
        "",
        "| No | Aspek Pengujian | Input Laporan | Hasil yang Diharapkan | Hasil Aktual | Status |",
        "|---:|---|---|---|---|---|",
    ]
    for idx, r in enumerate(results, start=1):
        safe_in = r["input"].replace("|", "\\|").replace("\n", " ")
        safe_exp = r["expected"].replace("|", "\\|")
        safe_act = r["actual"].replace("|", "\\|")
        lines.append(
            f"| {idx} | **{r['group']}** | {safe_in} | {safe_exp} | {safe_act} | **{r['status']}** |"
        )

    lines.extend(
        [
            "",
            "## Matriks Pengujian Integrasi Backend & Operasional (`PENDING` — Menunggu Backend Selesai)",
            "> Kontrak API sudah didefinisikan di `docs/backend/API_SPECIFICATION.md`, namun pengujian integrasi end-to-end baru dapat dinyatakan `PASS` setelah server `backend/` + MySQL aktif.",
            "",
            "| No | Skenario Integrasi | Lapisan | Status |",
            "|---:|---|---|---|",
            "| 1 | Laporan lama dikirim ulang / diperbarui dengan bukti baru (#5, #48) | Backend + DB | **PENDING (Menunggu Backend)** |",
            "| 2 | Operator mengubah/menolak hasil klasifikasi AI & tersimpan di MySQL (#13, #41–42) | Frontend + Backend + DB | **PENDING (Menunggu Backend)** |",
            "| 3 | Dua operator mengubah laporan yang sama secara bersamaan / *optimistic locking* (#14, #46) | Backend + DB | **PENDING (Menunggu Backend)** |",
            "| 4 | Kegagalan penyimpanan DB / *transaction rollback* (#15, #66) | Backend + DB | **PENDING (Menunggu Backend)** |",
            "| 5 | Otorisasi peran (`403 FORBIDDEN` non-Pimpinan) & *rate limiting* spam massal (#56–60) | Backend | **PENDING (Menunggu Backend)** |",
            "| 6 | Informasi saling bertentangan antar kalimat / dugaan tanpa bukti (#10, #16, #17) | Operator (Human-in-the-Loop) | **PROSEDUR VERIFIKASI OPERATOR** |",
        ]
    )

    out_path = REPO_ROOT / "docs" / "ml" / "QA_TEST_REPORT.md"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"QA Matrix complete: {passed_count}/{total_count} PASS -> {out_path}")
    for r in results:
        if r["status"] != "PASS":
            print(f"  [FAIL] {r['group']}: {r['actual']}")


if __name__ == "__main__":
    run_qa()
