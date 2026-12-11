"""Unit test tabel `unit_penanggung_jawab` (CRUD & soft-delete oleh Pimpinan)."""


def test_crud_unit_penanggung_jawab(client, pimpinan_headers):
    r_create = client.post(
        "/api/v1/master/units",
        json={"name": "Bidang Kurikulum Uji"},
        headers=pimpinan_headers,
    )
    assert r_create.status_code == 201
    uid = r_create.json()["data"]["id"]

    r_list = client.get("/api/v1/master/units")
    assert any(u["id"] == uid for u in r_list.json()["data"])

    r_del = client.delete(f"/api/v1/master/units/{uid}", headers=pimpinan_headers)
    assert r_del.status_code == 200
    assert r_del.json()["data"]["deleted"] is True

    # Setelah soft-delete tidak muncul di daftar aktif
    r_after = client.get("/api/v1/master/units")
    assert all(u["id"] != uid for u in r_after.json()["data"])
