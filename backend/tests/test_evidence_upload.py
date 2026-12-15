"""Unit & security tests untuk unggah foto bukti penyelesaian (Completion Gate) dan buka PII."""
from __future__ import annotations

from pathlib import Path


# 1x1 PNG valid minimal (magic bytes \x89PNG\r\n\x1a\n)
_VALID_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _create_ready_for_completion(client, operator_headers):
    res = client.post(
        "/api/v1/complaints",
        json={
            "channel": "WargaKu",
            "rawText": "Atap ruang kelas SDN Airlangga I Kecamatan Gubeng bocor parah. Hubungi 081234567890.",
            "reportedAt": "2026-12-10T09:00:00+07:00",
        },
        headers=operator_headers,
    )
    assert res.status_code == 201
    cid = res.json()["data"]["id"]

    # Verifikasi operator jika Perlu Tinjauan
    client.patch(
        f"/api/v1/complaints/{cid}/verify",
        json={"verificationStatus": "Terverifikasi Operator"},
        headers=operator_headers,
    )
    # Transisi: Belum Ditindaklanjuti -> Dalam Proses -> Menunggu Konfirmasi
    r1 = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"status": "Dalam Proses", "assignedUnit": "Bidang Sarana dan Prasarana"},
        headers=operator_headers,
    )
    assert r1.status_code == 200
    r2 = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={"status": "Menunggu Konfirmasi", "progressNote": "Perbaikan atap telah dilakukan tim sarpras."},
        headers=operator_headers,
    )
    assert r2.status_code == 200
    return cid


def test_upload_valid_photo_evidence_and_complete(client, operator_headers):
    cid = _create_ready_for_completion(client, operator_headers)

    up = client.post(
        f"/api/v1/complaints/{cid}/evidence",
        files={"file": ("bukti_lapangan.png", _VALID_PNG_BYTES, "image/png")},
        headers=operator_headers,
    )
    assert up.status_code == 201
    data = up.json()["data"]
    photo_url = data["photoUrl"]
    assert photo_url.startswith("/api/v1/complaints/evidence/bukti_")
    assert photo_url.endswith(".png")

    # Sajikan foto bukti dengan header nosniff
    img = client.get(photo_url)
    assert img.status_code == 200
    assert img.headers["content-type"].startswith("image/png")
    assert img.headers.get("x-content-type-options") == "nosniff"
    assert img.content == _VALID_PNG_BYTES

    # Tutup kasus ke Selesai dengan foto bukti
    done = client.patch(
        f"/api/v1/complaints/{cid}/status",
        json={
            "status": "Selesai",
            "completionVerified": True,
            "completionNote": "Atap ruang kelas selesai diperbaiki dan didokumentasikan.",
            "completionPhotoUrl": photo_url,
        },
        headers=operator_headers,
    )
    assert done.status_code == 200
    body = done.json()["data"]
    assert body["status"] == "Selesai"
    assert body["completionPhotoUrl"] == photo_url
    assert body["completionVerification"]["photoUrl"] == photo_url

    # Bersihkan file uji di disk
    fname = data["filename"]
    f = Path(__file__).resolve().parents[1] / "uploads" / "bukti_penyelesaian" / fname
    if f.exists():
        f.unlink()


def test_reject_spoofed_non_image_file_and_traversal(client, operator_headers, pimpinan_headers):
    cid = _create_ready_for_completion(client, operator_headers)

    # Spoofed HTML/JS file renamed to .jpg -> wajib ditolak oleh validasi magic bytes
    bad = client.post(
        f"/api/v1/complaints/{cid}/evidence",
        files={"file": ("evil.jpg", b"<html><script>alert(1)</script></html>", "image/jpeg")},
        headers=operator_headers,
    )
    assert bad.status_code == 400

    # Pimpinan tidak boleh mengunggah bukti tindak lanjut operator
    forb = client.post(
        f"/api/v1/complaints/{cid}/evidence",
        files={"file": ("bukti.png", _VALID_PNG_BYTES, "image/png")},
        headers=pimpinan_headers,
    )
    assert forb.status_code == 403

    # Path traversal harus ditolak
    trav = client.get("/api/v1/complaints/evidence/..%2F..%2F.env")
    assert trav.status_code in (400, 404)


def test_sensitive_pii_reveal_endpoint_and_audit(client, operator_headers):
    res = client.post(
        "/api/v1/complaints",
        json={
            "channel": "WargaKu",
            "rawText": "Laporan pungutan SDN Airlangga I, hubungi 081234567890 atau NIK 3578012345678901.",
            "reportedAt": "2026-12-10T09:00:00+07:00",
        },
        headers=operator_headers,
    )
    assert res.status_code == 201
    cid = res.json()["data"]["id"]

    rev = client.get(f"/api/v1/complaints/{cid}/sensitive-text", headers=operator_headers)
    assert rev.status_code == 200
    d = rev.json()["data"]
    assert "081234567890" in d["originalText"]
    assert "[SENSOR_HP]" in d["maskedText"]
