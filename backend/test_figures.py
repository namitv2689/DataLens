"""The figures, checked against sums worked out by hand.

LEDGER, April 2026 to March 2027:
  revenue           1,50,000 + 50,000 + 80,000 − 5,000 returned = 2,75,000
  cost of goods     60,000 + 20,000 + 40,000                    = 1,20,000
  gross profit      2,75,000 − 1,20,000                         = 1,55,000
  operating costs   salaries 25,000 + 30,000, rent 10,000       =   65,000
  operating profit  1,55,000 − 65,000                           =   90,000
  net profit        90,000 − finance 5,000 − tax 8,000          =   77,000
  net margin        77,000 ÷ 2,75,000                           = 28%
  ROI               77,000 ÷ 5,00,000                           = 15.4%
"""

import csv
import io
from collections import defaultdict
from pathlib import Path

import openpyxl
import pytest

import accounts
import ai
import observations
import words
from test_files import upload

LEDGER = """Date,Segment,Region,Account,Amount
01-04-2025,,,Invested capital,"₹5,00,000"
10-04-2025,Retail,North,Sales,"₹1,00,000"
11-04-2025,Retail,North,Cost of goods sold,"₹40,000"
12-04-2025,Retail,North,Salaries,"₹20,000"
10-04-2026,Retail,North,Sales,"₹1,50,000"
11-04-2026,Online,South,Sales,"₹50,000"
12-04-2026,Retail,North,Cost of goods sold,"₹60,000"
13-04-2026,Online,South,Cost of goods sold,"₹20,000"
14-04-2026,Retail,North,Salaries,"₹25,000"
15-04-2026,Retail,North,Rent,"₹10,000"
16-04-2026,Retail,North,Bank charges,"₹5,000"
17-04-2026,Retail,North,Income tax,"₹8,000"
10-05-2026,Retail,North,Sales,"₹80,000"
11-05-2026,Retail,North,Sales returns,"₹5,000"
12-05-2026,Retail,North,Purchases,"₹40,000"
13-05-2026,Retail,North,Salaries,"₹30,000"
"""
APRIL = 2026 * 12 + 3
YEAR = {"start": APRIL, "months": 12}
SAMPLES = Path(__file__).parent.parent / "samples"


def open_ledger(client, content=LEDGER, name="ledger.csv"):
    file = upload(client, content, name).json()
    url = f"/api/files/{file['id']}"
    assert client.put(f"{url}/matches", json=file["suggested"]).status_code == 200
    return url


@pytest.fixture
def ledger(client):
    return open_ledger(client)


def view(client, ledger, **scope):
    response = client.get(f"{ledger}/figures", params=scope or YEAR)
    assert response.status_code == 200, response.json()
    return response.json()


def test_every_figure_matches_the_sums_done_by_hand(client, ledger):
    found = view(client, ledger)
    expected = {
        "revenue": 275000, "goods": 120000, "grossProfit": 155000, "salaries": 55000, "rent": 10000,
        "operatingCosts": 65000, "operatingProfit": 90000, "finance": 5000, "tax": 8000,
        "expenses": 198000, "netProfit": 77000, "capital": 500000,
        "marketing": None, "logistics": None, "technology": None, "other": None, "revenueGrowth": None,
    }
    assert {k: found["now"][k] for k in expected} == expected
    assert found["now"]["netMargin"] == pytest.approx(28)
    assert found["now"]["roi"] == pytest.approx(15.4)
    assert found["now"]["grossMargin"] == pytest.approx(100 * 155 / 275)
    assert found["active"] == [APRIL, APRIL + 1]


def test_growth_needs_every_month_of_the_year_before(client, ledger):
    year = view(client, ledger)
    assert year["before"] is None  # May 2025 isn't in the ledger
    assert "same months" in year["why"]["revenueGrowth"]
    april = view(client, ledger, start=APRIL, months=1)
    assert (april["now"]["revenue"], april["before"]["revenue"]) == (200000, 100000)
    assert april["now"]["revenueGrowth"] == pytest.approx(100)
    assert (april["now"]["netProfit"], april["before"]["netProfit"]) == (72000, 40000)


def test_filters(client, ledger):
    online = view(client, ledger, **YEAR, segment="Online")
    assert (online["now"]["revenue"], online["now"]["netProfit"], online["now"]["salaries"]) == (50000, 30000, 0)
    assert online["now"]["roi"] is None  # the capital isn't divided between segments
    nothing = view(client, ledger, **YEAR, segment="Online", region="North")
    assert nothing["now"]["revenue"] == 0
    assert nothing["now"]["netMargin"] is None
    whole = view(client, ledger)
    assert sum(square["netProfit"] for square in whole["grid"]) == whole["now"]["netProfit"]
    assert sum(month["now"]["netProfit"] for month in whole["months"] if month["now"]) == 77000


