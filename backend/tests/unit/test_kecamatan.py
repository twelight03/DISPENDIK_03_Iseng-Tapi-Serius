"""Unit test tabel `kecamatan` (daftar & tambah kecamatan oleh Pimpinan)."""


def test_list_and_create_kecamatan(client, pimpinan_headers):
    r = client.get("/api/v1/master/districts")
    assert r.status_code == 200
    names = {d["name"] for d in r.json()["data"]}
    assert "Genteng" in names

    r_add = client.post(
        "/api/v1/master/districts",
        json={"name": "Kecamatan Uji", "bpsCode": "3578999", "hasGeojson": False},
        headers=pimpinan_headers,
    )
    assert r_add.status_code == 201
    assert r_add.json()["data"]["name"] == "Kecamatan Uji"

    # Duplikat harus ditolak 409
    r_dup = client.post(
        "/api/v1/master/districts",
        json={"name": "Kecamatan Uji"},
        headers=pimpinan_headers,
    )
    assert r_dup.status_code == 409
