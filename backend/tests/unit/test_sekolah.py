"""Unit test tabel `sekolah` (pencarian berdasarkan nama, NPSN, kecamatan, jenjang)."""


def test_list_and_search_sekolah(client):
    r_all = client.get("/api/v1/schools")
    assert r_all.status_code == 200
    assert r_all.json()["meta"]["total"] >= 2

    r_q = client.get("/api/v1/schools?q=20532559")
    assert r_q.status_code == 200
    rows = r_q.json()["data"]
    assert len(rows) == 1
    assert rows[0]["schoolName"] == "SMP Negeri 2 Surabaya"
    assert rows[0]["kecamatan"] == "Genteng"