def test_a_period_without_entries_shows_nothing_rather_than_zero(client, ledger):
    empty = view(client, ledger, start=APRIL + 6, months=3)
    assert set(empty["now"].values()) == {None}
    assert empty["why"]["revenue"] == "No entries in this period"
    assert empty["observations"] == []


def test_the_default_period_is_the_year_of_the_last_entry(client, ledger):
    assert client.get(f"{ledger}/ledger").json()["period"] == {"start": APRIL, "months": 12}


def test_a_ledger_that_writes_costs_as_negative_amounts(client):
    content = "Date,Account,Amount\n1-4-2026,Sales,1000\n2-4-2026,Rent,(300)\n3-4-2026,Salaries,-200\n4-4-2026,Rent,50\n"
    found = view(client, open_ledger(client, content))
    # The rent of 50 the other way is a refund.
    assert (found["now"]["rent"], found["now"]["salaries"], found["now"]["netProfit"]) == (250, 200, 550)
    assert any("negative" in note for note in found["notes"])


def test_one_cost_written_the_other_way_round_still_lowers_profit(client):
    content = "Date,Account,Amount\n1-4-2026,Sales,1000\n" + "".join(
        f"{day}-4-2026,Salaries,100\n{day}-4-2026,Rent,20\n{day}-4-2026,Logistics,-10\n{day}-4-2026,Purchase returns,-5\n" for day in range(2, 5)
    )
    address = open_ledger(client, content)
    client.put(f"{address}/accounts", json={"Purchase returns": "goods"})
    found = view(client, address)
    assert (found["now"]["logistics"], found["now"]["goods"]) == (30, -15)
    assert found["now"]["netProfit"] == 1000 - 300 - 60 - 30 + 15
    assert [note for note in found["notes"] if "opposite sign" in note] == [
        "Logistics has the opposite sign to the other costs in this ledger. DataLens counts it as a cost."
    ]


def test_missing_lines_are_unavailable_and_said_so(client):
    only_costs = view(client, open_ledger(client, "Date,Account,Amount\n1-4-2026,Rent,300\n"))
    assert (only_costs["now"]["expenses"], only_costs["now"]["netProfit"]) == (300, None)
    assert "no revenue" in only_costs["why"]["netProfit"]
    no_goods = view(client, open_ledger(client, "Date,Account,Amount\n1-4-2026,Sales,900\n1-4-2026,Rent,300\n"))
    assert (no_goods["now"]["grossProfit"], no_goods["now"]["netProfit"]) == (None, 600)
    assert any("Cost of goods sold, Finance cost and Income tax" in note for note in no_goods["notes"])


def test_unknown_accounts_wait_for_a_decision(client):
    url = open_ledger(client, "Date,Account,Amount\n1-4-2026,Sales,900\n2-4-2026,Tea and snacks,300\n3-4-2026,TEA  and snacks,50\n")
    before = view(client, url)
    assert before["now"]["revenue"] == 900
    assert "Tea and snacks" in before["notes"][0] and before["notes"][0].startswith("2 records")
    listed = client.get(f"{url}/accounts").json()["accounts"]
    assert listed[0] == {"account": "Tea and snacks", "records": 2, "line": None} or listed[0]["records"] == 2
    assert client.put(f"{url}/accounts", json={"Tea and snacks": "lunch"}).status_code == 422
    client.put(f"{url}/accounts", json={"Tea and snacks": "other"})
    after = view(client, url)
    assert (after["now"]["other"], after["now"]["netProfit"]) == (350, 550)


@pytest.mark.parametrize(
    "account, line",
    [
        ("Sales", "revenue"), ("Cost of Sales", "goods"), ("Sales Return", "returns"), ("Wages & Salaries", "salaries"),
        ("Interest on loan", "finance"), ("Interest received", None), ("Income Tax", "tax"), ("GST payable", None),
        ("Input GST", "none"), ("Sales commission", None), ("Sales promotion", "marketing"), ("Office Rent", "rent"),
        ("Cash sales", "revenue"), ("Purchase returns", None), ("Current account", None), ("Freight outward", "logistics"),
    ],
)
def test_suggested_lines(account, line):
    assert accounts.suggest_line(account) == line


