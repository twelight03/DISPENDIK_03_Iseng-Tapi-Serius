"""Unit test adapter ML (`app.services.ml_adapter.predict_complaint`)."""
from app.services.ml_adapter import predict_complaint


def test_ml_adapter_predicts_category_and_masks_pii():
    res = predict_complaint(
        raw_text="Toilet di SMP Negeri 2 Surabaya rusak parah dan mampet. Hubungi 081234567890.",
        channel="WargaKu",
    )
    assert res["category"] == "Sarana dan Prasarana"
    assert res["npsn"] == "20532559"
    assert "[SENSOR_HP]" in res["rawText"]
    assert res["confidenceTier"] in ("Tinggi", "Sedang", "Rendah")


def test_ml_adapter_handles_suroboyoan_bullying():
    res = predict_complaint(
        raw_text="Rek, anakku wes ping piro diejek lan didorong koncone di kelas, saiki wedi mlebu sekolah.",
        channel="Hotline Lapor Cak Eri",
    )
    assert res["category"] == "Kekerasan dan Perundungan"
    assert res["priority"] == "Tinggi"
