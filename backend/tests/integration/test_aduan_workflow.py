"""Integration test workflow aduan: Optimistic Locking (409), State Machine, & Mandatory Completion Gate."""


def test_optimistic_locking_and_completion_gate_workflow(client, operator_headers):
    r = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Toilet SMP Negeri 2 Surabaya rusak dan tidak bisa dikunci."},
        headers=operator_headers,
    )
    assert r.status_code == 201
    cid = r.json()["data"]["id"]

    # Optimistic Locking: versi salah -> 409 Conflict
    r_conflict = client.patch(
        f"/api/v1/complaints/{cid}/verify",
        json={"version": 99, "verificationStatus": "Terverifikasi Operator"},
        headers=operator_headers,
    )
    assert r_conflict.status_code == 409

    # Verifikasi valid -> version 2
    r_ver = client.patch(
        f"/api/v1/complaints/{cid}/verify",
        json={"version": 1, "verificationStatus": "Terverifikasi Operator"},
        headers=operator_headers,
    )
    assert r_ver.status_code == 200
    assert r_ver.json()["data"]["version"] == 2

    # State machine: tidak boleh lompat langsung Belum Ditindaklanjuti -> Selesai
    r_jump = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 2, "status": "Selesai", "completionVerified": True, "completionNote": "OK"},
        headers=operator_headers,
    )
    assert r_jump.status_code == 400

    # Dalam Proses -> version 3
    r_proc = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 2, "status": "Dalam Proses", "note": "Sedang dikerjakan."},
        headers=operator_headers,
    )
    assert r_proc.status_code == 200

    # Completion Gate: Selesai tanpa completionNote -> 400
    r_gate = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"version": 3, "status": "Selesai", "completionVerified": False},
        headers=operator_headers,
    )
    assert r_gate.status_code == 400

    # Selesai valid -> 200
    r_done = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={
            "version": 3,
            "status": "Selesai",
            "completionVerified": True,
            "completionNote": "Toilet sudah diperbaiki dan berfungsi normal.",
        },
        headers=operator_headers,
    )
    assert r_done.status_code == 200
    assert r_done.json()["data"]["status"] == "Selesai"
    assert r_done.json()["data"]["completionVerified"] is True
