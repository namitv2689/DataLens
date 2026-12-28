import pytest
from fastapi.testclient import TestClient

import matching
import quality
from main import app
from test_files import upload

LEDGER = """Entry,Date,Region,Account,Amount
E1,01-04-2026,North,Rent,"₹50,000"
E2,02-04-2026,,Rent,"₹52,000"
E3,03-04-2026,South,Rent,not known
E1,01-04-2026,North,Rent,"₹50,000"
E5,2026/04/05,South,Rent,"₹50,00,000"
E6,31-13-2026,South,Rent,"₹49,000"
"""


@pytest.fixture
def ledger(client):
    file = upload(client, LEDGER).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    return f"/api/files/{file['id']}"


def counts(overview):
    return {problem: found["count"] for problem, found in overview["problems"].items()}


def cells(client, ledger, problem):
    return client.get(f"{ledger}/quality/{problem}").json()["cells"]


def fix(client, ledger, problem, action, **more):
    return client.post(f"{ledger}/fixes", json={"problem": problem, "action": action, **more})


FOUND = {"missing": 1, "unreadable": 2, "duplicates": 1, "date_formats": 1, "unusual": 1}


def test_every_problem_is_found(client, ledger, date_reader):
    overview = client.get(f"{ledger}/quality").json()
    assert counts(overview) == FOUND
    assert (overview["received"], overview["retained"], overview["affected"]) == (6, 6, 5)
    assert overview["missing"] == {"date": 0, "account": 0, "amount": 0, "region": 1}
    assert [c["field"] for c in cells(client, ledger, "unreadable")] == ["amount", "date"]
    duplicate = cells(client, ledger, "duplicates")[0]
    assert (duplicate["row_number"], duplicate["repeats"], duplicate["differs"]) == (5, 2, [])


def test_checks_work_before_read_date_is_written(client, ledger, no_date_reader):
    overview = client.get(f"{ledger}/quality").json()
    assert counts(overview) == FOUND
    assert overview["unread_dates"] == 4


def test_dates_are_read_once_read_date_is_written(client, monkeypatch):
    def not_written(text):
        raise NotImplementedError

    monkeypatch.setattr(matching, "read_date", not_written)
    file = upload(client, LEDGER).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    monkeypatch.setattr(matching, "read_date", lambda text: "-".join(reversed(text.split("-"))))
    assert counts(client.get(f"/api/files/{file['id']}/quality").json()) == FOUND


def test_fix_everything_then_undo_everything(client, ledger, date_reader, tmp_path):
    before = client.get(f"{ledger}/quality").json()
    amount = cells(client, ledger, "unreadable")[0]

    steps = [
        ("missing", "correct", {"value": " West "}),
        ("unreadable", "correct", {"cells": [{"row": amount["row"], "field": "amount"}], "value": "₹51,000"}),
        ("date_formats", "convert", {}),
        ("duplicates", "leave_out", {}),
        ("unusual", "correct", {"value": "50000"}),
        ("unreadable", "correct", {"value": "2026-04-06"}),
    ]
    for problem, action, more in steps:
        response = fix(client, ledger, problem, action, **more)
        assert response.status_code == 201, response.json()
    after = response.json()
    assert counts(after) == dict.fromkeys(FOUND, 0)
    assert (after["retained"], after["completed"]) == (5, 100)

    clean = quality.clean_rows(int(ledger.split("/")[-1]))
    assert [row["values"]["amount"] for row in clean] == [50000, 52000, 51000, 50000, 49000]
    assert [row["values"]["date"] for row in clean][-2:] == ["2026-04-05", "2026-04-06"]
    assert clean[1]["values"]["region"] == "West"

    # The original file and the rows read from it are as they were.
    assert next((tmp_path / "uploads").iterdir()).read_bytes() == LEDGER.encode()
    assert client.get(f"{ledger}/rows").json()["rows"][2]["cells"][4] == "not known"

    with TestClient(app) as restarted:
        history = restarted.get(f"{ledger}/quality").json()["fixes"]
        assert history[-1]["examples"][0] == {
            "row_number": 3, "field": "region", "old_value": "", "new_value": "West",
        }
        for made in history:
            overview = restarted.put(f"{ledger}/fixes/{made['id']}/undo").json()
    assert all(made["undone_at"] for made in overview["fixes"])
    assert {**overview, "fixes": []} == before


@pytest.mark.parametrize("problem", FOUND)
def test_a_problem_can_be_kept(client, ledger, date_reader, problem):
    overview = fix(client, ledger, problem, "keep").json()
    assert counts(overview) == {**FOUND, problem: 0}
    assert overview["retained"] == 6


def test_fixes_are_checked(client, ledger, date_reader):
    def problem_with(*args, **more):
        response = fix(client, ledger, *args, **more)
        assert response.status_code == 422
        return response.json()["detail"]

    region = [{"row": c["row"], "field": c["field"]} for c in cells(client, ledger, "missing")]
    both = [{"row": c["row"], "field": c["field"]} for c in cells(client, ledger, "unreadable")]
    assert "first" in problem_with("missing", "correct", cells=region, value=" ")
    assert "one column" in problem_with("unreadable", "correct", value="5")
    assert "isn’t an amount" in problem_with("unreadable", "correct", cells=both[:1], value="lots")
    assert "isn’t a date" in problem_with("unreadable", "correct", cells=both[1:], value="2026-02-30")
    assert "Select" in problem_with("missing", "keep", cells=[])
    assert "changed" in problem_with("missing", "keep", cells=both)
    assert "can’t be done" in problem_with("duplicates", "correct", value="5")
    assert "doesn’t check" in problem_with("spelling", "keep")
    assert client.get(f"{ledger}/quality").json()["fixes"] == []


def test_dates_cannot_be_converted_before_read_date_is_written(client, no_date_reader):
    file = upload(client, "Date,Account,Amount\n2026-04-01,Rent,5\n2026-04-02,Rent,5\n03-04-2026,Rent,5\n").json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    response = fix(client, f"/api/files/{file['id']}", "date_formats", "convert")
    assert "read_date" in response.json()["detail"]


def test_other_columns_that_differ_are_named(client, ledger):
    content = LEDGER.replace("E1,01-04-2026", "E9,01-04-2026", 1)
    file = upload(client, content).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    assert cells(client, f"/api/files/{file['id']}", "duplicates")[0]["differs"] == ["Entry"]


def test_confirming_again_keeps_fixes_and_changing_a_column_removes_them(client, ledger):
    fix(client, ledger, "missing", "keep")
    same = client.get(ledger).json()["matches"]
    assert client.put(f"{ledger}/matches", json=same).json()["fixes"] == 1
    without_region = {field: i for field, i in same.items() if field != "region"}
    assert client.put(f"{ledger}/matches", json=without_region).json()["fixes"] == 0


def test_columns_must_be_confirmed_first(client):
    file = upload(client, LEDGER).json()
    response = client.get(f"/api/files/{file['id']}/quality")
    assert response.status_code == 422
    assert "Confirm the columns" in response.json()["detail"]
    assert quality.clean_rows(file["id"]) == []


def test_deleting_a_file_deletes_its_fixes(client, ledger):
    from database import connect

    fix(client, ledger, "missing", "keep")
    client.delete(ledger)
    with connect() as db:
        assert db.execute("SELECT COUNT(*) FROM fixed_cells").fetchone()[0] == 0
    assert client.put(f"{ledger}/fixes/1/undo").status_code == 404
