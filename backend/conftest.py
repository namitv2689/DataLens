"""Shared by every test file."""

import pytest
from fastapi.testclient import TestClient

import users
from main import app

PASSWORD = "a long password"


def sign_up(client, name="Asha"):
    response = client.post("/api/account", json={"name": name, "password": PASSWORD})
    assert response.status_code == 201, response.json()
    return client


@pytest.fixture(autouse=True)
def quick_passwords(monkeypatch):
    """Real scrambling is slow on purpose. test_users.py checks the real one."""
    monkeypatch.setattr(users, "_scramble", lambda password, salt: (salt + password.encode()).hex())
    monkeypatch.setattr(users, "NOBODY", users._protect("nobody"))
    users._wrong.clear()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATALENS_DB", str(tmp_path / "test.db"))
    monkeypatch.delenv("DATALENS_SIGNUP", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    with TestClient(app) as client:
        yield sign_up(client)
