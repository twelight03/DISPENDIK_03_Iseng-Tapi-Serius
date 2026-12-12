import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from api import app
from src.csv_normalizer import normalize_csv_content
from src.predictor import LenteraPredictor


def test_kasus_mudah_high_confidence_and_npsn():
    predictor = LenteraPredictor()
    text = (
        "Saya ingin melaporkan kondisi toilet siswa di SMP Negeri 2 Surabaya yang rusak. "
        "Beberapa pintu toilet tidak dapat dikunci, saluran air tersumbat, dan kebersihannya "
        "kurang terjaga. Mohon pihak sekolah dan Dinas Pendidikan segera melakukan perbaikan."
    )
    res = predictor.predict(raw_text=text, channel="WargaKu")

    assert res["category"] == "Sarana dan Prasarana"
    assert res["subcategory"] == "Toilet/sanitasi"
    assert res["confidenceScore"] >= 0.80
    assert res["confidenceTier"] == "Tinggi"
    assert res["npsn"] == "20532559"
    assert res["schoolName"] == "SMP Negeri 2 Surabaya"
    assert res["objectScope"] == "Sekolah Spesifik"
    assert res["priority"] in ("Tinggi", "Sedang")
    assert res["priorityScore"] >= 78.0


def test_kasus_sulit_flags_operator_review():
    predictor = LenteraPredictor()
    text = (
        "Saya merasa kegiatan belajar di sekolah semakin tidak nyaman. Beberapa guru sering "
        "mengubah jadwal secara mendadak, sementara ada juga guru yang jarang masuk kelas. "
        "Ketika siswa mencoba menyampaikan keluhan, tidak ada kejelasan tindak lanjut dari pihak sekolah. "
        "Saya juga mendengar beberapa siswa mengalami hal serupa, tetapi belum tahu apakah masalah ini "
        "berkaitan dengan kebijakan sekolah atau pihak lain."
    )
    res = predictor.predict(raw_text=text, channel="Hotline Lapor Cak Eri")

    assert res["npsn"] is None
    assert res["verificationStatus"] == "Perlu Tinjauan"
    assert res["confidenceScore"] < 0.80
    assert len(res["verificationReasons"]) >= 2
    assert "klarifikasi" in res["priorityBreakdown"]["authorityLabel"].lower()


def test_duplicate_detection_flags_without_merging():
    predictor = LenteraPredictor()
    existing = [
        {
            "id": "AD-2026-0912",
            "rawText": "Toilet SMP Negeri 2 Surabaya rusak parah dan saluran air mampet sudah 3 minggu.",
            "category": "Sarana dan Prasarana",
            "npsn": "20532559",
        }
    ]
    res = predictor.predict(
        raw_text="Toilet di SMP Negeri 2 Surabaya masih rusak parah dan saluran airnya mampet.",
        channel="WargaKu",
        existing_complaints=existing,
    )
    assert res["potentialDuplicateOf"] == "AD-2026-0912"
    assert res["duplicateSimilarity"] >= 0.45


def test_csv_normalizer_autodetects_unknown_columns_and_sanitizes_formula():
    weird_csv = (
        "kolom_kode,kolom_tgl,kolom_cerita,kolom_extra\n"
        "WG-2026-991,2026-12-09,\"Toilet SMP Negeri 2 Surabaya rusak dan airnya mati sejak kemarin.\",=SUM(A1:A2)\n"
        "WG-2026-992,2026-12-09,\"Ada pungli iuran wajib Rp250.000 di SMP Negeri 6 Surabaya tanpa rincian.\",normal\n"
    )
    valid, invalid, info = normalize_csv_content(weird_csv, fallback_channel="WargaKu")
    assert len(valid) == 2
    assert len(invalid) == 0
    assert info["mapping"]["rawText"] == "kolom_cerita"
    assert info["mapping"]["reportedAt"] == "kolom_tgl"
    assert info["mapping"]["originalChannelId"] == "kolom_kode"
    assert valid[0]["rawPayload"]["kolom_extra"].startswith("'=SUM")


def test_http_api_health_predict_and_metrics():
    client = TestClient(app)

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["modelLoaded"] is True

    r_pred = client.post(
        "/predict",
        json={
            "rawText": "Ada tarikan iuran wajib Rp250.000 per siswa di SMP Negeri 6 Surabaya tanpa rincian tertulis.",
            "channel": "SP4N-LAPOR!",
        },
    )
    assert r_pred.status_code == 200
    data = r_pred.json()["data"]
    assert data["category"] == "Pungutan Pendidikan"
    assert data["npsn"] == "20532564"

    r_metrics = client.get("/metrics")
    assert r_metrics.status_code == 200
    assert r_metrics.json()["data"]["macroF1"] >= 0.85


