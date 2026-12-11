"""Unit test tabel `evaluasi_model` & endpoint `/evaluation/latest`."""


def test_get_latest_evaluasi_model(client):
    r = client.get("/api/v1/evaluation/latest")
    assert r.status_code == 200
    data = r.json()["data"]
    assert data is not None
    assert data["trainSize"] == 3033
    assert data["testSize"] == 9500
    assert data["accuracy"] == 0.9001
    assert data["macroF1"] == 0.8949