def test_fixes_change_the_figures_and_are_listed(client):
    content = LEDGER + '14-04-2026,Retail,North,Salaries,"₹25,000"\n'
    url = open_ledger(client, content)
    assert view(client, url)["now"]["salaries"] == 80000
    client.post(f"{url}/fixes", json={"problem": "duplicates", "action": "leave_out"})
    found = view(client, url)
    assert found["now"]["salaries"] == 55000
    assert [(f["problem"], f["action"], f["cells"]) for f in found["fixes"]] == [("duplicates", "leave_out", 1)]
    explained = client.get(f"{url}/explain/salaries", params=YEAR).json()
    assert (explained["total"], len(explained["fixes"])) == (2, 1)
    assert client.get(f"{url}/explain/rent", params=YEAR).json()["fixes"] == []
    client.put(f"{url}/fixes/{found['fixes'][0]['id']}/undo")
    assert view(client, url)["now"]["salaries"] == 80000


def test_the_entries_behind_a_figure_add_up_to_it(client, ledger):
    explained = client.get(f"{ledger}/explain/goods", params=YEAR).json()
    assert explained["now"]["goods"] == sum(e["amount"] for e in explained["entries"]) == 120000
    assert [e["amount"] for e in explained["entries"]] == [60000, 40000, 20000]
    assert client.get(f"{ledger}/explain/netProfit", params=YEAR).json()["total"] == 12
    assert client.get(f"{ledger}/explain/roi", params=YEAR).json()["total"] == 13
    assert client.get(f"{ledger}/explain/luck", params=YEAR).status_code == 422


def test_comparisons(client, ledger):
    found = client.get(f"{ledger}/compare", params={"by": "region"}).json()
    assert [(r["name"], r["now"]["revenue"]) for r in found["rows"]] == [("North", 225000), ("South", 50000)]
    assert found["total"]["now"]["revenue"] == 275000
    assert found["years"] == [2026, 2025]
    quarters = client.get(f"{ledger}/compare", params={"by": "quarter", "year": 2026}).json()["rows"]
    assert [r["now"]["netProfit"] for r in quarters] == [77000, None, None, None]


def test_statistics_match_the_sums_done_by_hand(client):
    # Rent: 10, 20, 60. Mean 30, median 20. Squares of the gaps: 400 + 100 + 900 = 1400, ÷ 2 = 700.
    # Sales: 100, 200, 600 move exactly with rent, so the correlation is 1. Salaries never change.
    lines = "".join(
        f"1-{m}-2026,Sales,{s}\n1-{m}-2026,Purchases,{r}\n1-{m}-2026,Salaries,5\n"
        for m, s, r in ((4, 100, 10), (5, 200, 20), (6, 600, 60))
    )
    found = client.get(f"{open_ledger(client, 'Date,Account,Amount' + chr(10) + lines)}/statistics").json()
    goods = next(row for row in found["summary"] if row["line"] == "goods")
    assert (goods["mean"], goods["median"], goods["lowest"], goods["highest"]) == (30, 20, 10, 60)
    assert goods["deviation"] == pytest.approx(700**0.5)
    pairs = {(p["other"], p["one"]): p["value"] for p in found["correlations"]}
    assert pairs["revenue", "goods"] == pytest.approx(1)
    assert pairs["revenue", "salaries"] is None
    assert [u["times"] for u in found["unusual"]] == [3]


def test_correlation_needs_three_months(client, ledger):
    two = open_ledger(client, "Date,Account,Amount\n1-4-2026,Sales,5\n1-5-2026,Sales,9\n1-4-2026,Rent,5\n1-5-2026,Rent,1\n")
    found = client.get(f"{two}/statistics").json()
    assert found["correlations"] == []
    assert "at least 3 months" in found["interpretation"][0]


