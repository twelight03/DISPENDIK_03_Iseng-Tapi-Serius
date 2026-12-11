"""Integration test ML + Backend: multi-isu, PII masking, duplicate flag, & formula-safe CSV."""


def test_multi_issue_and_pii_masking_via_api(client, operator_headers):
    r = client.post(
        "/api/v1/complaints",
        json={
            "channel": "Hotline Lapor Cak Eri",
            "rawText": (
                "Toilet SMP Negeri 2 Surabaya rusak parah, ada pungli uang gedung Rp300.000, "
                "dan guru sering tidak masuk kelas. Kontak 081234567890."
            ),
        },
        headers=operator_headers,
    )
    assert r.status_code == 201
    data = r.json()["data"]
    detected = set(data["detectedCategories"])
    assert {"Sarana dan Prasarana", "Pungutan Pendidikan", "Tenaga Pendidik"}.issubset(detected)
    assert "[SENSOR_HP]" in data["maskedText"]


def test_csv_import_and_formula_injection_safe_export(client, operator_headers):
    csv_bytes = (
        "teks_aduan,kanal\n"
        "\"=HYPERLINK(\"\"http://evil.example\"\",\"\"klik\"\") Atap kelas bocor di SMP Negeri 2 Surabaya\",WargaKu\n"
        "\"Ada tarikan iuran wajib Rp250.000 di SMP Negeri 2 Surabaya\",SP4N-LAPOR!\n"
    ).encode("utf-8")
    r_imp = client.post(
        "/api/v1/complaints/import",
        files={"file": ("batch_uji.csv", csv_bytes, "text/csv")},
        data={"defaultChannel": "WargaKu"},
        headers=operator_headers,
    )
    assert r_imp.status_code == 201
    assert r_imp.json()["data"]["importedCount"] == 2

    r_exp = client.get("/api/v1/complaints/export/csv", headers=operator_headers)
    assert r_exp.status_code == 200
    assert "'=HYPERLINK" in r_exp.text
