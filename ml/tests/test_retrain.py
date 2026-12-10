import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.predictor import LenteraPredictor
from src.trainer import train_and_promote


def test_dynamic_category_hybrid_fallback_and_safe_retrain(tmp_path):
    # Copy registry & current artifacts into isolated temp workspace so real artifacts stay clean
    reg_copy = tmp_path / "categories_registry.json"
    shutil.copy2(ROOT / "data" / "categories_registry.json", reg_copy)

    cur_dir = tmp_path / "current"
    arc_dir = tmp_path / "archive"
    cur_dir.mkdir()
    shutil.copy2(ROOT / "artifacts" / "current" / "lentera_tfidf_svm.joblib", cur_dir / "lentera_tfidf_svm.joblib")
    shutil.copy2(ROOT / "artifacts" / "current" / "metrics.json", cur_dir / "metrics.json")

    fb_path = tmp_path / "feedback_labels.jsonl"
    predictor = LenteraPredictor(
        model_path=cur_dir / "lentera_tfidf_svm.joblib",
        registry_path=reg_copy,
        feedback_path=fb_path,
    )

    # 1. Pimpinan menambahkan kategori baru ("Transportasi Sekolah")
    seed_examples = [
        "Bus sekolah gratis rute Krembangan ke SMP Negeri 2 Surabaya sering terlambat datang pagi hari.",
        "Armada angkutan bus sekolah di wilayah Tandes mogok dan siswa menunggu lama di halte.",
        "Jadwal penjemputan bus sekolah gratis Dispendik di Genteng tidak menentu sejak minggu lalu.",
        "Halte bus sekolah depan SDN Kertajaya kurang aman dan sopir angkutan pelajar sering terlewat.",
        "Mohon penambahan rute bus sekolah gratis untuk siswa SMP Negeri 19 Surabaya di Sukolilo.",
        "Layanan transportasi bus sekolah pelajar di Wonokromo sering penuh dan tidak terangkut semua.",
        "Supir angkutan bus sekolah gratis di Bubutan kurang disiplin terhadap jam keberangkatan.",
        "Rute transportasi pelajar bus sekolah di Rungkut belum menjangkau permukiman padat siswa.",
    ]
    reg_res = predictor.register_category(
        name="Transportasi Sekolah",
        subcategories=["Bus sekolah gratis", "Halte & rute pelajar"],
        keywords=["bus sekolah", "angkutan pelajar", "halte bus", "transportasi pelajar"],
        seed_examples=seed_examples,
    )
    assert reg_res["seedExamplesSaved"] == 8

    # 2. Sebelum retrain: hybrid fallback langsung mendeteksi kategori baru dengan Perlu Tinjauan
    pre_res = predictor.predict(
        raw_text="Bus sekolah gratis dan halte bus di depan SMP Negeri 2 Surabaya sering terlambat.",
        channel="WargaKu",
    )
    assert pre_res["category"] == "Transportasi Sekolah"
    assert pre_res["verificationStatus"] == "Perlu Tinjauan"

    # 3. Retrain aman menggabungkan seed_complaints_id.csv + feedback_labels.jsonl (kini 10 kelas)
    train_res = train_and_promote(
        seed_csv=ROOT / "data" / "seed_complaints_id.csv",
        feedback_jsonl=fb_path,
        current_dir=cur_dir,
        archive_dir=arc_dir,
    )
    assert train_res["promoted"] is True
    assert "Transportasi Sekolah" in train_res["metrics"]["classes"]
    assert len(list(arc_dir.iterdir())) == 1  # versi lama terarsip untuk rollback
