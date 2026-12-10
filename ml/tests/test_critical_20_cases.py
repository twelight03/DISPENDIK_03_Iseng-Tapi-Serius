"""Regression unit tests for the 20 Critical ML/NLP Audit Cases of LENTERA."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.predictor import LenteraPredictor

predictor = LenteraPredictor()


def test_kasus_1_pure_appreciation_routed_to_lainnya_low_priority():
    res = predictor.predict(
        "Terima kasih banyak kepada pihak sekolah SMP Negeri 2 Surabaya atas kebersihan ruang kelas dan pelayanan yang sangat bagus bagi siswa kami."
    )
    assert res["isAppreciation"] is True
    assert res["messageType"] == "appreciation"
    assert res["category"] == "Lainnya"
    assert res["priority"] == "Rendah"
    assert res["verificationStatus"] == "Perlu Tinjauan"


def test_kasus_2_sarcasm_classified_as_complaint_not_praise():
    res = predictor.predict(
        "Bagus sekali sekolah kami, sampai-sampai kalau hujan siswa bisa belajar sambil berenang karena atapnya bocor."
    )
    assert res["category"] == "Sarana dan Prasarana"
    assert res["isAppreciation"] is False
    assert res["messageType"] == "complaint"


def test_kasus_5_ceiling_safety_hazard_without_darurat_word():
    res = predictor.predict(
        "Di ruang kelas 8B SMP Negeri 6 Surabaya plafon kelas mulai retak panjang, rangka kayunya sudah turun miring, dan kemarin serpihan gypsum jatuh di dekat meja siswa saat pelajaran berlangsung."
    )
    assert res["category"] == "Sarana dan Prasarana"
    assert res["priority"] == "Tinggi"
    assert res["priorityScore"] >= 82.0


def test_kasus_6_fictitious_school_no_fake_npsn_or_fuzzy_candidates():
    res = predictor.predict(
        "Toilet di SMP Negeri 999 Fiktif Surabaya rusak berat dan airnya tidak mengalir sejak minggu lalu."
    )
    assert res["npsn"] is None
    assert res["schoolName"] is None
    assert res["lat"] is None
    assert len(res["ambiguousSchoolCandidates"]) == 0
    assert len(res["unmatchedSchoolPhrases"]) >= 1
    assert res["verificationStatus"] == "Perlu Tinjauan"


def test_kasus_7_ambiguous_school_sdn_wonokusumo_abstains():
    res = predictor.predict(
        "Lapor pak, kamar mandi siswa di SDN Wonokusumo kondisinya kotor dan saluran airnya tersumbat."
    )
    assert res["npsn"] is None
    assert len(res["ambiguousSchoolCandidates"]) >= 2
    assert res["verificationStatus"] == "Perlu Tinjauan"


def test_kasus_9_two_valid_and_one_fictitious_surfaces_unmatched():
    res = predictor.predict(
        "Kerusakan ruang kelas terjadi di SMP Negeri 1 Surabaya, SMP Negeri 2 Surabaya, dan SMP Negeri 999 Fiktif Surabaya."
    )
    assert len(res["multipleSchoolsDetected"]) == 2
    assert len(res["unmatchedSchoolPhrases"]) == 1
    assert any("tidak terdaftar" in r.lower() for r in res["verificationReasons"])


def test_kasus_13_pii_masked_without_leakage():
    res = predictor.predict(
        "Saya wali murid SMP Negeri 2 Surabaya dengan NIK 3578012345678901 dan nomor HP 0812-3456-7890 ingin melaporkan pungutan uang gedung tanpa kwitansi."
    )
    assert res["nlpTrace"]["piiRedacted"] is True
    assert "3578012345678901" not in res["rawText"]
    assert "0812-3456-7890" not in res["rawText"]
    assert "[SENSOR_NIK]" in res["rawText"]
    assert "[SENSOR_HP]" in res["rawText"]
    assert res["category"] == "Pungutan Pendidikan"


def test_kasus_17_bilingual_id_en_complaint():
    res = predictor.predict(
        "Anak saya di SMP Negeri 1 Surabaya mengalami verbal bullying dan cyberbullying dari senior, plus ada illegal fee yang dipaksakan sekolah."
    )
    assert "Kekerasan dan Perundungan" in res["detectedCategories"]
    assert "Pungutan Pendidikan" in res["detectedCategories"]


def test_kasus_18_comparison_school_not_assigned_as_location():
    res = predictor.predict(
        "Toilet siswa di sekolah anak saya sangat kotor dan rusak, padahal tidak seperti SMP Negeri 1 Surabaya yang fasilitasnya bersih dan terawat."
    )
    assert res["schoolName"] is None
    assert res["npsn"] is None
    assert len(res["comparisonSchoolsIgnored"]) >= 1
    assert res["verificationStatus"] == "Perlu Tinjauan"


def test_kasus_19_school_alias_not_double_counted():
    res = predictor.predict(
        "Toilet siswa di SMP Negeri 2 Surabaya rusak berat. Banyak orang tua murid SMPN 2 Surabaya sudah melapor ke pihak sekolah tetapi belum diperbaiki."
    )
    assert res["schoolName"] == "SMP Negeri 2 Surabaya"
    assert len(res["multipleSchoolsDetected"]) == 0


def test_kasus_20_multi_issue_priority_uses_highest_risk_issue():
    res = predictor.predict(
        "Di SMP Negeri 3 Surabaya layanan administrasi tata usaha untuk legalisir rapor, ijazah, surat keterangan mutasi, dan sinkronisasi data NISN Dapodik sangat lambat dan berkas sering tertukar. Selain itu kemarin juga ada pungutan uang gedung wajib tanpa kwitansi."
    )
    assert "Administrasi Pendidikan" in res["detectedCategories"]
    assert "Pungutan Pendidikan" in res["detectedCategories"]
    assert res["priority"] == "Tinggi"
    assert res["priorityScore"] >= 82.0
    assert len(res["issuePriorities"]) >= 2
