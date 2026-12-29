"""The student area. The figures of `filled` are worked out by hand in the comments."""

import io
from datetime import date

import openpyxl
import pytest
from fastapi.testclient import TestClient

import statements
import student
from conftest import PASSWORD, sign_up
from database import connect
from main import app
from reader import FileProblem


@pytest.fixture(autouse=True)
def tenth_of_january(monkeypatch):
    monkeypatch.setattr(student, "today", lambda: date(2027, 1, 10))


def ok(response):
    assert response.status_code in (200, 201), response.json()
    return response.json()


def refused(response, words):
    assert response.status_code == 422
    assert words in response.json()["detail"], response.json()["detail"]


def add(client, kind, **entry):
    """Returns the new entry's id."""
    before = {e["id"] for e in client.get("/api/student").json()["entries"].get(kind, [])}
    after = ok(client.post(f"/api/student/entries/{kind}", json=entry))
    return next(e["id"] for e in after["entries"][kind] if e["id"] not in before)


def settings(client, **changes):
    return ok(client.put("/api/student/settings", json=changes))


def see(client):
    return ok(client.get("/api/student"))


@pytest.fixture
def filled(client):
    settings(client, start={"amount": 1850, "date": "2027-01-01"}, emergency=500)
    add(client, "income", name="Pocket money", amount=14000, date="2027-01-01")
    add(client, "income", name="Tutoring", amount=3000, date="2027-01-05")
    add(client, "expected", name="Tutoring, second half", amount=3000, date="2027-01-25", certain=False)
    add(client, "expected", name="Pocket money", amount=14000, date="2027-02-01", every="month")
    kabir, dev = add(client, "friend", name="Kabir"), add(client, "friend", name="Dev")
    for name, day, category, amount in [
        ("Hostel rent", 1, "Hostel and rent", 5500), ("Mess fee", 2, "Food", 3200),
        ("Phone recharge", 3, "Phone and internet", 299), ("Bus pass", 4, "Travel", 450), ("Canteen", 5, "Food", 160),
        ("Printouts", 6, "Study", 85), ("Movie", 8, "Fun", 280), ("Canteen", 9, "Food", 140), ("Auto", 10, "Travel", 60),
    ]:  # fmt: skip
        add(client, "expense", name=name, amount=amount, date=f"2027-01-{day:02}", category=category)
    add(client, "expense", name="Groceries", amount=900, date="2027-01-07", category="Food", shared_with=[kabir, dev])
    add(client, "bill", name="Laundry", amount=250, date="2027-01-15")
    add(client, "bill", name="Exam form", amount=600, date="2027-01-28", category="Study")
    add(client, "subscription", name="Music app", amount=59, date="2027-01-20")
    add(client, "subscription", name="Video app", amount=90, date="2027-01-20")
    add(client, "debt", name="Ishaan", note="lunch", amount=200, date="2027-01-12")
    add(client, "debt", name="Pay-later app", amount=350, date="2027-01-18")
    add(client, "term", name="Second-hand books", amount=900, saved=400, date="2027-02-05")
    add(client, "term", name="Trip home", amount=1800, saved=600, date="2027-03-20")
    return client


def test_a_new_student_sees_no_invented_figures(client):
    found = see(client)
    assert found["living"] is found["startup"] is None
    assert found["settings"]["startup"] is None and found["settings"]["need"] is None
    assert all(entries == [] for entries in found["entries"].values())
    assert found["spent"] == {} and found["dues"] == []
    assert found["until"] == {"date": "2027-02-01", "name": None, "days": 22}  # no certain money: the month's end
    review = ok(client.get("/api/student/review"))
    assert review["living"] is review["startup"] is review["per_day"] is None and review["months"] == ["2027-01"]


def test_living_money(filled):
    # 1,850 + 17,000 - 11,074 = 7,776. Bills 250 + 600 + 59 + 90 = 999. Owed 550. Kept 1,000 + 500.
    found = see(filled)
    living = found["living"]
    assert living["left"] == 7776
    assert (living["bills"], living["debts"], living["term"], living["emergency"]) == (999, 550, 1000, 500)
    assert living["free"] == 4727 and living["per_day"] == pytest.approx(4727 / 22)
    assert found["until"] == {"date": "2027-02-01", "name": "Pocket money", "days": 22}
    assert found["spent"]["Food"] == 3200 + 160 + 140 + 300 and list(found["friends"].values()) == [300, 300]
    assert found["small"] == {"count": 4, "total": 445}
    assert [due["name"] for due in found["dues"]] == ["Ishaan", "Laundry", "Pay-later app", "Music app", "Video app", "Exam form"]


