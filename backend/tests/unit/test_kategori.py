"""Unit test tabel `kategori` (daftar & tambah kategori dinamis oleh Pimpinan)."""


def test_list_kategori(client):
    r = client.get("/api/v1/master/categories")
    assert r.status_code == 200
    names = {c["name"] for c in r.json()["data"]}
    assert "Sarana dan Prasarana" in names
    assert "Tenaga Pendidik" in names


def test_duplicate_kategori_rejected(client, pimpinan_headers):
    r = client.post(
        "/api/v1/master/categories",
        json={"name": "Sarana dan Prasarana", "subcategories": ["Umum"], "keywords": ["atap"]},
        headers=pimpinan_headers,
    )
    assert r.status_code == 409
