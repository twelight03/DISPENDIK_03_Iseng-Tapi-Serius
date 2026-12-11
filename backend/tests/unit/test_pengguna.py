"""Unit test tabel `pengguna` & hashing kata sandi."""
from app.models import Pengguna
from app.security import hash_password, verify_password


def test_password_hashing_and_verification():
    hashed = hash_password("rahasia123")
    assert hashed.startswith("pbkdf2_sha256$")
    assert verify_password("rahasia123", hashed) is True
    assert verify_password("salah", hashed) is False


def test_seeded_pengguna_roles_only_operator_and_pimpinan(db_session):
    roles = {u.peran for u in db_session.query(Pengguna).all()}
    assert roles == {"Operator", "Pimpinan"}
