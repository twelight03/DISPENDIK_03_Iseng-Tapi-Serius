"""Unit test tabel `aduan` & helper layanan aduan."""
from app.services.complaint_service import generate_complaint_id, parse_reported_at


def test_parse_reported_at_formats():
    dt1 = parse_reported_at("2026-12-08T09:42:00+07:00")
    assert (dt1.year, dt1.month, dt1.day, dt1.hour, dt1.minute) == (2026, 12, 8, 9, 42)
    dt2 = parse_reported_at("08/12/2026")
    assert (dt2.year, dt2.month, dt2.day) == (2026, 12, 8)
    dt3 = parse_reported_at(None)
    assert dt3.year >= 2026


def test_generate_complaint_id_format(db_session):
    cid = generate_complaint_id(db_session)
    assert cid.startswith("AD-")
    assert len(cid.split("-")) == 3


def test_create_and_list_aduan_endpoint(client, operator_headers):
    r = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Toilet SMP Negeri 2 Surabaya rusak dan mampet."},
        headers=operator_headers,
    )
    assert r.status_code == 201
    data = r.json()["data"]
    assert data["id"].startswith("AD-")
    assert data["category"] == "Sarana dan Prasarana"

    r_list = client.get("/api/v1/complaints?limit=10", headers=operator_headers)
    assert r_list.status_code == 200
    assert r_list.json()["meta"]["total"] >= 1