def test_suroboyoan_dialect_classification_and_npsn():
    predictor = LenteraPredictor()

    # Sarpras dalam Bahasa Jawa Suroboyoan
    res_sarpras = predictor.predict(
        raw_text="Cak Eri, WC ne SMPN 2 Sby rusak nemen, banyune gak metu ket wingi, ojok meneng ae cak.",
        channel="Hotline Lapor Cak Eri",
    )
    assert res_sarpras["category"] == "Sarana dan Prasarana"
    assert res_sarpras["npsn"] == "20532559"
    assert res_sarpras["confidenceScore"] >= 0.80

    # Perundungan dalam Bahasa Jawa Suroboyoan
    res_bully = predictor.predict(
        raw_text="Cak, anake kulo ning SMPN 1 Surabaya dikeplak ambek dipoyoki kancane terus-terusan ket wingi.",
        channel="Hotline Lapor Cak Eri",
    )
    assert res_bully["category"] == "Kekerasan dan Perundungan"
    assert res_bully["npsn"] == "20532613"
    assert res_bully["priority"] == "Tinggi"


def test_typo_resilience_and_multi_issue_secondary_category():
    predictor = LenteraPredictor()

    # Typo resilience via word + char_wb n-grams
    res_typo = predictor.predict(
        raw_text="Toielt siswa di SMPN 2 Sby rsk parah pintu copot dan salurn air mmpet.",
        channel="Hotline Lapor Cak Eri",
    )
    assert res_typo["category"] == "Sarana dan Prasarana"
    assert res_typo["npsn"] == "20532559"

    # Multi-issue complaint detects secondaryCategory + flags Perlu Tinjauan
    res_multi = predictor.predict(
        raw_text=(
            "Toilet dan kamar mandi di SMP Negeri 2 Surabaya rusak parah, "
            "selain itu orang tua juga dipaksa bayar pungli uang gedung dan iuran komite Rp300.000."
        ),
        channel="WargaKu",
    )
    detected = {res_multi["category"], res_multi["secondaryCategory"]}
    assert "Sarana dan Prasarana" in detected
    assert "Pungutan Pendidikan" in detected
    assert res_multi["verificationStatus"] == "Perlu Tinjauan"

    # Regression: vague Lainnya text must NOT falsely trigger Kekerasan as secondaryCategory
    res_vague = predictor.predict(
        raw_text=(
            "Cak, Saya ingin bertanya tentang layanan pendidikan yang belum ada di pilihan kategori. "
            "Tolong dibantu cek ya, Cak. Arek-arek di sekolah juga bingung. Kejadiannya di wilayah Wonokromo."
        ),
        channel="Hotline Lapor Cak Eri",
    )
    assert res_vague["category"] == "Lainnya"
    assert res_vague["secondaryCategory"] is None
    assert res_vague["verificationStatus"] == "Perlu Tinjauan"


def test_ambiguous_multi_branch_school_name_returns_candidates():
    predictor = LenteraPredictor()
    res = predictor.predict(
        raw_text="Toilet siswa di SDN Wonokusumo rusak parah dan airnya mati sejak kemarin.",
        channel="WargaKu",
    )
    assert res["category"] == "Sarana dan Prasarana"
    assert res["npsn"] is None
    assert res["kecamatan"] == "Semampir"
    assert len(res["ambiguousSchoolCandidates"]) >= 3
    assert res["verificationStatus"] == "Perlu Tinjauan"


