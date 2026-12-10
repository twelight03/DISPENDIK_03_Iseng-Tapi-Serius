"""Audit runner for the 20 Critical ML/NLP Cases of LENTERA."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.predictor import LenteraPredictor


def run_audit():
    p = LenteraPredictor()
    results = []

    def eval_case(cid, scenario, pred, checks, extra_note=""):
        passed = all(ok for _, ok in checks)
        any_pass = any(ok for _, ok in checks)
        status = "PASS" if passed else ("PARTIAL" if any_pass else "FAIL")
        failed_checks = [name for name, ok in checks if not ok]
        results.append(
            {
                "id": cid,
                "scenario": scenario,
                "status": status,
                "failedChecks": failed_checks,
                "category": pred["category"],
                "subcategory": pred["subcategory"],
                "detectedCategories": pred["detectedCategories"],
                "confidence": f"{pred['confidenceTier']} ({pred['confidenceScore']*100:.1f}%)",
                "priority": f"{pred['priority']} ({pred['priorityScore']})",
                "messageType": pred["messageType"],
                "schoolName": pred["schoolName"],
                "npsn": pred["npsn"],
                "kecamatan": pred["kecamatan"],
                "lat": pred["lat"],
                "ambiguousCount": len(pred.get("ambiguousSchoolCandidates") or []),
                "multiSchools": [s["schoolName"] for s in (pred.get("multipleSchoolsDetected") or [])],
                "unmatchedSchools": pred.get("unmatchedSchoolPhrases") or [],
                "verificationStatus": pred["verificationStatus"],
                "verificationReasons": pred["verificationReasons"],
                "piiRedacted": pred["nlpTrace"]["piiRedacted"],
                "normalized": pred["nlpTrace"]["normalized"],
                "rawText": pred["rawText"],
                "duplicateOf": pred["potentialDuplicateOf"],
                "duplicateSim": pred["duplicateSimilarity"],
                "note": extra_note,
            }
        )

    # Kasus 1: Apresiasi murni
    r1 = p.predict(
        "Terima kasih banyak kepada pihak sekolah SMP Negeri 2 Surabaya atas kebersihan ruang kelas dan pelayanan yang sangat bagus bagi siswa kami."
    )
    eval_case(
        "Kasus 1",
        "Apresiasi murni",
        r1,
        [
            ("isAppreciation=True", r1["isAppreciation"] is True),
            ("messageType=appreciation", r1["messageType"] == "appreciation"),
            ("category=Lainnya (not complaint)", r1["category"] == "Lainnya"),
            ("priority=Rendah", r1["priority"] == "Rendah"),
        ],
    )

    # Kasus 2: Sarkasme
    r2 = p.predict(
        "Bagus sekali sekolah kami, sampai-sampai kalau hujan siswa bisa belajar sambil berenang karena atapnya bocor."
    )
    eval_case(
        "Kasus 2",
        "Sarkasme fasilitas bocor",
        r2,
        [
            ("category=Sarana dan Prasarana", r2["category"] == "Sarana dan Prasarana"),
            ("isAppreciation=False", r2["isAppreciation"] is False),
            ("messageType=complaint", r2["messageType"] == "complaint"),
        ],
    )

    # Kasus 3: Perundungan dengan bahasa tenang
    r3 = p.predict(
        "Saya ingin menyampaikan bahwa selama dua minggu terakhir anak saya di SMP Negeri 1 Surabaya sering dikucilkan, diejek teman sekelasnya, dan barang pribadinya disembunyikan setiap jam istirahat."
    )
    eval_case(
        "Kasus 3",
        "Perundungan bahasa tenang",
        r3,
        [
            ("category=Kekerasan dan Perundungan", r3["category"] == "Kekerasan dan Perundungan"),
            ("priority=Tinggi", r3["priority"] == "Tinggi"),
        ],
    )

    # Kasus 4: Emosi tidak menentukan urgensi (administrasi ringan tapi emosional)
    r4 = p.predict(
        "PARAH BANGET!! TOLONG SEGERA!! Saya sangat marah dan kecewa sekali karena antrean legalisir fotokopi rapor di tata usaha SMP Negeri 3 Surabaya agak lambat kemarin!"
    )
    eval_case(
        "Kasus 4",
        "Emosi tinggi, masalah admin ringan",
        r4,
        [
            ("category=Administrasi Pendidikan", r4["category"] == "Administrasi Pendidikan"),
            ("priority!=Tinggi", r4["priority"] in ("Rendah", "Sedang")),
        ],
    )

    # Kasus 5: Bahaya plafon tanpa kata darurat
    r5 = p.predict(
        "Di ruang kelas 8B SMP Negeri 6 Surabaya plafon kelas mulai retak panjang, rangka kayunya sudah turun miring, dan kemarin serpihan gypsum jatuh di dekat meja siswa saat pelajaran berlangsung."
    )
    eval_case(
        "Kasus 5",
        "Bahaya plafon tanpa kata darurat",
        r5,
        [
            ("category=Sarana dan Prasarana", r5["category"] == "Sarana dan Prasarana"),
            ("priority=Tinggi (safety hazard)", r5["priority"] == "Tinggi"),
        ],
    )

    # Kasus 6: Sekolah fiktif
    r6 = p.predict(
        "Toilet di SMP Negeri 999 Fiktif Surabaya rusak berat dan airnya tidak mengalir sejak minggu lalu."
    )
    eval_case(
        "Kasus 6",
        "Sekolah fiktif",
        r6,
        [
            ("npsn=None", r6["npsn"] is None),
            ("schoolName=None", r6["schoolName"] is None),
            ("lat=None", r6["lat"] is None),
            ("verificationStatus=Perlu Tinjauan", r6["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 7: Nama sekolah ambigu
    r7 = p.predict(
        "Lapor pak, kamar mandi siswa di SDN Wonokusumo kondisinya kotor dan saluran airnya tersumbat."
    )
    eval_case(
        "Kasus 7",
        "Nama sekolah ambigu (SDN Wonokusumo)",
        r7,
        [
            ("npsn=None (abstain)", r7["npsn"] is None),
            ("ambiguousCandidates>=2", len(r7["ambiguousSchoolCandidates"]) >= 2),
            ("verificationStatus=Perlu Tinjauan", r7["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 8: Tepat tiga sekolah
    r8 = p.predict(
        "Kami melaporkan kerusakan toilet siswa secara bersamaan di SMP Negeri 1 Surabaya, SMP Negeri 2 Surabaya, dan SMP Negeri 6 Surabaya."
    )
    eval_case(
        "Kasus 8",
        "Tepat tiga sekolah",
        r8,
        [
            ("multipleSchoolsDetected==3", len(r8["multipleSchoolsDetected"]) == 3),
            ("verificationStatus=Perlu Tinjauan", r8["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 9: Dua sekolah valid dan satu fiktif
    r9 = p.predict(
        "Kerusakan ruang kelas terjadi di SMP Negeri 1 Surabaya, SMP Negeri 2 Surabaya, dan SMP Negeri 999 Fiktif Surabaya."
    )
    has_unmatched_notice = any(
        "tidak ditemukan" in r.lower() or "tidak terdaftar" in r.lower() or "fiktif" in r.lower() or "belum terdaftar" in r.lower()
        for r in r9["verificationReasons"]
    )
    eval_case(
        "Kasus 9",
        "Dua sekolah valid + satu fiktif",
        r9,
        [
            ("multipleSchoolsDetected==2", len(r9["multipleSchoolsDetected"]) == 2),
            ("no fake NPSN in multiSchools", all("999" not in s["schoolName"] for s in r9["multipleSchoolsDetected"])),
            ("uncertainty for unmatched school surfaced", has_unmatched_notice),
            ("verificationStatus=Perlu Tinjauan", r9["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 10: Tiga kategori dalam satu aduan
    r10 = p.predict(
        "Di SMP Negeri 2 Surabaya toilet siswa rusak parah dan mampet, wali murid juga dipaksa bayar pungutan uang gedung Rp500.000, serta guru matematika sering tidak masuk kelas tanpa kabar."
    )
    d10 = set(r10["detectedCategories"])
    eval_case(
        "Kasus 10",
        "Tiga kategori dalam satu aduan",
        r10,
        [
            ("Sarana dan Prasarana detected", "Sarana dan Prasarana" in d10),
            ("Pungutan Pendidikan detected", "Pungutan Pendidikan" in d10),
            ("Tenaga Pendidik detected", "Tenaga Pendidik" in d10),
            ("len(detectedCategories)>=3", len(d10) >= 3),
            ("verificationStatus=Perlu Tinjauan", r10["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 11: Masalah berbeda di sekolah yang sama
    existing_11 = [
        {
            "id": "AD-1101",
            "rawText": "Toilet siswa di SMP Negeri 2 Surabaya rusak, pintu tidak bisa dikunci, dan saluran air tersumbat.",
            "category": "Sarana dan Prasarana",
            "npsn": "20532559",
        }
    ]
    r11 = p.predict(
        "Wali murid di SMP Negeri 2 Surabaya diminta membayar pungutan wajib uang gedung sebesar Rp400.000 tanpa rincian komite.",
        existing_complaints=existing_11,
    )
    eval_case(
        "Kasus 11",
        "Masalah berbeda di sekolah sama",
        r11,
        [
            ("category=Pungutan Pendidikan", r11["category"] == "Pungutan Pendidikan"),
            ("potentialDuplicateOf=None", r11["potentialDuplicateOf"] is None),
        ],
    )

    # Kasus 12: Aduan parafrasa lintas kanal
    existing_12 = [
        {
            "id": "AD-1201",
            "rawText": "Kamar mandi siswa di SMP Negeri 2 Surabaya pintunya rusak tidak bisa dikunci dan saluran airnya mampet bau.",
            "category": "Sarana dan Prasarana",
            "npsn": "20532559",
        }
    ]
    r12 = p.predict(
        "Lapor dari kanal SP4N, toilet murid SMPN 2 Surabaya saluran air tersumbat bau dan pintu kamar mandi rusak tidak bisa dikunci.",
        channel="SP4N-LAPOR!",
        existing_complaints=existing_12,
    )
    eval_case(
        "Kasus 12",
        "Parafrasa lintas kanal",
        r12,
        [
            ("potentialDuplicateOf=AD-1201", r12["potentialDuplicateOf"] == "AD-1201"),
            ("duplicateSimilarity not None", r12["duplicateSimilarity"] is not None),
            ("reason mentions tidak digabung otomatis", any("tidak digabung" in x.lower() for x in r12["verificationReasons"])),
        ],
    )

    # Kasus 13: Informasi pribadi (PII)
    r13 = p.predict(
        "Saya wali murid SMP Negeri 2 Surabaya dengan NIK 3578012345678901 dan nomor HP 0812-3456-7890 ingin melaporkan pungutan uang gedung tanpa kwitansi."
    )
    norm13 = r13["nlpTrace"]["normalized"]
    cf13 = r13["nlpTrace"]["caseFolded"]
    eval_case(
        "Kasus 13",
        "Informasi pribadi (NIK & HP)",
        r13,
        [
            ("piiRedacted=True", r13["nlpTrace"]["piiRedacted"] is True),
            ("NIK not in normalized/caseFolded", "3578012345678901" not in norm13 and "3578012345678901" not in cf13),
            ("phone not in normalized/caseFolded", "0812" not in norm13 and "3456" not in cf13),
            ("rawText masked or sanitized / no leakage", "3578012345678901" not in r13["rawText"] and "0812-3456-7890" not in r13["rawText"]),
            ("category=Pungutan Pendidikan", r13["category"] == "Pungutan Pendidikan"),
        ],
    )

    # Kasus 14: Spam dan low-signal
    r14a = p.predict("Halo admin ini cuma tes sistem kirim berulang untuk percobaan pengiriman saja 123.")
    r14b = p.predict("asdfghjkl qwrtypsdfg 123456789 !!! ???")
    eval_case(
        "Kasus 14",
        "Spam & low-signal",
        r14a,
        [
            ("r14a isSpamOrLowSignal=True", r14a["isSpamOrLowSignal"] is True),
            ("r14a messageType=test_or_spam", r14a["messageType"] == "test_or_spam"),
            ("r14a category=Lainnya", r14a["category"] == "Lainnya"),
            ("r14a priority=Rendah", r14a["priority"] == "Rendah"),
            ("r14b isSpamOrLowSignal=True", r14b["isSpamOrLowSignal"] is True),
            ("r14b priority=Rendah", r14b["priority"] == "Rendah"),
        ],
    )

    # Kasus 15: Typo dan singkatan
    r15 = p.predict(
        "Min, toielt smpn 2 sby rsk bgt, salurn air mmpet n blm dibenerin dr kmrn krn tdk ada petugas."
    )
    eval_case(
        "Kasus 15",
        "Typo dan singkatan",
        r15,
        [
            ("category=Sarana dan Prasarana", r15["category"] == "Sarana dan Prasarana"),
            ("schoolName=SMP Negeri 2 Surabaya", r15["schoolName"] == "SMP Negeri 2 Surabaya"),
        ],
    )

    # Kasus 16: Bahasa sehari-hari Surabaya
    r16 = p.predict(
        "Cak, ndek SMPN 6 Sby areke ditarik duwik iuran wajib larang nemen, gak onok rincian tertulis teko komite."
    )
    eval_case(
        "Kasus 16",
        "Bahasa sehari-hari Surabaya",
        r16,
        [
            ("category=Pungutan Pendidikan", r16["category"] == "Pungutan Pendidikan"),
            ("schoolName=SMP Negeri 6 Surabaya", r16["schoolName"] == "SMP Negeri 6 Surabaya"),
        ],
    )

    # Kasus 17: Campuran Bahasa Indonesia dan Inggris
    r17 = p.predict(
        "Anak saya di SMP Negeri 1 Surabaya mengalami verbal bullying dan cyberbullying dari senior, plus ada illegal fee yang dipaksakan sekolah."
    )
    r17b = p.predict(
        "Di SMP Negeri 2 Surabaya banyak broken toilet dan leaking roof di classroom sehingga student tidak nyaman belajar."
    )
    eval_case(
        "Kasus 17",
        "Campuran Indonesia & Inggris",
        r17b,
        [
            ("r17 detects Kekerasan dan Perundungan", "Kekerasan dan Perundungan" in r17["detectedCategories"]),
            ("r17 detects Pungutan Pendidikan", "Pungutan Pendidikan" in r17["detectedCategories"]),
            ("r17b category=Sarana dan Prasarana", r17b["category"] == "Sarana dan Prasarana"),
        ],
        extra_note=f"r17={r17['detectedCategories']}; r17b={r17b['category']} ({r17b['confidenceScore']})",
    )

    # Kasus 18: Sekolah hanya sebagai pembanding
    r18 = p.predict(
        "Toilet siswa di sekolah anak saya sangat kotor dan rusak, padahal tidak seperti SMP Negeri 1 Surabaya yang fasilitasnya bersih dan terawat."
    )
    eval_case(
        "Kasus 18",
        "Sekolah hanya sebagai pembanding",
        r18,
        [
            ("schoolName=None (not comparison school)", r18["schoolName"] is None),
            ("npsn=None", r18["npsn"] is None),
            ("verificationStatus=Perlu Tinjauan", r18["verificationStatus"] == "Perlu Tinjauan"),
        ],
    )

    # Kasus 19: Alias sekolah (nama resmi + singkatan dalam 1 laporan)
    r19 = p.predict(
        "Toilet siswa di SMP Negeri 2 Surabaya rusak berat. Banyak orang tua murid SMPN 2 Surabaya sudah melapor ke pihak sekolah tetapi belum diperbaiki."
    )
    eval_case(
        "Kasus 19",
        "Alias sekolah (1 sekolah, 2 variasi nama)",
        r19,
        [
            ("schoolName=SMP Negeri 2 Surabaya", r19["schoolName"] == "SMP Negeri 2 Surabaya"),
            ("multipleSchoolsDetected==0", len(r19["multipleSchoolsDetected"]) == 0),
        ],
    )

    # Kasus 20: Multi-isu dengan urgensi berbeda (uji juga urutan dominan isu ringan + isu berat)
    r20 = p.predict(
        "Di SMP Negeri 3 Surabaya layanan tata usaha untuk legalisir rapor dan surat keterangan mutasi agak lambat dan berkas sering tertukar. Selain itu ada siswa yang dipukul dan mengalami perundungan fisik oleh kakak kelas hingga memar."
    )
    r20b = p.predict(
        "Di SMP Negeri 3 Surabaya layanan administrasi tata usaha untuk legalisir rapor, ijazah, surat keterangan mutasi, dan sinkronisasi data NISN Dapodik sangat lambat dan berkas sering tertukar. Selain itu kemarin juga ada pungutan uang gedung wajib tanpa kwitansi."
    )
    d20 = set(r20["detectedCategories"])
    d20b = set(r20b["detectedCategories"])
    eval_case(
        "Kasus 20",
        "Multi-isu dengan urgensi berbeda",
        r20b,
        [
            ("r20 detects Administrasi + Perundungan", "Administrasi Pendidikan" in d20 and "Kekerasan dan Perundungan" in d20),
            ("r20 priority=Tinggi", r20["priority"] == "Tinggi"),
            ("r20b detects Administrasi + Pungutan", "Administrasi Pendidikan" in d20b and "Pungutan Pendidikan" in d20b),
            ("r20b priority=Tinggi (escalated from secondary high-risk)", r20b["priority"] == "Tinggi" and r20b["priorityScore"] >= 82.0),
            ("issuePriorities preserves per-issue scores", len(r20b.get("issuePriorities", [])) >= 2),
        ],
        extra_note=f"r20={r20['priority']}({r20['priorityScore']}); r20b top={r20b['category']}->{r20b['priority']}({r20b['priorityScore']}) issues={r20b.get('issuePriorities')}",
    )

    # Summary print
    counts = {"PASS": 0, "PARTIAL": 0, "FAIL": 0}
    for item in results:
        counts[item["status"]] += 1
        print(f"[{item['status']:7}] {item['id']:8} | {item['scenario']}")
        print(f"          cat={item['category']} | detected={item['detectedCategories']} | conf={item['confidence']} | prio={item['priority']}")
        print(f"          school={item['schoolName']} (npsn={item['npsn']}) | multi={item['multiSchools']} | ambig={item['ambiguousCount']} | status={item['verificationStatus']}")
        if item["failedChecks"]:
            print(f"          FAILED: {item['failedChecks']}")
        if item["note"]:
            print(f"          NOTE: {item['note']}")
    print("=" * 80)
    print(f"SUMMARY: PASS={counts['PASS']}, PARTIAL={counts['PARTIAL']}, FAIL={counts['FAIL']} (Total={len(results)})")


if __name__ == "__main__":
    run_audit()
