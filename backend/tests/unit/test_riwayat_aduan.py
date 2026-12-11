"""Unit test tabel `riwayat_aduan` (audit kronologis append-only per aduan)."""


def test_riwayat_aduan_recorded_on_creation(client, operator_headers):
    r = client.post(
        "/api/v1/complaints",
        json={"channel": "SP4N-LAPOR!", "rawText": "Atap kelas SMP Negeri 3 Surabaya bocor."},
        headers=operator_headers,
    )
    assert r.status_code == 201
    data = r.json()["data"]
    assert len(data["histories"]) >= 1
    assert len(data["history"]) >= 1
    assert "SP4N-LAPOR!" in data["histories"][0]["action"]
