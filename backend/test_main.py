import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture
def database_file(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("DATALENS_DB", str(path))
    return path


def test_health_message(database_file):
    with TestClient(app) as client:
        assert client.get("/api/health").json() == {"message": "DataLens is running"}


def test_record_is_still_there_after_a_restart(database_file):
    with TestClient(app) as client:
        response = client.post("/api/test-records", json={"note": "  पहला record ₹  "})
        assert response.status_code == 201
        assert response.json()["note"] == "पहला record ₹"

    with TestClient(app) as client:
        records = client.get("/api/test-records").json()
    assert [r["note"] for r in records] == ["पहला record ₹"]


def test_empty_note_is_rejected(database_file):
    with TestClient(app) as client:
        assert client.post("/api/test-records", json={"note": "  "}).status_code == 422
        assert client.get("/api/test-records").json() == []
