"""Integration test relasi antar-tabel (`aduan`, `sekolah`, `riwayat_aduan`, `tindak_lanjut`, `feedback_model`, `log_aktivitas`)."""
from app.models import Aduan, FeedbackModel, LogAktivitas, RiwayatAduan, TindakLanjut


def test_relations_between_aduan_sekolah_and_child_tables(client, operator_headers, db_session):
    r = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Kabel listrik terbuka di ruang kelas SMP Negeri 2 Surabaya."},
        headers=operator_headers,
    )
    assert r.status_code == 201
    cid = r.json()["data"]["id"]

    # Override kategori -> harus buat baris di `feedback_model` & `riwayat_aduan` & `log_aktivitas`
    r_ov = client.patch(
        f"/api/v1/complaints/{cid}/classification",
        json={
            "version": 1,
            "category": "Administrasi Pendidikan",
            "subcategory": "Pelayanan administrasi",
            "verificationStatus": "Terverifikasi Operator",
            "reason": "Uji relasi feedback_model",
        },
        headers=operator_headers,
    )
    assert r_ov.status_code == 200

    # Ubah status -> harus buat baris di `tindak_lanjut`
    r_st = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 2, "status": "Dalam Proses", "note": "Petugas menuju lokasi."},
        headers=operator_headers,
    )
    assert r_st.status_code == 200

    aduan_row = db_session.query(Aduan).filter(Aduan.id == cid).first()
    assert aduan_row is not None
    assert aduan_row.npsn == "20532559"
    assert db_session.query(RiwayatAduan).filter(RiwayatAduan.id_aduan == cid).count() >= 3
    assert db_session.query(TindakLanjut).filter(TindakLanjut.id_aduan == cid).count() >= 1
    assert db_session.query(FeedbackModel).filter(FeedbackModel.id_aduan == cid).count() >= 1
    assert db_session.query(LogAktivitas).filter(LogAktivitas.id_target == cid).count() >= 3


def test_fictitious_school_never_creates_fake_npsn(client, operator_headers):
    r = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Atap bocor di SMP Negeri 999 Fiktif Surabaya."},
        headers=operator_headers,
    )
    assert r.status_code == 201
    data = r.json()["data"]
    assert data["npsn"] is None
    assert data["lat"] is None
    assert data["lng"] is None