def test_the_two_year_sample_matches_a_separate_count(client):
    """Adds the file up again with nothing but a loop, for every segment and region."""
    raw = (SAMPLES / "two-year-ledger.csv").read_bytes()
    url = open_ledger(client, raw)
    names = {"Sales": "revenue", "Cost of goods sold": "goods", "Rent and utilities": "rent", "Finance cost": "finance",
             "Income tax": "tax", "Invested capital": "capital"}
    sums = defaultdict(int)
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        _, month, year = map(int, row["Posting date"].split("-"))
        line = names.get(row["Account"], row["Account"].lower())
        amount = int(row["Amount (₹)"].replace("₹", "").replace(",", ""))
        for segment in {row["Segment"], None}:
            for region in {row["Region"], None}:
                sums[year if month > 3 else year - 1, segment, region, line] += amount
    costs = ["goods", "salaries", "marketing", "rent", "logistics", "technology", "finance", "tax"]
    for segment in (None, "Retail", "Online", "Wholesale"):
        for region in (None, "North", "South", "West"):
            scope = {"start": 2025 * 12 + 3, "months": 12}
            scope |= {"segment": segment} if segment else {}
            scope |= {"region": region} if region else {}
            found = view(client, url, **scope)
            for year, figures in ((2025, found["now"]), (2024, found["before"])):
                spent = [sums[year, segment, region, cost] for cost in costs]
                revenue = sums[year, segment, region, "revenue"]
                assert [figures[cost] for cost in costs] == spent
                assert (figures["revenue"], figures["expenses"], figures["netProfit"]) == (revenue, sum(spent), revenue - sum(spent))
                assert figures["netMargin"] == pytest.approx(100 * (revenue - sum(spent)) / revenue)
            last = sums[2024, segment, region, "revenue"]
            assert found["now"]["revenueGrowth"] == pytest.approx(100 * (revenue_now(sums, segment, region) - last) / last)


def revenue_now(sums, segment, region):
    return sums[2025, segment, region, "revenue"]


@pytest.mark.parametrize(
    "question, expected",
    [
        ("What was revenue in April?", "Revenue for Apr 2026 was ₹2,00,000. It rose by ₹1,00,000 (100.0%) compared with Apr 2025."),
        ("Which month sold the most?", "Apr 2026 had the highest revenue, at ₹2,00,000"),
        ("Which region has the lowest profit?", "South had the lowest net profit, at ₹30,000"),
        ("What is my biggest cost?", "largest cost was cost of goods sold, at ₹1,20,000"),
        ("What if salaries fall 10%?", "net profit would be ₹82,500 instead of ₹77,000"),
        ("what if sales rise by 20 percent", "net profit would be ₹1,32,000 instead of ₹77,000"),
        ("What if salaries change 10%?", "Say whether it rises or falls"),
        ("Why did profit change in April?", "Net profit for Apr 2026 rose by ₹32,000 (80.0%) compared with Apr 2025. The largest movements: revenue rose by ₹1,00,000"),
        ("Why did profit fall in May?", "compared with Apr 2026"),
        ("Why did profit change this year?", "doesn’t cover the same months a year earlier"),
        ("Online sales?", "Revenue for FY 2026-27, Online was ₹50,000"),
        ("How much did we spend on marketing?", "Marketing isn’t available"),
        ("profit in January 2030", "no entries for Jan 2030"),
        ("What's the weather?", "I can answer questions such as"),
        ("Which region has the highest costs?", "North had the highest total expenses, at ₹1,78,000"),
        ("Which region has the lowest cost of goods?", "South had the lowest cost of goods sold, at ₹20,000"),
        ("Compare North and South sales", "Revenue: North ₹2,25,000 and South ₹50,000. North is higher than South by ₹1,75,000 (350.0%)."),
        ("April vs May profit", "Net profit: Apr 2026 ₹72,000 and May 2026 ₹5,000. Apr 2026 is higher than May 2026 by ₹67,000"),
        ("Sales by segment", "Retail: ₹2,25,000 Online: ₹50,000"),
        ("Did salaries grow in April?", "Salaries for Apr 2026 were ₹25,000. They rose by ₹5,000 (25.0%)"),
        ("What was the gross margin?", "Gross profit margin for FY 2026-27 was 56.4%"),
        ("What if rent rises by ₹7,000?", "net profit would be ₹70,000 instead of ₹77,000"),
        ("What if I halve salaries?", "net profit would be ₹1,04,500 instead of ₹77,000"),
        ("What if salaries fall 10% and rent rises 5%?", "one change at a time"),
        ("What if salaries fall 200%?", "can’t fall by that much"),
        ("How can I increase profit?", "The largest costs were cost of goods sold (₹1,20,000, 60.6% of costs)"),
        ("Should I hire more staff?", "That is 20.0% of revenue"),
        ("Will revenue grow next year?", "There isn’t enough data for a projection"),
        ("What will sales be in 2040?", "Anything further would be a guess"),
        ("How is my business doing?", "can’t judge the business as a whole"),
    ],
)
def test_questions(client, ledger, question, expected):
    assert expected in said(ask(client, ledger, question))


def ask(client, ledger, question, **scope):
    answer = client.post(f"{ledger}/questions", params={**YEAR, **scope}, json={"question": question})
    assert answer.status_code == 200, answer.json()
    return answer.json()


