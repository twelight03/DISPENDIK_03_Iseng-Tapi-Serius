"""Unit test autentikasi JWT (`/auth/login`, `/auth/me`, token invalid)."""


def test_login_success_and_me(client):
    r = client.post("/api/v1/auth/login", json={"username": "operator", "password": "operator123"})
    assert r.status_code == 200
    token = r.json()["data"]["accessToken"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["data"]["username"] == "operator"
    assert me.json()["data"]["role"] == "Operator"


def test_login_invalid_credentials_and_bad_token(client):
    r_bad = client.post("/api/v1/auth/login", json={"username": "operator", "password": "wrong"})
    assert r_bad.status_code == 401

    r_unauth = client.get("/api/v1/auth/me")
    assert r_unauth.status_code == 401

    r_tamper = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer abc.def.ghi"})
    assert r_tamper.status_code == 401