def test_paying_a_bill_and_taking_it_back(client):
    settings(client, start={"amount": 1000, "date": "2027-01-10"})
    rent = add(client, "bill", name="Rent", amount=100, date="2026-12-31", every="month", category="Hostel and rent")
    # The one from December is overdue, so it counts as due today. The next is on 31 January.
    assert [(due["date"], due["due"]) for due in see(client)["dues"]] == [("2027-01-10", "2026-12-31"), ("2027-01-31", "2027-01-31")]
    assert see(client)["living"]["free"] == 800
    paid = ok(client.post(f"/api/student/entries/bill/{rent}/done", json={}))
    assert paid["living"]["left"] == 900 and paid["living"]["free"] == 800
    assert paid["entries"]["bill"][0]["date"] == "2027-01-31"
    expense = paid["entries"]["expense"][0]
    assert (expense["name"], expense["category"], expense["date"]) == ("Rent", "Hostel and rent", "2027-01-10")
    # After a short month it goes back to the 31st.
    ok(client.post(f"/api/student/entries/bill/{rent}/done", json={"amount": 120}))
    after = ok(client.post(f"/api/student/entries/bill/{rent}/done", json={}))
    assert after["entries"]["bill"][0]["date"] == "2027-03-31"
    last = after["entries"]["expense"][-1]["id"]
    back = ok(client.delete(f"/api/student/entries/expense/{last}"))
    assert back["entries"]["bill"][0]["date"] == "2027-02-28"
    # Removing an older payment leaves the bill alone.
    back = ok(client.delete(f"/api/student/entries/expense/{expense['id']}"))
    assert back["entries"]["bill"][0]["date"] == "2027-02-28" and back["living"]["left"] == 880


def test_things_that_happen_once_leave_the_list_and_can_come_back(filled):
    debt = see(filled)["entries"]["debt"][0]["id"]
    paid = ok(filled.post(f"/api/student/entries/debt/{debt}/done", json={}))
    assert paid["living"]["left"] == 7576 and paid["living"]["free"] == 4727
    assert [d["name"] for d in paid["entries"]["debt"]] == ["Pay-later app"]
    assert filled.post(f"/api/student/entries/debt/{debt}/done", json={}).status_code == 404
    back = ok(filled.delete(f"/api/student/entries/repayment/{paid['entries']['repayment'][0]['id']}"))
    assert back["living"]["left"] == 7776 and len(back["entries"]["debt"]) == 2
    tutoring = back["entries"]["expected"][0]["id"]
    assert ok(filled.post(f"/api/student/entries/expected/{tutoring}/done", json={"amount": 2500}))["living"]["left"] == 10276


def test_the_next_certain_money(client):
    settings(client, start={"amount": 500, "date": "2027-01-01"})
    add(client, "expected", name="Maybe", amount=1, date="2027-01-12", certain=False)
    late = add(client, "expected", name="Pocket money", amount=1, date="2027-01-05", every="month")
    assert see(client)["until"] == {"date": "2027-02-05", "name": "Pocket money", "days": 26}
    assert see(client)["living"]["left"] == 500  # late money isn't counted
    ok(client.put(f"/api/student/entries/expected/{late}", json={"date": "2027-01-11"}))
    assert see(client)["until"]["days"] == 1


def test_a_later_debt_is_kept_aside_now(client):
    settings(client, start={"amount": 500, "date": "2027-01-01"})
    add(client, "debt", name="Ishaan", amount=200, date="2027-06-01")
    add(client, "bill", name="Later", amount=100, date="2027-02-01")
    assert see(client)["living"]["free"] == 300


def test_friends_settle(filled):
    kabir = see(filled)["entries"]["friend"][0]["id"]
    refused(filled.delete(f"/api/student/entries/friend/{kabir}"), "still owes you")
    payback = {"friend": kabir, "date": "2027-01-10"}
    refused(filled.post("/api/student/entries/payback", json={**payback, "amount": 301}), "more than Kabir owes")
    paid = ok(filled.post("/api/student/entries/payback", json={**payback, "amount": 300}))
    assert paid["living"]["left"] == 8076 and paid["friends"][str(kabir)] == 0
    gone = ok(filled.delete(f"/api/student/entries/friend/{kabir}"))["entries"]["friend"]
    assert [(f["name"], f.get("done", False)) for f in gone] == [("Kabir", True), ("Dev", False)]