def said(answer):
    return " ".join([answer["text"], *answer["points"]])


def test_answers_say_what_they_rest_on(client, ledger):
    notes = " ".join(ask(client, ledger, "What was revenue?", region="North")["notes"])
    assert "Covers FY 2026-27, all segments, region North (a filter is on)." in notes
    assert "Counts Sales and Sales returns as revenue." in notes
    assert "a filter is on" not in " ".join(ask(client, ledger, "North sales?")["notes"])
    assert "don’t prove" in " ".join(ask(client, ledger, "Why did profit change in April?")["notes"])
    winner = ask(client, ledger, "Which region has the highest costs?", region="South")
    assert winner["scope"]["region"] == "North"  # "Explain this figure" opens the figure in the answer


def test_only_answers_about_the_future_are_marked(client, ledger):
    assert ask(client, ledger, "What if salaries fall 10%?")["future"] is True
    for question in ("What was revenue in April?", "Why did profit change?", "How can I increase profit?"):
        assert ask(client, ledger, question)["future"] is False


def test_projections_repeat_last_years_change(client):
    # Sales go from 1,000 to 1,100 a month and rent from 500 to 600, so +10% and +20%.
    rows = ["Date,Segment,Region,Account,Amount"]
    for year, sales, rent in ((2024, 1000, 500), (2025, 1100, 600)):
        for m in range(12):
            date = f"05-{(m + 3) % 12 + 1:02d}-{year + (m > 8)}"
            rows += [f"{date},Retail,North,Sales,{sales}", f"{date},Retail,North,Rent,{rent}"]
    url = open_ledger(client, "\n".join(rows))
    scope = {"start": APRIL - 12, "months": 12}
    year = ask(client, url, "Will revenue grow next year?", **scope)
    assert year["future"] is True
    assert "revenue for FY 2026-27 would be about ₹14,520" in year["text"]  # 13,200 × 1.1
    assert "₹1,210" in ask(client, url, "What will sales be in June 2026?", **scope)["text"]
    assert "Apr 2026 would be about ₹490" in ask(client, url, "Forecast profit for next month", **scope)["text"]  # 1,210 − 720


def test_observations_use_the_calculated_figures(client, ledger):
    said = " ".join(view(client, ledger)["observations"])
    assert "Revenue was ₹2,75,000." in said
    assert "net profit of ₹77,000, so 28.0% of revenue remained" in said
    assert "The largest cost was cost of goods sold, at ₹1,20,000 or 60.6%" in said


def test_csv_export(client, ledger):
    answer = client.get(f"{ledger}/export/csv", params=YEAR)
    assert answer.headers["content-disposition"] == 'attachment; filename="DataLens-FY-2026-27.csv"'
    rows = list(csv.reader(io.StringIO(answer.content.decode("utf-8-sig"))))
    assert len(rows) == 13
    assert rows[1][:7] == ["6", "10-04-2026", "Sales", "Revenue", "Retail", "North", "150000.0"]


def test_excel_export(client, ledger):
    book = openpyxl.load_workbook(io.BytesIO(client.get(f"{ledger}/export/excel", params=YEAR).content))
    assert book.sheetnames == ["Summary", "Profit and loss", "By month", "By segment", "By region", "Ledger", "Basis"]
    statement = {row[0].value: row[1] for row in book["Profit and loss"].iter_rows()}
    assert statement["Net profit"].value == 77000
    assert statement["Revenue"].number_format == "₹##\\,##\\,##0"
    assert statement["Marketing"].value == "Not available"
    assert book["Ledger"].max_row == 13


def test_exports_never_hold_formulas_from_a_file(client):
    url = open_ledger(client, 'Date,Segment,Account,Amount\n1-4-2026,=1+1,Sales,5\n1-4-2026,@x,Rent,2\n')
    assert "'=1+1" in client.get(f"{url}/export/csv").content.decode("utf-8-sig")
    book = openpyxl.load_workbook(io.BytesIO(client.get(f"{url}/export/excel").content))
    cells = [cell for sheet in book for row in sheet.iter_rows() for cell in row]
    assert any(cell.value == "=1+1" for cell in cells)
    assert all(cell.data_type != "f" for cell in cells)


class FakeClaude:
    """Stands in for the AI service, which the tests never call."""

    text, stop_reason, asked = "Revenue was ₹2,75,000.", "end_turn", None

    def __init__(self, **options):
        self.beta = self.messages = self

    def create(self, **request):
        FakeClaude.asked = request
        block = type("Block", (), {"type": "text", "text": self.text})
        return type("Answer", (), {"content": [block], "stop_reason": self.stop_reason})


