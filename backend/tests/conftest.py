"""Shared Pytest Fixtures untuk Unit, Integration, dan E2E Test Backend LENTERA."""
from __future__ import annotations

import os
from pathlib import Path
import sys
import tempfile

# Pastikan SQLite sementara terisolasi dari database XAMPP utama sebelum import app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
_tmp_ml_dir = Path(tempfile.mkdtemp(prefix="lentera_test_ml_"))
(_tmp_ml_dir / "data").mkdir(parents=True, exist_ok=True)
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_db.name).as_posix()}"
os.environ["ML_MODE"] = "model"
os.environ["RATE_LIMIT_ENABLED"] = "false"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient
import pytest

from app.database import Base, SessionLocal, engine
from app.main import app
from app.services import ml_adapter
from app.models import (
    EvaluasiModel,
    Kategori,
    Kecamatan,
    Pengguna,
    Sekolah,
    UnitPenanggungJawab,
)
from app.security import hash_password

# Cegah tes menulis feedback uji ke ml/data/feedback_labels.jsonl produksi
ml_adapter.ML_ROOT = _tmp_ml_dir


def _seed_test_db() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        u1 = UnitPenanggungJawab(nama_unit="Bidang Sarana dan Prasarana")
        u2 = UnitPenanggungJawab(nama_unit="Bidang GTK Dispendik")
        db.add_all([u1, u2])
        db.flush()

        db.add_all([
            Pengguna(
                nama_pengguna="operator",
                kata_sandi_hash=hash_password("operator123"),
                nama_lengkap="Operator Layanan Dispendik",
                peran="Operator",
                id_unit=u1.id,
            ),
            Pengguna(
                nama_pengguna="pimpinan",
                kata_sandi_hash=hash_password("pimpinan123"),
                nama_lengkap="Pimpinan Dinas Pendidikan Surabaya",
                peran="Pimpinan",
            ),
        ])
        db.add_all([
            Kecamatan(nama_kecamatan="Genteng", kode_bps="3578160", punya_geojson=True),
            Kecamatan(nama_kecamatan="Wonokromo", kode_bps="3578150", punya_geojson=True),
        ])
        db.add_all([
            Sekolah(
                npsn="20532559",
                nama_sekolah="SMP Negeri 2 Surabaya",
                alias_json=["smpn 2 surabaya", "smpn 2 sby"],
                status_sekolah="Negeri",
                jenjang="SMP",
                kecamatan="Genteng",
                kelurahan="Genteng",
                lintang=-7.2587,
                bujur=112.7421,
            ),
            Sekolah(
                npsn="20532568",
                nama_sekolah="SMP Negeri 3 Surabaya",
                alias_json=["smpn 3 surabaya"],
                status_sekolah="Negeri",
                jenjang="SMP",
                kecamatan="Genteng",
                kelurahan="Praban",
                lintang=-7.2541,
                bujur=112.7362,
            ),
        ])
        db.add_all([
            Kategori(
                nama_kategori="Sarana dan Prasarana",
                subkategori_json=["Ruang kelas", "Toilet/sanitasi"],
                kata_kunci_json=["toilet", "atap", "bocor"],
                kata_kunci_sub_json={"Toilet/sanitasi": ["toilet"]},
                unit_penanggung_jawab="Bidang Sarana dan Prasarana",
                urgensi_dasar=86,
                dampak_dasar=84,
            ),
            Kategori(
                nama_kategori="Tenaga Pendidik",
                subkategori_json=["Kedisiplinan", "Perilaku/etika"],
                kata_kunci_json=["guru", "terlambat"],
                kata_kunci_sub_json={"Kedisiplinan": ["terlambat"]},
                unit_penanggung_jawab="Bidang GTK Dispendik",
                urgensi_dasar=74,
                dampak_dasar=78,
            ),
        ])
        db.add(
            EvaluasiModel(
                versi_model="TF-IDF + CalibratedLinearSVC (QA 9.500)",
                jumlah_data_latih=3033,
                jumlah_data_uji=9500,
                macro_f1=0.8949,
                akurasi=0.9001,
                presisi_macro=0.8947,
                recall_macro=0.8958,
                matriks_kebingungan={"topConfusions": [{"true": "Pembelajaran", "pred": "Tenaga Pendidik", "count": 128}]},
            )
        )
        db.commit()
    finally:
        db.close()


@pytest.fixture(scope="session")
def client():
    _seed_test_db()
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="session")
def operator_headers(client: TestClient) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": "operator", "password": "operator123"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['accessToken']}"}


@pytest.fixture(scope="session")
def pimpinan_headers(client: TestClient) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": "pimpinan", "password": "pimpinan123"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['accessToken']}"}