def test_payments_before_the_start_only_show_in_the_month(client):
    settings(client, start={"amount": 500, "date": "2027-01-10"})
    add(client, "expense", name="Old", amount=70, date="2027-01-09", category="Fun")
    assert see(client)["living"]["left"] == 500 and see(client)["spent"] == {"Fun": 70}
    review = ok(client.get("/api/student/review"))
    assert review["before_start"] and review["living"]["own"] == 0 and review["spent_total"] == 70


@pytest.mark.parametrize("text, name, amount", [
    ("chai 20", "Chai", 20), ("20 chai", "Chai", 20), ("₹1,250.50 for books", "For books", 1250.5),
    ("2 samosas 30", "2 samosas", 30), ("Rs. 40 auto to block 5", "Auto to block 5", 40), ("bus 45rs", "Bus", 45),
])  # fmt: skip
def test_quick_entry_is_read(text, name, amount):
    assert student.read_quick(text) == (name, amount)


@pytest.mark.parametrize("text", ["chai", "20", "₹20"])
def test_quick_entry_needs_a_name_and_an_amount(text):
    with pytest.raises(FileProblem):
        student.read_quick(text)


def test_categories_are_suggested_and_learned(client):
    assert [student.suggest_category(n) for n in ("Masala chai", "Team lunch", "Team shirt", "Tea", "Zomato order", "Gift")] == [
        "Food", "Food", "Other", "Food", "Food", "Other"]  # fmt: skip
    said = ok(client.post("/api/student/quick", json={"text": "gift 200"}))["said"]
    assert (said["category"], said["amount"], said["date"]) == ("Other", 200, "2027-01-10")
    ok(client.put(f"/api/student/entries/expense/{said['id']}", json={"category": "Fun"}))
    assert ok(client.post("/api/student/quick", json={"text": "Gift 90"}))["said"]["category"] == "Fun"


@pytest.fixture
def shop(filled):
    settings(filled, startup=True)
    bag = add(filled, "product", name="Tote bag", price=299, material=140, delivery=40, minutes=30)
    add(filled, "contribution", name="You", mine=True, amount=2000, date="2027-01-02")
    add(filled, "contribution", name="Riya", amount=2000, date="2027-01-02")
    ok(filled.post("/api/student/move", json={"amount": 2000, "need": 0}))
    for name, amount in (("Test bags", 1200), ("Paint", 900), ("Logo", 800)):
        add(filled, "setup", name=name, amount=amount, date="2027-01-03")
    add(filled, "cost", name="Online shop", amount=199, date="2027-01-04")
    add(filled, "cost", name="Campus stall", amount=500, date="2027-01-05")
    add(filled, "batch", product=bag, quantity=25, date="2027-01-03")
    add(filled, "sale", product=bag, quantity=10, date="2027-01-06", paid="2027-01-06")
    add(filled, "sale", product=bag, quantity=2, date="2027-01-07", customer="Meera", due="2027-01-08")
    add(filled, "sale", product=bag, quantity=2, date="2027-01-07", customer="Arjun", due="2027-01-14")
    filled.bag = bag
    return filled


def test_startup_money(shop):
    # 6,000 put in + 2,990 paid - 2,900 setup - 3,500 made - 560 sent - 699 monthly = 1,331
    startup = see(shop)["startup"]
    assert startup["cash"] == 1331 and startup["mine"] == 4000
    assert startup["month"]["profit"] == 14 * 299 - 14 * 180 - 699 == 967
    assert startup["fixed"] == 699 and startup["lasts"] == pytest.approx(1331 / 699)
    assert startup["stock"] == {str(shop.bag): 11} and startup["unpaid"] == 1196 and startup["setup"] == 2900
    sales = see(shop)["entries"]["sale"]
    assert [sale.get("number") for sale in sales] == [None, 1, 2]
    paid = ok(shop.post(f"/api/student/entries/sale/{sales[1]['id']}/done", json={}))["startup"]
    assert paid["cash"] == 1929 and paid["unpaid"] == 598 and paid["month"]["profit"] == 967


