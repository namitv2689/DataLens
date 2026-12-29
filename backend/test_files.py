import io
import zipfile

import openpyxl
import pytest
from fastapi.testclient import TestClient

import matching
from amounts import clean_amount
from main import app

LEDGER = """Entry,Posting date,Segment,Region,Account,Amount
E1,27-12-2026,Retail,North,Sales,"₹12,50,000"
E2,28-12-2026,Retail,South,Salaries,"(5,000)"
E3,29-12-2026,Online,,Rent,not known
"""


def upload(client, content, name="ledger.csv"):
    if isinstance(content, str):
        content = content.encode()
    return client.post("/api/files", files={"file": (name, content)})


def workbook(**sheets):
    book = openpyxl.Workbook()
    book.remove(book.active)
    for title, rows in sheets.items():
        sheet = book.create_sheet(title)
        for row in rows:
            sheet.append(row)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def rows_of(client, file, **params):
    return client.get(f"/api/files/{file['id']}/rows", params=params).json()


def names(file):
    return [column["name"] for column in file["columns"]]


@pytest.mark.parametrize(
    "text, number",
    [
        ("₹12,50,000", 1250000),
        ("₹ 1,234.56", 1234.56),
        ("₹ (1,234.56)", -1234.56),
        (" 4,500.50 ", 4500.5),
        ("", None),
        ("abc", None),
    ],
)
def test_clean_amount(text, number):
    assert clean_amount(text) == number


@pytest.mark.parametrize("word", ["nan", "inf", "Infinity"])
def test_words_python_takes_for_numbers_are_not_amounts(word):
    assert matching.to_amount(word) is None


def test_upload_match_preview_and_restart(client):
    file = upload(client, LEDGER).json()
    assert file["row_count"] == 3
    assert file["suggested"] == {"date": 1, "segment": 2, "region": 3, "account": 4, "amount": 5}

    file = client.put(f"/api/files/{file['id']}/matches", json=file["suggested"]).json()
    assert [c["issues"] for c in file["columns"]] == [0, 0, 0, 1, 0, 1]

    with TestClient(app, cookies=client.cookies) as restarted:
        assert restarted.get("/api/files").json()[0]["is_current"]
        rows = rows_of(restarted, file)["rows"]
    assert [r["amount"] for r in rows] == [1250000, -5000, None]
    assert rows[0]["date"] == "2026-12-27"
    assert rows[0]["cells"][5] == "₹12,50,000"
    assert rows[2]["problems"] == [3, 5]


def test_excel_dates(client):
    from datetime import datetime

    content = workbook(Data=[["Date", "Account", "Amount"], [datetime(2026, 12, 27), "Sales", 5000.5]])
    file = upload(client, content, "ledger.xlsx").json()
    file = client.put(f"/api/files/{file['id']}/matches", json=file["suggested"]).json()
    row = rows_of(client, file)["rows"][0]
    assert (row["date"], row["amount"]) == ("2026-12-27", 5000.5)


def test_kinds():
    assert matching.kind_of(["North", "South", "North", "South"]) == "category"
    assert matching.kind_of(["one", "two", "three"]) == "text"
    assert matching.kind_of(["2026-04-01", "", "02/04/2026"]) == "date"
    assert matching.kind_of(["5,05,000", "1,12,500", "(300)"]) == "amount"


@pytest.mark.parametrize(
    "text, date",
    [
        ("27-12-2026", "2026-12-27"),
        ("5/4/26", "2026-04-05"),
        ("1-Apr-2026", "2026-04-01"),
        ("2026-12-27 10:30:00", "2026-12-27"),
        ("31-02-2026", None),
        ("12/27/2026", None),
        ("5,05,000", None),
        ("", None),
    ],
)
def test_dates(text, date):
    assert matching.to_date(text) == date


def test_dates_matched_by_an_older_version_are_read_at_the_next_start(client):
    from database import connect

    file = upload(client, LEDGER).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    with connect() as db:
        db.execute("UPDATE ledger_rows SET date = NULL")
        db.execute("UPDATE files SET dates_read = 0")
    with TestClient(app, cookies=client.cookies) as restarted:
        assert rows_of(restarted, file)["rows"][0]["date"] == "2026-12-27"


def test_a_column_is_suggested_by_its_kind_when_its_name_says_nothing():
    assert matching.suggest(["When", "Account no", "Rs"], ["date", "amount", "text"]) == {
        "date": 0,
        "amount": 1,
    }


def test_title_rows_blank_rows_and_repeated_names(client):
    file = upload(client, "Ledger of A Ltd,,,\n\nDate,Amount,Amount,\n\n1-4-2026,5,6,extra\n").json()
    assert file["header_row"] == 3
    assert names(file) == ["Date", "Amount", "Amount (2)", "Column 4"]
    assert rows_of(client, file)["rows"][0]["row_number"] == 5


def test_a_file_without_a_header_keeps_its_first_row(client):
    file = upload(client, "1-4-2026,Sales,500\n2-4-2026,Rent,300\n").json()
    assert (file["header_row"], file["row_count"]) == (None, 2)
    assert names(file) == ["Column 1", "Column 2", "Column 3"]


@pytest.mark.parametrize(
    "content",
    [
        "Date;Account;Amount\n1-4-2026;Café;1,5\n".encode("cp1252"),
        "Date\tAccount\tAmount\n1-4-2026\tCafé\t1,5\n".encode("utf-16"),
        "Date|Account|Amount\r\n1-4-2026|Café|1,5\r\n".encode("utf-8-sig"),
    ],
)
def test_other_separators_and_encodings(client, content):
    file = upload(client, content).json()
    assert names(file) == ["Date", "Account", "Amount"]
    assert rows_of(client, file)["rows"][0]["cells"] == ["1-4-2026", "Café", "1,5"]