def test_ai_summaries(client, ledger, monkeypatch):
    import anthropic

    def write():
        return client.post(f"{ledger}/ai-summary", params=YEAR)

    assert "switched off" in write().json()["detail"]
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    monkeypatch.setattr(anthropic, "Anthropic", FakeClaude)
    assert client.get("/api/session").json()["ai"] is True
    assert write().json() == {"text": "Revenue was ₹2,75,000."}
    assert FakeClaude.asked["model"] == ai.MODEL
    assert "10-04-2026" not in FakeClaude.asked["messages"][0]["content"]  # no records are sent
    monkeypatch.setattr(FakeClaude, "text", "Revenue was ₹9,99,999.")
    assert "isn’t in your ledger" in write().json()["detail"]
    monkeypatch.setattr(FakeClaude, "stop_reason", "refusal")
    assert write().status_code == 422


@pytest.mark.parametrize(
    "value, text", [(1250000, "₹12,50,000"), (-1250000, "−₹12,50,000"), (999.5, "₹1,000"), (-0.2, "₹0"), (123456789, "₹12,34,56,789")]
)
def test_rupees(value, text):
    assert words.rupees(value) == text


def test_period_names():
    names = {(APRIL, 12): "FY 2026-27", (APRIL + 6, 6): "H2 FY 2026-27", (APRIL + 3, 3): "Q2 FY 2026-27",
             (APRIL + 9, 1): "Jan 2027", (APRIL + 1, 3): "May 2026 to Jul 2026", (APRIL, 24): "Apr 2026 to Mar 2028"}
    assert {period: words.period_name(*period) for period in names} == names
    assert observations._two(-0.001) == "0.00"


@pytest.mark.parametrize(
    "question, expected",
    [
        ("Which month had the biggest loss?", "Jun 2025 had the lowest net profit, at ₹4,81,500."),
        ("In which months did we make a loss?", "No month made a loss in FY 2025-26."),
        ("What was the average monthly revenue?", "₹40,59,992 a month"),
        ("What was revenue last quarter?", "Revenue for Q4 FY 2025-26 was ₹1,20,34,900."),
        ("What was revenue this month?", "Revenue for Mar 2026 was ₹43,21,600."),
        ("What was profit in the last 3 months?", "Net profit for Q4 FY 2025-26 was ₹20,85,150."),
        ("What was revenue in the first half?", "Revenue for H1 FY 2025-26 was ₹2,21,14,550."),
        ("Revenue since June", "Revenue for Jun 2025 to Mar 2026 was ₹4,16,06,050."),
        ("What if rent rises to ₹50,000?", "were ₹50,000 for the whole of FY 2025-26 instead of ₹17,88,650, net profit would be ₹1,01,75,400"),
        ("What if rent rises by ₹50,000?", "net profit would be ₹83,86,750 instead of ₹84,36,750."),
        ("What was revenue excluding North?", "can’t leave something out"),
        ("What was profit before tax?", "only shows profit after tax"),
        ("What percentage of revenue is salaries?", "Salaries were 9.5% of revenue"),
        ("How much money is going to salaries?", "Salaries for FY 2025-26 were ₹46,09,800."),
        ("Which region had the highest revenue this year?", "North had the highest revenue"),
        ("Will sales grow in the next 3 months?", "revenue for Q1 FY 2026-27"),
    ],
)
def test_questions_that_were_answered_wrongly(client, question, expected):
    """The sums were checked against a separate count of the two-year sample."""
    sample = Path(__file__).parent.parent / "samples" / "two-year-ledger.csv"
    file = client.post("/api/files", files={"file": (sample.name, sample.read_bytes())}).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    said = client.post(f"/api/files/{file['id']}/questions", json={"question": question}).json()
    assert expected in said["text"]


def test_an_amount_before_a_comma_is_the_same_number():
    assert ai._numbers("Revenue was ₹12,50,000, up 5.5%.") == {"12,50,000", "5.5"}


def test_excel_export_survives_control_characters(client):
    file = client.post("/api/files", files={"file": ("a.csv", b"Date,Account,Amount\n27-12-2026,Sa\x0bles,500\n")}).json()
    client.put(f"/api/files/{file['id']}/matches", json=file["suggested"])
    assert client.get(f"/api/files/{file['id']}/export/excel").status_code == 200