def test_the_two_pockets_stay_linked(shop):
    found = see(shop)
    assert found["living"]["left"] == 5776 and found["living"]["free"] == 2727
    refused(shop.post("/api/student/move", json={"amount": 528, "need": 100}), "more than your living money can spare")
    moved = ok(shop.post("/api/student/move", json={"amount": 527, "need": 100}))
    assert moved["living"]["left"] == 5249 and moved["startup"]["cash"] == 1858
    # Money comes back while one month of costs stays.
    refused(shop.post("/api/student/move", json={"amount": -1160}), "one month of costs")
    back = ok(shop.post("/api/student/move", json={"amount": -527}))
    assert (back["living"]["left"], back["startup"]["cash"]) == (5776, 1331)
    first = back["entries"]["move"][0]["id"]
    refused(shop.delete(f"/api/student/entries/move/{first}"), "already spent")


def test_hiding_the_startup_deletes_nothing(shop):
    before = see(shop)
    hidden = settings(shop, startup=False)
    assert hidden["startup"] is None and hidden["startup_saved"] and "sale" not in hidden["entries"]
    assert hidden["living"] == before["living"]
    refused(shop.post("/api/student/move", json={"amount": 1}), "Turn on")
    assert ok(shop.get("/api/student/review"))["startup"] is None
    assert settings(shop, startup=True)["startup"] == before["startup"]


def test_stock_and_prices(shop):
    refused(shop.post("/api/student/entries/sale", json={"product": shop.bag, "quantity": 12, "date": "2027-01-10", "paid": "2027-01-10"}), "in stock")
    batch = see(shop)["entries"]["batch"][0]["id"]
    refused(shop.delete(f"/api/student/entries/batch/{batch}"), "in stock")
    assert len(see(shop)["entries"]["batch"]) == 1
    # A new price or cost doesn't rewrite what was sold before.
    changed = ok(shop.put(f"/api/student/entries/product/{shop.bag}", json={"price": 400, "material": 200}))
    assert changed["startup"]["cash"] == 1331 and changed["startup"]["month"]["profit"] == 967
    refused(shop.put(f"/api/student/entries/product/{shop.bag}", json={"stocked": False}), "Add a new product")
    refused(shop.post("/api/student/entries/sale", json={"product": shop.bag, "date": "2027-01-10"}), "who will pay")
    gone = ok(shop.delete(f"/api/student/entries/product/{shop.bag}"))
    assert gone["entries"]["product"][0]["done"] and gone["startup"]["cash"] == 1331


def test_a_service_has_no_stock(client):
    settings(client, startup=True)
    lesson = add(client, "product", name="Lesson", price=300, material=20, stocked=False)
    add(client, "sale", product=lesson, quantity=3, date="2027-01-10", paid="2027-01-10")
    startup = see(client)["startup"]
    assert startup["cash"] == 840 and startup["stock"] == {} and startup["lasts"] is None
    refused(client.post("/api/student/entries/batch", json={"product": lesson, "quantity": 1, "date": "2027-01-10"}), "made to order")


def test_monthly_costs_come_every_month(client, monkeypatch):
    settings(client, startup=True)
    cost = add(client, "cost", name="Web shop", amount=100, date="2026-11-30")
    assert see(client)["startup"]["cash"] == -200  # 30 November and 30 December
    monkeypatch.setattr(student, "today", lambda: date(2027, 2, 28))
    assert see(client)["startup"]["cash"] == -400
    stopped = ok(client.put(f"/api/student/entries/cost/{cost}", json={"stopped": "2027-02-01"}))
    assert stopped["startup"]["cash"] == -300 and stopped["startup"]["fixed"] == 0


def test_month_review(shop, monkeypatch):
    now = ok(shop.get("/api/student/review"))
    living = now["living"]
    assert (living["opening"], living["came_in"], living["own"], living["for_friends"], living["moved"], living["left"]) == (
        1850, 17000, -10474, -600, -2000, 5776)  # fmt: skip
    assert next(iter(now["spent"])) == "Hostel and rent" and now["startup"]["cash"] == 1331
    monkeypatch.setattr(student, "today", lambda: date(2027, 2, 3))
    later = ok(shop.get("/api/student/review"))
    assert later["living"]["opening"] == 5776 and later["living"]["opened"] is None and later["months"] == ["2027-02", "2027-01"]
    old = ok(shop.get("/api/student/review?month=2027-01"))
    assert old["living"] == living and not old["current"] and old["to"] == "2027-01-31"
    assert ok(shop.get("/api/student/review?month=2026-12"))["living"] is None
    assert shop.get("/api/student/review?month=2027-13").status_code == 422
    file = shop.get("/api/student/review/excel?month=2027-01")
    book = openpyxl.load_workbook(io.BytesIO(file.content))
    assert book.sheetnames == ["Month review", "Expenses", "Sales"]
    cells = {row[0]: row[1] for row in book["Month review"].iter_rows(values_only=True) if row[0]}
    assert cells["Startup cash"] == old["startup"]["cash"] and cells["Food"] == 3800