def test_spam_pii_multi_school_district_conflict_and_appreciation():
    predictor = LenteraPredictor()

    # 1. Spam / numbers-only guard (#68, #70)
    res_spam = predictor.predict(raw_text="123456789012345 !!! ???", channel="WargaKu")
    assert res_spam["isSpamOrLowSignal"] is True
    assert res_spam["confidenceTier"] == "Rendah"
    assert res_spam["verificationStatus"] == "Perlu Tinjauan"

    # 2. PII redaction (#72) — phone & NIK must not appear in normalized NLP trace
    res_pii = predictor.predict(
        raw_text="Toilet SMP Negeri 2 Surabaya rusak parah, hubungi saya di 081234567890 NIK 3578012345678901.",
        channel="Hotline Lapor Cak Eri",
    )
    assert res_pii["nlpTrace"]["piiRedacted"] is True
    assert "081234567890" not in res_pii["nlpTrace"]["normalized"]
    assert "3578012345678901" not in res_pii["nlpTrace"]["normalized"]

    # 3. Two schools & district conflict (#9, #10)
    res_conflict = predictor.predict(
        raw_text="Toilet di SMP Negeri 2 Surabaya dan SMP Negeri 1 Surabaya rusak parah di wilayah Wonokromo.",
        channel="WargaKu",
    )
    assert len(res_conflict["multipleSchoolsDetected"]) >= 2
    assert res_conflict["districtConflict"] is not None
    assert res_conflict["verificationStatus"] == "Perlu Tinjauan"

    # 4. Appreciation / praise detection (#19)
    res_praise = predictor.predict(
        raw_text="Terima kasih Dinas Pendidikan Surabaya, pelayanan sangat bagus dan memuaskan sekali!",
        channel="WargaKu",
    )
    assert res_praise["isAppreciation"] is True
    assert res_praise["verificationStatus"] == "Perlu Tinjauan"

    # 5. Information request + conflicting school/NPSN/district (CSV-0003 regression)
    res_info = predictor.predict(
        raw_text=(
            "Selamat pagi, izin menyampaikan laporan. Saya ingin melaporkan kondisi di "
            "('SMP Negeri 3 Surabaya', '20532614', 'Tegalsari'). Informasi yang saya cari "
            "belum tercantum pada pilihan kategori pengaduan. Mohon arahan kanal yang tepat."
        ),
        channel="WargaKu",
    )
    assert res_info["isInformationRequest"] is True
    assert res_info["category"] == "Lainnya"
    assert res_info["priority"] == "Rendah"
    assert res_info["npsn"] is None
    assert res_info["schoolName"] is None
    assert res_info["identityConflict"] is not None
    assert res_info["verificationStatus"] == "Perlu Tinjauan"
    assert res_info["messageType"] == "information_request"

    # 6. Explicit test-system / repeat spam phrase detection
    res_test_spam = predictor.predict(
        raw_text="Halo admin, ini cuma tes sistem dan percobaan pengiriman berulang saja.",
        channel="WargaKu",
    )
    assert res_test_spam["messageType"] == "test_or_spam"
    assert res_test_spam["isSpamOrLowSignal"] is True
    assert res_test_spam["category"] == "Lainnya"

    # 7. Unverified allegation gets lower priority score than direct confirmed report
    res_direct = predictor.predict(
        raw_text="Ada pungutan liar uang gedung Rp250.000 di SMP Negeri 6 Surabaya tanpa rincian tertulis.",
        channel="SP4N-LAPOR!",
    )
    res_allegation = predictor.predict(
        raw_text="Katanya dan kabarnya saya menduga ada pungutan liar uang gedung Rp250.000 di SMP Negeri 6 Surabaya, tapi belum terbukti.",
        channel="SP4N-LAPOR!",
    )
    assert res_allegation["isUnverifiedAllegation"] is True
    assert res_allegation["priorityScore"] < res_direct["priorityScore"]
    assert res_allegation["verificationStatus"] == "Perlu Tinjauan"


def test_qa_findings_date_amount_extraction_spam_ngram_and_calibration():
    predictor = LenteraPredictor()

    # FIND-004: Structured date & Rupiah amount extraction without leaking PII
    res_ent = predictor.predict(
        raw_text=(
            "Pada tanggal 12 Desember 2026 terjadi tarikan iuran wajib Rp250.000 per siswa "
            "di SMP Negeri 6 Surabaya. Hubungi 081234567890."
        ),
        channel="WargaKu",
    )
    assert "12 Desember 2026" in res_ent["extractedDates"]
    assert "Rp250.000" in res_ent["extractedAmounts"]
    assert "081234567890" not in " ".join(res_ent["extractedAmounts"])

    # FIND-008: Repeated n-gram spam gets messageType=test_or_spam
    res_rep = predictor.predict(
        raw_text="tolong cek kirim tolong cek kirim tolong cek kirim tolong cek kirim",
        channel="WargaKu",
    )
    assert res_rep["isSpamOrLowSignal"] is True
    assert res_rep["messageType"] == "test_or_spam"
    assert res_rep["category"] == "Lainnya"

    # FIND-003: Short vague ungrounded input caps confidenceTier to Rendah
    res_vague_short = predictor.predict(
        raw_text="Tolong bantu urusan sekolah saya, saya belum bisa menjelaskan detailnya.",
        channel="WargaKu",
    )
    assert res_vague_short["confidenceTier"] == "Rendah"
    assert res_vague_short["verificationStatus"] == "Perlu Tinjauan"

    # FIND-007: Unrelated Sarpras problems at the same school do NOT falsely trigger duplicate
    existing = [
        {
            "id": "AD-2026-0912",
            "rawText": "Toilet siswa di SMP Negeri 2 Surabaya rusak parah dan saluran air mampet.",
            "category": "Sarana dan Prasarana",
            "npsn": "20532559",
        }
    ]
    res_diff_issue = predictor.predict(
        raw_text="Kabel listrik di dekat lapangan SMP Negeri 2 Surabaya terkelupas dan membahayakan.",
        channel="WargaKu",
        existing_complaints=existing,
    )
    assert res_diff_issue["potentialDuplicateOf"] is None

    # FIND-002: Clear separation between Tenaga Pendidik and Pembelajaran
    res_gtk = predictor.predict(
        raw_text="Oknum guru piket di SMP Negeri 2 Surabaya sering datang terlambat dan jarang masuk kelas.",
        channel="WargaKu",
    )
    res_learn = predictor.predict(
        raw_text="Jadwal pelajaran dan penilaian remedial kurikulum di SMP Negeri 2 Surabaya sering berubah.",
        channel="WargaKu",
    )
    assert res_gtk["category"] == "Tenaga Pendidik"
    assert res_learn["category"] == "Pembelajaran"
