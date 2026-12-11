"""Security Hardening Regression Tests (Headers, Header-Spoof Guard, Rate Limit, JSON Import Limit, JWT alg)."""
from app.config import settings
from app.rate_limit import login_rate_limiter


def test_security_headers_present(client):
    r = client.get("/health")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert r.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


def test_demo_role_header_ignored_when_disabled(client):
    prev = settings.ALLOW_DEMO_ROLE_HEADER
    try:
        settings.ALLOW_DEMO_ROLE_HEADER = False
        # Header spoof tidak boleh memberi akses endpoint Pimpinan
        r = client.post(
            "/api/v1/master/units",
            json={"name": "Spoof Unit"},
            headers={"X-Lentera-Role": "pimpinan"},
        )
        assert r.status_code == 401
    finally:
        settings.ALLOW_DEMO_ROLE_HEADER = prev


def test_json_batch_import_rejects_oversized_payload(client, operator_headers):
    prev = settings.MAX_IMPORT_ROWS
    try:
        settings.MAX_IMPORT_ROWS = 2
        r = client.post(
            "/api/v1/complaints/import",
            json={"rows": [{"rawText": "a"}, {"rawText": "b"}, {"rawText": "c"}]},
            headers=operator_headers,
        )
        assert r.status_code == 400
    finally:
        settings.MAX_IMPORT_ROWS = prev


def test_login_rate_limiter_returns_429(client):
    prev = settings.RATE_LIMIT_ENABLED
    try:
        settings.RATE_LIMIT_ENABLED = True
        login_rate_limiter.reset()
        for _ in range(10):
            r = client.post("/api/v1/auth/login", json={"username": "operator", "password": "wrong"})
            assert r.status_code == 401
        r_blocked = client.post("/api/v1/auth/login", json={"username": "operator", "password": "wrong"})
        assert r_blocked.status_code == 429
        assert "retry-after" in r_blocked.headers
    finally:
        login_rate_limiter.reset()
        settings.RATE_LIMIT_ENABLED = prev