STATEMENT = b"""Some Bank,,,,
Account holder,A student,,,
Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance
05/01/2027,UPI-METRO CARD,100.00,,900.00
05/01/2027,UPI-TEA STALL,15,,885
06/01/2027,FROM HOME,,"1,500.00",2385
Total,,,,
"""


def test_statement(client):
    add(client, "expense", name="Tea", amount=15, date="2027-01-05")
    read = ok(client.post("/api/student/statement", files={"file": ("bank.csv", STATEMENT)}))
    assert [(p["name"], p["amount"], p["into"], p["already"], p["category"]) for p in read["payments"]] == [
        ("UPI-METRO CARD", 100, False, False, "Travel"), ("UPI-TEA STALL", 15, False, True, "Food"),
        ("FROM HOME", 1500, True, False, None)]  # fmt: skip
    assert read["skipped"] == 1 and not read["unsure"]
    assert len(see(client)["entries"]["expense"]) == 1  # nothing is saved until the student chooses
    chosen = [p for p in read["payments"] if not p["already"]]
    after = ok(client.post("/api/student/statement/add", json={"payments": chosen}))
    assert after["said"] == 2 and after["spent"] == {"Travel": 100, "Other": 15}
    assert after["entries"]["income"][0]["amount"] == 1500
    # One bad payment stops them all.
    bad = [{**chosen[0]}, {**chosen[0], "date": "2027-01-11"}]
    refused(client.post("/api/student/statement/add", json={"payments": bad}), "future")
    assert len(see(client)["entries"]["expense"]) == 2


@pytest.mark.parametrize("rows, into, unsure", [
    ("Date,Details,Amount,Type\n05 Jan 2027 02:32 PM,Shop,\"\xe2\x82\xb91,200\",DEBIT\n05 Jan 2027,Papa,500,CREDIT", [False, True], False),
    ("Date,Paid to,Amount\n2027-01-05,Shop,-20\n2027-01-05,Papa,+500", [False, True], False),
    ("Transaction Date,Description,Debit,Credit,Balance\n05-Jan-2027,Shop,20 Dr,0.00,1\n05-Jan-2027,Papa,0.00,500 Cr,2", [False, True], False),
    ("Date,To,Amount\n2027-01-05,Shop,20\n2027-01-05,Canteen,30", [False, False], True),
])  # fmt: skip
def test_kinds_of_statements(rows, into, unsure):
    read = statements.read("upi.csv", rows.encode("latin-1") if "\xe2" in rows else rows.encode())
    assert [payment["into"] for payment in read["payments"]] == into and read["unsure"] is unsure
    assert all(payment["date"] == "2027-01-05" for payment in read["payments"])


def test_a_file_that_is_no_statement(client):
    refused(client.post("/api/student/statement", files={"file": ("a.csv", b"Name,Class\nAsha,4\nRavi,5")}), "doesn’t look like a statement")


def test_entries_are_checked(client):
    def bad(kind, words, **entry):
        refused(client.post(f"/api/student/entries/{kind}", json=entry), words)

    bad("expense", "amount above", name="x", amount=0, date="2027-01-01")
    bad("expense", "amount above", name="x", amount=1e12, date="2027-01-01")
    bad("expense", "a name", name="  ", amount=1, date="2027-01-01")
    bad("expense", "a date", name="x", amount=1, date="yesterday")
    bad("expense", "future", name="x", amount=1, date="2027-01-11")
    bad("expense", "category", name="x", amount=1, date="2027-01-01", category="Yachts")
    bad("expense", "Choose a friend", name="x", amount=1, date="2027-01-01", shared_with=[99])
    bad("term", "more than the cost", name="x", amount=10, saved=11, date="2027-05-01")
    bad("sale", "Choose a product", product=99, date="2027-01-01", paid="2027-01-01")
    for kind in ("move", "repayment", "nothing"):
        assert client.post(f"/api/student/entries/{kind}", json={"amount": 5, "name": "x", "date": "2027-01-01"}).status_code == 404
    refused(client.put("/api/student/settings", json={"start": {"amount": 5, "date": "2027-02-01"}}), "future")
    refused(client.put("/api/student/settings", json={"limits": {"Food": -1}}), "each limit")
    # What DataLens keeps for itself can't be written from outside.
    add(client, "expense", name="x", amount=1, date="2027-01-01", source=4, done=True)
    assert "source" not in see(client)["entries"]["expense"][0]


