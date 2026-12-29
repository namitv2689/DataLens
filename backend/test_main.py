from fastapi.testclient import TestClient

import main
from main import app


def test_health_message(client):
    assert client.get("/api/health").json() == {"message": "DataLens is running"}


def test_record_is_still_there_after_a_restart(client):
    response = client.post("/api/test-records", json={"note": "  पहला record ₹  "})
    assert response.status_code == 201
    assert response.json()["note"] == "पहला record ₹"
    with TestClient(app, cookies=client.cookies) as restarted:
        assert [r["note"] for r in restarted.get("/api/test-records").json()] == ["पहला record ₹"]


def test_empty_note_is_rejected(client):
    assert client.post("/api/test-records", json={"note": "  "}).status_code == 422
    assert client.get("/api/test-records").json() == []


def test_the_built_pages_are_given_out(client, tmp_path, monkeypatch):
    pages = tmp_path / "dist"
    monkeypatch.setattr(main, "PAGES", pages)
    assert client.get("/overview").status_code == 404
    pages.mkdir()
    (pages / "index.html").write_text("the app")
    (pages / "site.css").write_text("the look")
    (tmp_path / "secret.txt").write_text("secret")
    assert client.get("/").text == client.get("/overview").text == "the app"
    assert client.get("/site.css").text == "the look"
    assert "secret" not in client.get("/%2e%2e/secret.txt").text
    assert client.get("/api/nothing").status_code == 404