def test_choosing_a_sheet(client):
    table = [["Date", "Account", "Amount"], ["1-4-2026", "Sales", 5]]
    content = workbook(Notes=[["Hello"], ["There"]], Empty=[], Ledger=table)
    file = upload(client, content, "Book.XLSX").json()
    assert (file["sheets"], file["sheet"], file["row_count"]) == (["Notes", "Ledger"], None, 0)
    url = f"/api/files/{file['id']}/sheet"
    assert client.put(url, json={"sheet": "Empty"}).status_code == 422
    file = client.put(url, json={"sheet": "Ledger"}).json()
    assert (file["sheet"], file["row_count"]) == ("Ledger", 1)


@pytest.mark.parametrize(
    "name, content, message",
    [
        ("ledger.pdf", b"x", "can’t be used"),
        ("ledger.csv", b"", "is empty"),
        ("ledger.csv", b"\n\n , \n", "No records"),
        ("ledger.csv", b"Date,Amount\n", "No records"),
        ("ledger.csv", b"PK\x00\x01\x00", "isn’t a CSV"),
        ("ledger.csv", b"x" * (10 * 1024 * 1024 + 1), "larger than 10 MB"),
        ("ledger.csv", b"x" * (11 * 1024 * 1024), "larger than 10 MB"),
        ("ledger.xlsx", b"not excel", "can’t be opened"),
        ("ledger.xlsx", workbook(Empty=[]), "no records"),
        ("ledger.csv", ("a," * 300).encode(), "columns"),
    ],
)
def test_files_that_cannot_be_used(client, name, content, message):
    response = upload(client, content, name)
    assert response.status_code in (413, 422)
    assert message in response.json()["detail"]
    assert client.get("/api/files").json() == []


def test_matches_are_checked(client):
    file = upload(client, LEDGER).json()
    url = f"/api/files/{file['id']}/matches"
    for wrong in ({"date": 1, "account": 4}, {"date": 1, "account": 1, "amount": 5}, {"date": 1, "account": 4, "amount": 9}):
        assert client.put(url, json=wrong).status_code == 422


def test_search_sort_and_pages(client):
    lines = "".join(f"1-4-2026,Item {i},{i}\n" for i in range(1, 121))
    file = upload(client, "Date,Account,Amount\n" + lines + '2-4-2026,Big,"₹12,50,000"\n2-4-2026,None,\n').json()

    def amounts(**params):
        return [row["cells"][2] for row in rows_of(client, file, **params)["rows"]]

    assert rows_of(client, file)["pages"] == 3
    assert amounts(sort=2)[:3] == ["1", "2", "3"]
    assert amounts(sort=2, descending=True)[:2] == ["₹12,50,000", "120"]
    assert amounts(sort=2, descending=True, page=3)[-1] == ""
    assert amounts(search="1250000") == amounts(search="₹12,50,000") == ["₹12,50,000"]
    assert rows_of(client, file, search="item 12")["total"] == 2
    assert rows_of(client, file, page=99)["page"] == 3


def test_switching_and_deleting(client, tmp_path):
    first = upload(client, LEDGER, "first.csv").json()
    second = upload(client, LEDGER, "second.csv").json()
    kept = tmp_path / "uploads" / f"{first['id']}.csv"
    assert kept.read_bytes() == LEDGER.encode()

    client.put(f"/api/files/{first['id']}/current")
    assert [f["is_current"] for f in client.get("/api/files").json()] == [False, True]

    assert client.delete(f"/api/files/{first['id']}").status_code == 204
    assert not kept.exists()
    files = client.get("/api/files").json()
    assert [(f["id"], f["is_current"]) for f in files] == [(second["id"], True)]
    assert client.get(f"/api/files/{first['id']}").status_code == 404


@pytest.mark.parametrize("text", ["27-12-2026 14:32", "2026-12-27 14:32", "2026-12-27T14:32:00", "27 Dec 2026, 2:32 PM", "Dec 27, 2026"])
def test_dates_with_a_time_or_the_month_first(client, text):
    content = f'Date,Account,Amount\n"{text}",Sales,500\n"{text}",Rent,−200\n'.encode()
    file = client.post("/api/files", files={"file": ("a.csv", content)}).json()
    assert file["columns"][0]["kind"] == "date"
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    rows = client.get(f"/api/files/{file['id']}/rows").json()["rows"]
    assert [(row["date"], row["amount"]) for row in rows] == [("2026-12-27", 500), ("2026-12-27", -200)]


def test_a_damaged_excel_file_is_explained(client):
    book, whole, damaged = openpyxl.Workbook(), io.BytesIO(), io.BytesIO()
    for i in range(50):
        book.active.append(["27-12-2026", "Sales", i])
    book.save(whole)
    with zipfile.ZipFile(whole) as old, zipfile.ZipFile(damaged, "w") as new:
        for name in old.namelist():
            new.writestr(name, old.read(name)[:300] if "sheet1" in name else old.read(name))
    for address in ("/api/files", "/api/student/statement"):
        response = client.post(address, files={"file": ("a.xlsx", damaged.getvalue())})
        assert response.status_code == 422 and "can’t be opened" in response.json()["detail"]
