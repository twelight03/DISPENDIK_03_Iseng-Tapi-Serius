"""End-to-End Test: Alur lengkap LENTERA (Operator + Pimpinan + Dashboard + Peta + Audit Log CSV)."""


def test_full_lentera_end_to_end_flow(client, operator_headers, pimpinan_headers):
    # 1. Operator input aduan baru
    r_create = client.post(
        "/api/v1/complaints",
        json={
            "channel": "WargaKu",
            "rawText": "Plafon ruang kelas di SMP Negeri 2 Surabaya retak dan serpihan jatuh dekat meja siswa.",
            "reporterName": "Wali Murid Uji",
        },
        headers=operator_headers,
    )
    assert r_create.status_code == 201
    cid = r_create.json()["data"]["id"]
    assert r_create.json()["data"]["priority"] == "Tinggi"

    # 2. Operator verifikasi klasifikasi
    r_ver = client.patch(
        f"/api/v1/complaints/{cid}/classification",
        json={"version": 1, "verificationStatus": "Terverifikasi Operator"},
        headers=operator_headers,
    )
    assert r_ver.status_code == 200

    # 3. Operator tindak lanjut -> Dalam Proses -> Menunggu Konfirmasi -> Selesai
    assert client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 2, "status": "Dalam Proses", "progressNote": "Tim sarpras mengecek plafon."},
        headers=operator_headers,
    ).status_code == 200

    assert client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 3, "status": "Menunggu Konfirmasi", "progressNote": "Perbaikan plafon selesai."},
        headers=operator_headers,
    ).status_code == 200

    r_done = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={
            "version": 4,
            "status": "Selesai",
            "completionVerification": {"verified": True, "note": "Plafon telah diganti dan aman."},
        },
        headers=operator_headers,
    )
    assert r_done.status_code == 200
    assert r_done.json()["data"]["status"] == "Selesai"

    # 4. Pimpinan memantau Dashboard, Peta, Evaluasi, & Log Aktivitas + Cetak CSV
    assert client.get("/api/v1/dashboard/summary").json()["data"]["totalComplaints"] >= 1
    assert len(client.get("/api/v1/dashboard/map").json()["data"]["schoolMarkers"]) >= 1
    assert client.get("/api/v1/evaluation/latest").json()["data"]["accuracy"] == 0.9001

    logs = client.get(f"/api/v1/audit/logs?idTarget={cid}", headers=pimpinan_headers)
    assert logs.status_code == 200
    types = {row["activityType"] for row in logs.json()["data"]}
    assert {"BUAT_ADUAN", "VERIFIKASI_OVERRIDE", "TINDAK_LANJUT", "SELESAIKAN_ADUAN"}.issubset(types)

    csv_logs = client.get("/api/v1/audit/logs/export/csv", headers=pimpinan_headers)
    assert csv_logs.status_code == 200
    assert cid in csv_logs.text