def test_students_are_kept_apart_and_deleted_with_the_account(filled):
    entry = see(filled)["entries"]["expense"][0]["id"]
    with TestClient(app) as other:
        for method, path in (("GET", ""), ("POST", "/quick"), ("GET", "/review"), ("GET", "/review/excel"), ("POST", "/move")):
            assert other.request(method, f"/api/student{path}").status_code == 401
        sign_up(other, "Ravi")
        assert see(other)["entries"]["expense"] == [] and see(other)["living"] is None
        assert other.delete(f"/api/student/entries/expense/{entry}").status_code == 404
        assert other.put(f"/api/student/entries/expense/{entry}", json={"amount": 1}).status_code == 404
        add(other, "friend", name="Meera")
        assert filled.post("/api/account/delete", json={"password": PASSWORD}).status_code == 204
        with connect() as db:
            assert db.execute("SELECT COUNT(*) FROM student_entries").fetchone()[0] == 1
            assert db.execute("SELECT COUNT(*) FROM student_settings").fetchone()[0] == 0


def test_a_subscription_that_was_stopped_owes_nothing_for_those_months(client, monkeypatch):
    settings(client, start={"amount": 5000, "date": "2027-01-01"})
    app_ = add(client, "subscription", name="Music app", amount=100, date="2027-01-31")
    ok(client.put(f"/api/student/entries/subscription/{app_}", json={"active": False}))
    monkeypatch.setattr(student, "today", lambda: date(2027, 4, 10))
    found = ok(client.put(f"/api/student/entries/subscription/{app_}", json={"active": True}))
    assert [(due["due"], due["amount"]) for due in found["dues"]] == [("2027-04-30", 100)]


@pytest.mark.parametrize(
    "text",
    [
        "Tran Date,PARTICULARS,DR,CR,BAL\n01-01-2027,Cafe,250.00,,9750\n02-01-2027,Dad,,5000.00,14750\n",
        "Txn Date,Description,Dr Amount,Cr Amount,Balance\n01/01/2027,Cafe,250.00,,9750 Cr.\n02/01/2027,Dad,,5000.00,14750 Cr.\n",
        'Date,Transaction Details,Type,Amount\n"Jan 01, 2027",Cafe,DEBIT,₹250\n"Jan 02, 2027",Dad,CREDIT,"₹5,000"\n',
        "Date,Description,Amount\n01/01/2027,Cafe,250.00Dr\n02/01/2027,Dad,5000.00Cr\n",
        "Date,Transaction Remarks,Amount\n01/01/2027,Cafe,-250\n02/01/2027,Dad,5000\n",
        "Date,Description,Amount\n01/01/2027,Cafe,− ₹250\n02/01/2027,Dad,+ ₹5000\n",
    ],
)
def test_more_layouts_of_banks_and_apps(text):
    found = statements.read("a.csv", text.encode())["payments"]
    assert [(p["date"], p["name"], p["amount"], p["into"]) for p in found] == [
        ("2027-01-01", "Cafe", 250, False), ("2027-01-02", "Dad", 5000, True),
    ]  # fmt: skip


def test_a_summary_sheet_before_the_payments():
    book, out = openpyxl.Workbook(), io.BytesIO()
    book.active.append(["Total paid", 250])
    sheet = book.create_sheet("Payments")
    for row in (["Date", "Details", "Amount"], ["01/01/2027", "Cafe", "-250.00"], ["02/01/2027", "Dad", "+5,000.00"]):
        sheet.append(row)
    book.save(out)
    assert len(statements.read("a.xlsx", out.getvalue())["payments"]) == 2


def test_a_term_cost_due_before_the_next_money_counts_in_full(client):
    settings(client, start={"amount": 5000, "date": "2027-01-01"})
    trip = add(client, "term", name="Trip home", amount=3000, saved=500, date="2027-01-31")
    living = see(client)["living"]
    assert (living["term"], living["free"]) == (3000, 2000)
    # Due on the day the next money comes, so only the savings stay
    ok(client.put(f"/api/student/entries/term/{trip}", json={"date": "2027-02-01"}))
    living = see(client)["living"]
    assert (living["term"], living["free"]) == (500, 4500)
    ok(client.put(f"/api/student/entries/term/{trip}", json={"date": "2027-01-09"}))  # overdue
    assert see(client)["living"]["free"] == 2000
