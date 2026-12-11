"""Unit test otorisasi RBAC (`Operator` vs `Pimpinan`)."""


def test_operator_blocked_from_pimpinan_master_endpoints(client, operator_headers):
    r_unit = client.post("/api/v1/master/units", json={"name": "Unit Ilegal"}, headers=operator_headers)
    assert r_unit.status_code == 403

    r_dist = client.post("/api/v1/master/districts", json={"name": "Kec Ilegal"}, headers=operator_headers)
    assert r_dist.status_code == 403

    r_cat = client.post(
        "/api/v1/master/categories",
        json={"name": "Kategori Ilegal", "subcategories": ["Umum"], "keywords": ["uji"]},
        headers=operator_headers,
    )
    assert r_cat.status_code == 403


def test_pimpinan_allowed_on_master_endpoints(client, pimpinan_headers):
    r_unit = client.post("/api/v1/master/units", json={"name": "Unit Resmi Pimpinan"}, headers=pimpinan_headers)
    assert r_unit.status_code == 201
