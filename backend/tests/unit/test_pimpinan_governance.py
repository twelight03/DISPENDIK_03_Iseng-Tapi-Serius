"""Unit test fitur Tata Kelola Pimpinan: Ekspor CSV/Excel kustom, Hapus Aduan Selesai, & Bersihkan Log Rentang Waktu."""
import io
import openpyxl


def test_export_xlsx_with_filters_and_custom_columns(client, pimpinan_headers):
    r = client.get(
        "/api/v1/complaints/export/xlsx?columns=id,kategori,prioritas,status_tindak_lanjut",
        headers=pimpinan_headers,
    )
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    wb = openpyxl.load_workbook(io.BytesIO(r.content))
    ws = wb.active
    headers = [cell.value for cell in next(ws.iter_rows(min_row=1, max_row=1))]
    assert headers == ["ID Aduan", "Kategori", "Prioritas", "Status Tindak Lanjut"]


def test_purge_only_completed_and_blocks_operator(client, operator_headers, pimpinan_headers):
    # Buat 1 aduan aktif (Belum Ditindaklanjuti)
    r_act = client.post(
        "/api/v1/complaints",
        json={"channel": "WargaKu", "rawText": "Kursi kelas patah di SMP Negeri 2 Surabaya."},
        headers=operator_headers,
    )
    cid_active = r_act.json()["data"]["id"]

    # Operator ditolak 403 saat mencoba menghapus aduan
    assert client.post("/api/v1/complaints/purge", json={}, headers=operator_headers).status_code == 403
    assert client.delete(f"/api/v1/complaints/{cid_active}", headers=operator_headers).status_code == 403

    # Pimpinan ditolak 400 jika mencoba menghapus aduan yang masih aktif (belum Selesai)
    assert client.delete(f"/api/v1/complaints/{cid_active}", headers=pimpinan_headers).status_code == 400

    # Purge massal Pimpinan hanya menghapus yang Selesai; aduan aktif tetap aman
    r_purge = client.post("/api/v1/complaints/purge", json={}, headers=pimpinan_headers)
    assert r_purge.status_code == 200
    assert client.get(f"/api/v1/complaints/{cid_active}", headers=pimpinan_headers).status_code == 200


def test_purge_audit_logs_by_date_range_leaves_permanent_trace(client, operator_headers, pimpinan_headers):
    # Operator ditolak 403
    r_forbid = client.post(
        "/api/v1/audit/logs/purge",
        json={"dateFrom": "2020-01-01", "dateTo": "2020-12-31"},
        headers=operator_headers,
    )
    assert r_forbid.status_code == 403

    # Pimpinan membersihkan rentang tanggal lama -> sukses + tercatat ARSIP_HAPUS_LOG
    r_ok = client.post(
        "/api/v1/audit/logs/purge",
        json={"dateFrom": "2020-01-01", "dateTo": "2020-12-31"},
        headers=pimpinan_headers,
    )
    assert r_ok.status_code == 200
    logs = client.get("/api/v1/audit/logs?jenisAktivitas=ARSIP_HAPUS_LOG", headers=pimpinan_headers).json()["data"]
    assert len(logs) >= 1
    assert "2020-01-01" in logs[0]["summary"]
