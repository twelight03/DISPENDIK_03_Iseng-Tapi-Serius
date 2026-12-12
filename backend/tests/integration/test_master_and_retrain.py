"""Integration test CRUD Data Master lengkap, Feedback raw_text, & Retrain Model ML."""
import json

from app.models import EvaluasiModel, FeedbackModel


def test_master_units_and_districts_full_crud(client, operator_headers, pimpinan_headers):
    # Operator ditolak mengubah/menghapus master
    assert (
        client.patch(
            "/api/v1/master/units/1",
            json={"name": "Unit Ilegal"},
            headers=operator_headers,
        ).status_code
        == 403
    )
    assert (
        client.delete("/api/v1/master/districts/1", headers=operator_headers).status_code
        == 403
    )

    # Pimpinan tambah -> ubah -> hapus Unit
    r_u_add = client.post(
        "/api/v1/master/units",
        json={"name": "Bidang Pengujian Integrasi"},
        headers=pimpinan_headers,
    )
    assert r_u_add.status_code == 201
    uid = r_u_add.json()["data"]["id"]

    r_u_patch = client.patch(
        f"/api/v1/master/units/{uid}",
        json={"name": "Bidang Pengujian Integrasi v2"},
        headers=pimpinan_headers,
    )
    assert r_u_patch.status_code == 200
    assert r_u_patch.json()["data"]["name"] == "Bidang Pengujian Integrasi v2"

    r_u_del = client.delete(f"/api/v1/master/units/{uid}", headers=pimpinan_headers)
    assert r_u_del.status_code == 200

    # Pimpinan tambah -> ubah -> hapus Kecamatan
    r_d_add = client.post(
        "/api/v1/master/districts",
        json={"name": "Kecamatan Uji Integrasi", "hasGeojson": False},
        headers=pimpinan_headers,
    )
    assert r_d_add.status_code == 201
    did = r_d_add.json()["data"]["id"]

    r_d_patch = client.patch(
        f"/api/v1/master/districts/{did}",
        json={"name": "Kecamatan Uji Integrasi v2"},
        headers=pimpinan_headers,
    )
    assert r_d_patch.status_code == 200
    assert r_d_patch.json()["data"]["name"] == "Kecamatan Uji Integrasi v2"

    r_d_del = client.delete(f"/api/v1/master/districts/{did}", headers=pimpinan_headers)
    assert r_d_del.status_code == 200
    assert all(d["id"] != did for d in client.get("/api/v1/master/districts").json()["data"])

    # Sekolah mendukung limit sampai 2000
    r_sch = client.get("/api/v1/schools?limit=1500")
    assert r_sch.status_code == 200


def test_retrain_endpoint_marks_feedback_and_logs_evaluation(
    client, db_session, operator_headers, pimpinan_headers, monkeypatch
):
    # Buat 1 aduan agar FeedbackModel punya id_aduan FK yang valid
    r_c = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Kursi ruang kelas di SMP Negeri 2 Surabaya patah dan perlu diganti."},
        headers=operator_headers,
    )
    assert r_c.status_code == 201
    cid = r_c.json()["data"]["id"]

    # Tambahkan 1 feedback tertunda di DB
    db_session.add(
        FeedbackModel(
            id_aduan=cid,
            teks_tersensor="Kursi ruang kelas di SMP Negeri 2 Surabaya patah dan perlu diganti.",
            kategori_awal="Lainnya",
            kategori_koreksi="Sarana dan Prasarana",
            subkategori_koreksi="Ruang kelas",
            aktor="Operator Uji",
            sudah_dilatih=False,
        )
    )
    db_session.commit()

    # Operator ditolak 403
    r_op = client.post(
        "/api/v1/evaluation/retrain",
        json={"forcePromote": False},
        headers=operator_headers,
    )
    assert r_op.status_code == 403

    # Mock retrain_model agar artefak produksi tidak tertimpa saat test
    def _fake_retrain(force_promote: bool = False):
        return {
            "promoted": True,
            "previousMacroF1": 0.90,
            "reason": "Model baru dipromosikan dalam pengujian integrasi.",
            "metrics": {
                "trainedAt": "2026-12-12T12:00:00+07:00",
                "trainSamples": 2500,
                "testSamples": 625,
                "macroF1": 0.9125,
                "accuracy": 0.92,
                "precisionMacro": 0.91,
                "recallMacro": 0.915,
                "confusionMatrix": {"labels": ["Lainnya"], "matrix": [[10]]},
                "confusionPairs": [{"actual": "Pembelajaran", "predicted": "Tenaga Pendidik", "count": 3}],
                "isSimulationData": True,
            },
        }

    monkeypatch.setattr("app.routers.dashboard.retrain_model", _fake_retrain)

    prev_max_eval_id = (
        db_session.query(EvaluasiModel.id).order_by(EvaluasiModel.id.desc()).first()
    )
    prev_id = prev_max_eval_id[0] if prev_max_eval_id else 0

    try:
        r_pim = client.post(
            "/api/v1/evaluation/retrain",
            json={"forcePromote": False},
            headers=pimpinan_headers,
        )
        assert r_pim.status_code == 200
        payload = r_pim.json()["data"]
        assert payload["promoted"] is True
        assert payload["markedFeedbackCount"] >= 1

        # Feedback tertunda kini menjadi 0
        r_fb = client.get("/api/v1/evaluation/feedback", headers=pimpinan_headers)
        assert r_fb.status_code == 200
        assert r_fb.json()["meta"]["pendingRetrainCount"] == 0

        # Evaluasi terbaru tersimpan di DB
        r_ev = client.get("/api/v1/evaluation/latest")
        assert r_ev.status_code == 200
        assert r_ev.json()["data"]["macroF1"] == 0.9125
    finally:
        # Bersihkan row EvaluasiModel uji agar state DB tetap bersih untuk test lain
        db_session.query(EvaluasiModel).filter(EvaluasiModel.id > prev_id).delete(
            synchronize_session=False
        )
        db_session.commit()


def test_feedback_jsonl_snake_case_compatibility(tmp_path, monkeypatch):
    from app.services import ml_adapter
    from src.trainer import load_training_records

    (tmp_path / "data").mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(ml_adapter, "ML_ROOT", tmp_path)
    ml_adapter.record_ml_feedback(
        complaint_id="AD-2026-9999",
        raw_text="Atap kelas SMPN 2 Surabaya bocor parah saat hujan.",
        corrected_category="Sarana dan Prasarana",
        corrected_subcategory="Ruang kelas",
        actor="Operator Uji",
    )
    fb = tmp_path / "data" / "feedback_labels.jsonl"
    # Tambahkan juga format legacy rawText untuk memastikan kompatibilitas mundur
    with fb.open("a", encoding="utf-8") as f:
        f.write(
            json.dumps({"rawText": "Iuran seragam wajib di sekolah terlalu mahal.", "category": "Pungutan Pendidikan"})
            + "\n"
        )
    recs = load_training_records(seed_csv=tmp_path / "missing.csv", feedback_jsonl=fb)
    assert len(recs) == 2
    assert recs[0]["raw_text"] == "Atap kelas SMPN 2 Surabaya bocor parah saat hujan."
