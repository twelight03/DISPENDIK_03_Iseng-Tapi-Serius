"""Integration tests untuk ketahanan kegagalan DB rollback, concurrency 2 operator, & sync sekolah."""
import json

from app.models import Aduan, RiwayatAduan, Sekolah
from app.schemas import ComplaintCreateRequest
from app.services.complaint_service import create_complaint
from scripts.sync_schools_to_db import sync_schools_from_json


def test_db_rollback_leaves_no_partial_records_on_commit_error(db_session, monkeypatch):
    before_aduan = db_session.query(Aduan).count()
    before_hist = db_session.query(RiwayatAduan).count()

    def _boom():
        raise RuntimeError("Simulasi koneksi database terputus saat commit.")

    monkeypatch.setattr(db_session, "commit", _boom)

    try:
        create_complaint(
            db_session,
            ComplaintCreateRequest(
                channel="WargaKu",
                rawText="Plafon ruang kelas di SMP Negeri 2 Surabaya bocor parah.",
            ),
        )
        assert False, "Seharusnya melempar RuntimeError"
    except RuntimeError:
        db_session.rollback()

    assert db_session.query(Aduan).count() == before_aduan
    assert db_session.query(RiwayatAduan).count() == before_hist


def test_two_operators_concurrent_edit_optimistic_locking(client, operator_headers):
    r_c = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Atap kelas di SMP Negeri 2 Surabaya bocor saat hujan."},
        headers=operator_headers,
    )
    assert r_c.status_code == 201
    cid = r_c.json()["data"]["id"]

    # Operator A dan B membaca versi yang sama (version=1)
    r_a = client.patch(
        f"/api/v1/complaints/{cid}/classification",
        json={"version": 1, "verificationStatus": "Terverifikasi Operator", "reason": "Operator A"},
        headers=operator_headers,
    )
    assert r_a.status_code == 200
    assert r_a.json()["data"]["version"] == 2

    # Operator B mencoba menyimpan dengan versi lama (version=1) -> wajib ditolak 409 Conflict
    r_b = client.patch(
        f"/api/v1/complaints/{cid}/classification",
        json={"version": 1, "category": "Lainnya", "reason": "Operator B"},
        headers=operator_headers,
    )
    assert r_b.status_code == 409


def test_periodic_school_sync_upsert(db_session, tmp_path):
    sample = [
        {
            "npsn": "20532559",
            "schoolName": "SMP Negeri 2 Surabaya",
            "aliases": ["smpn 2 surabaya"],
            "status": "Negeri",
            "level": "SMP",
            "kecamatan": "Genteng",
            "kelurahan": "Genteng",
            "lat": -7.2587,
            "lng": 112.7421,
        },
        {
            "npsn": "99990001",
            "schoolName": "SDN Uji Sinkronisasi Surabaya",
            "aliases": ["sdn uji sync"],
            "status": "Negeri",
            "level": "SD",
            "kecamatan": "Wonokromo",
            "kelurahan": "Wonokromo",
            "lat": -7.2911,
            "lng": 112.7311,
        },
    ]
    json_file = tmp_path / "schools_test.json"
    json_file.write_text(json.dumps(sample), encoding="utf-8")

    try:
        res = sync_schools_from_json(db_session, json_path=json_file)
        assert res["inserted"] == 1
        added = db_session.query(Sekolah).filter(Sekolah.npsn == "99990001").first()
        assert added is not None
        assert added.nama_sekolah == "SDN Uji Sinkronisasi Surabaya"
    finally:
        db_session.query(Sekolah).filter(Sekolah.npsn == "99990001").delete()
        db_session.commit()
