import hashlib

import pytest
from fastapi.testclient import TestClient

import users
from conftest import PASSWORD, sign_up
from database import connect
from main import app
from test_files import LEDGER, upload


@pytest.fixture
def stranger(client):
    with TestClient(app) as other:
        yield other


def test_everything_needs_an_account(stranger):
    assert stranger.get("/api/session").json() == {"user": None, "signup": True, "ai": False}
    for path in ("/api/files", "/api/files/1/figures", "/api/files/1/export/csv", "/api/test-records"):
        assert stranger.get(path).status_code == 401
    assert upload(stranger, LEDGER).status_code == 401


def test_nobody_reaches_another_persons_file(client, stranger):
    file = upload(client, LEDGER).json()
    mine = f"/api/files/{file['id']}"
    client.put(f"{mine}/matches", json=file["suggested"])
    sign_up(stranger, "Ravi")
    assert stranger.get("/api/files").json() == []
    paths = ["", "/rows", "/quality", "/quality/missing", "/accounts", "/ledger", "/figures", "/explain/revenue",
             "/compare", "/statistics", "/export/csv", "/export/excel"]
    for path in paths:
        assert client.get(mine + path).status_code == 200, path
        assert stranger.get(mine + path).status_code == 404, path
    for method, path, body in [
        ("DELETE", "", None), ("PUT", "/current", None), ("PUT", "/sheet", {"sheet": "x"}),
        ("PUT", "/matches", file["suggested"]), ("POST", "/fixes", {"problem": "missing", "action": "keep"}),
        ("PUT", "/fixes/1/undo", None), ("PUT", "/accounts", {"rent": "rent"}),
        ("POST", "/questions", {"question": "x"}), ("POST", "/ai-summary", None),
    ]:
        assert stranger.request(method, mine + path, json=body).status_code == 404, path
    # One person's uploads don't change which file another has open.
    upload(stranger, LEDGER)
    assert client.get("/api/files").json()[0]["is_current"]


def test_signing_in_and_out(client):
    assert client.delete("/api/session").status_code == 204
    assert client.get("/api/files").status_code == 401
    wrong = client.post("/api/session", json={"name": "Asha", "password": "wrong"})
    unknown = client.post("/api/session", json={"name": "Nobody", "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 422
    assert wrong.json() == unknown.json()
    right = client.post("/api/session", json={"name": " asha ", "password": PASSWORD})
    assert right.json()["user"] == "Asha"
    cookie = right.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "; secure" not in cookie
    online = client.post("/api/session", json={"name": "Asha", "password": PASSWORD}, headers={"x-forwarded-proto": "https"})
    assert "; secure" in online.headers["set-cookie"].lower()


def test_too_many_wrong_passwords(client):
    for _ in range(users.MOST_TRIES):
        client.post("/api/session", json={"name": "Asha", "password": "wrong"})
    answer = client.post("/api/session", json={"name": "Asha", "password": PASSWORD})
    assert "Wait 15 minutes" in answer.json()["detail"]


def test_new_accounts_are_checked(client, stranger, monkeypatch):
    def refused(name, password):
        answer = stranger.post("/api/account", json={"name": name, "password": password})
        assert answer.status_code == 422
        return answer.json()["detail"]

    assert "at least 10" in refused("Ravi", "short")
    assert "taken" in refused("ASHA", PASSWORD)
    monkeypatch.setenv("DATALENS_SIGNUP", "off")
    assert "switched off" in refused("Ravi", PASSWORD)


def test_changing_the_password_signs_out_everywhere_else(client, stranger):
    stranger.post("/api/session", json={"name": "Asha", "password": PASSWORD})
    url = "/api/account/password"
    assert client.put(url, json={"old": "wrong", "new": "another password"}).status_code == 422
    assert client.put(url, json={"old": PASSWORD, "new": "short"}).status_code == 422
    assert client.put(url, json={"old": PASSWORD, "new": "another password"}).status_code == 204
    assert client.get("/api/files").status_code == 200
    assert stranger.get("/api/files").status_code == 401


def test_deleting_an_account_deletes_all_its_data(client, tmp_path):
    file = upload(client, LEDGER).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    client.post(f"/api/files/{file['id']}/fixes", json={"problem": "missing", "action": "keep"})
    client.put(f"/api/files/{file['id']}/accounts", json={"Rent": "rent"})
    client.post("/api/test-records", json={"note": "x"})
    client.post("/api/student/entries/friend", json={"name": "Kabir"})
    client.put("/api/student/settings", json={"startup": True})
    assert client.post("/api/account/delete", json={"password": "wrong"}).status_code == 422
    assert client.post("/api/account/delete", json={"password": PASSWORD}).status_code == 204
    with connect() as db:
        tables = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'")]
        assert len(tables) == 10
        assert {t: db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in tables} == dict.fromkeys(tables, 0)
    assert list((tmp_path / "uploads").iterdir()) == []


def test_the_first_account_takes_over_files_from_before_accounts(client):
    upload(client, LEDGER)
    with connect() as db:
        db.execute("UPDATE files SET user_id = NULL")
        db.execute("DELETE FROM sessions")
        db.execute("DELETE FROM users")
    client.cookies.clear()
    sign_up(client, "Namit")
    assert len(client.get("/api/files").json()) == 1


def test_a_database_from_an_older_version_is_brought_up_to_date(tmp_path, monkeypatch):
    import sqlite3

    monkeypatch.setenv("DATALENS_DB", str(tmp_path / "old.db"))
    old = sqlite3.connect(tmp_path / "old.db")
    old.execute("CREATE TABLE test_records (id INTEGER PRIMARY KEY, note TEXT NOT NULL, created_at TEXT DEFAULT 'x')")
    old.execute("INSERT INTO test_records (note) VALUES ('before')")
    old.commit()
    old.close()
    for _ in range(2):  # and starting again does no harm
        with TestClient(app) as client:
            pass
    with TestClient(app) as client:
        sign_up(client)
        assert [r["note"] for r in client.get("/api/test-records").json()] == ["before"]


def test_requests_from_other_websites_are_refused(client):
    answer = client.post("/api/test-records", json={"note": "x"}, headers={"sec-fetch-site": "cross-site"})
    assert answer.status_code == 403
    headers = client.get("/api/files").headers
    assert headers["cache-control"] == "no-store"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]


def test_the_real_scrambling(monkeypatch):
    monkeypatch.undo()
    protected = users._protect("secret words")
    assert "secret" not in protected
    assert users._matches("secret words", protected)
    assert not users._matches("secret word", protected)
    salt = bytes.fromhex(protected.split("$")[0])
    assert protected.split("$")[1] == hashlib.scrypt(b"secret words", salt=salt, n=2**15, r=8, p=1, maxmem=2**26).hex()
