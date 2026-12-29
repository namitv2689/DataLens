"""Every calculation: revenue, costs, profit, margins, growth, ROI, comparisons and statistics.

It starts from the corrected rows of quality.py. A figure that can't be worked out is None,
never 0, and reasons() says why.
"""

import json
import re
from collections import OrderedDict
from threading import Lock

import pandas as pd

import accounts
import quality
import words
from accounts import COSTS, RUNNING
from database import connect
from ledgers import find
from reader import FileProblem

MEASURES = ["revenue", "expenses", "grossProfit", "netProfit"]
# The lines whose entries are behind each figure.
BEHIND = {
    "revenue": ["revenue"],
    "expenses": list(COSTS),
    "operatingCosts": RUNNING,
    "grossProfit": ["revenue", "goods"],
    "operatingProfit": ["revenue", "goods", *RUNNING],
    "netProfit": ["revenue", *COSTS],
    "grossMargin": ["revenue", "goods"],
    "netMargin": ["revenue", *COSTS],
    "revenueGrowth": ["revenue"],
    "roi": ["revenue", *COSTS],
    **{cost: [cost] for cost in COSTS},
}
PAGE_SIZE = 10
UNUSUAL = 2  # a cost this many times the typical amount is flagged on Statistics
MOST_FLAGGED = 200
FEWEST_OPPOSITE = 3  # one or two entries the other way round can well be refunds
LOWERS_COSTS = re.compile(r"return|refund|rebate|discount|reversal|recover|credit note", re.IGNORECASE)


class Ledger:
    """One file, ready to calculate with."""

    def __init__(self, file, rows, chosen):
        self.id, self.name = file["id"], file["name"]
        lines = {}
        for row in rows:
            account = row["values"]["account"]
            if account not in lines:
                lines[account] = accounts.line_of(account, chosen) if account else None
        self.frame = frame = pd.DataFrame(
            [
                (
                    row["id"],
                    row["row_number"],
                    row["values"]["date"],
                    words.month_of(row["values"]["date"]) if row["values"]["date"] else -1,
                    row["values"]["account"] or "",
                    row["values"].get("segment") or "",
                    row["values"].get("region") or "",
                    row["values"]["amount"],
                    lines[row["values"]["account"]] or "",
                    row["left_out"],
                    tuple(row["fixes"]),
                )
                for row in rows
            ],
            columns=["id", "row_number", "date", "month", "account", "segment", "region", "amount", "line", "left_out", "fixes"],
        )
        frame["amount"] = frame["amount"].astype(float)

        in_use = ~frame["left_out"]
        no_line = frame["line"].eq("")
        no_date, no_amount = frame["month"].eq(-1), frame["amount"].isna()
        wanted = in_use & frame["line"].ne("none")
        self.usable = wanted & ~no_line & ~no_date & ~no_amount
        self.unused = {
            "date": int((wanted & no_date).sum()),
            "amount": int((wanted & no_amount & ~no_date).sum()),
            "account": int((wanted & no_line & ~no_date & ~no_amount).sum()),
        }
        self.unknown_accounts = sorted({a for a in frame.loc[wanted & no_line, "account"] if a})
        self.ignored_accounts = sorted(set(frame.loc[in_use & frame["line"].eq("none"), "account"]))

        # Some ledgers write costs, or sales, as negative amounts. Whichever sign most entries of
        # a kind have is that kind's normal one, and an entry the other way is a refund or reversal.
        self.negative_kinds = []
        frame["value"] = frame["amount"]
        kinds = {"revenue": ["revenue"], "returns": ["returns"], "costs": list(COSTS), "capital": ["capital"]}
        for kind, members in kinds.items():
            these = frame["line"].isin(members)
            amounts = frame.loc[these & self.usable, "amount"]
            if (amounts < 0).sum() > (amounts > 0).sum():
                frame.loc[these, "value"] *= -1
                self.negative_kinds.append(kind)
        self.negative_costs = self._turn_costs()
        returns = frame["line"].eq("returns")
        frame.loc[returns, "value"] *= -1
        frame.loc[returns, "line"] = "revenue"

        used = frame[self.usable]
        self.cube = used.groupby(["month", "line", "segment", "region"], as_index=False)["value"].sum()
        statement = self.cube[self.cube["line"].ne("capital")]
        self.lines = set(statement["line"])
        self.months = sorted(int(m) for m in set(statement["month"]))
        self.segments = sorted({s for s in statement["segment"] if s}, key=str.casefold)
        self.regions = sorted({r for r in statement["region"] if r}, key=str.casefold)

    def _turn_costs(self):
        """Finds single cost accounts written the other way round from the rest, and turns them.

        Counted as they stand, they would add to profit. An account that is meant to lower
        costs, such as Purchase returns, stays as it is.
        """
        turned = []
        costs = self.frame[self.usable & self.frame["line"].isin(COSTS)]
        for account, values in costs.groupby("account")["value"]:
            opposite = (values < 0).sum()
            if opposite >= FEWEST_OPPOSITE and opposite > (values > 0).sum() and not LOWERS_COSTS.search(account):
                self.frame.loc[self.frame["account"].eq(account), "value"] *= -1
                turned.append(account)
        return turned

    def pick(self, table, segment=None, region=None):
        keep = pd.Series(True, index=table.index)
        if segment is not None:
            keep &= table["segment"].eq(segment)
        if region is not None:
            keep &= table["region"].eq(region)
        return keep


_kept, _lock, MOST_KEPT = OrderedDict(), Lock(), 4


def load(file_id):
    """The ledger of one file. It is kept in memory until something about the file changes."""
    with connect() as db:
        file = find(db, file_id)
        if not file["matches"]:
            raise FileProblem("Confirm the columns of this file on Data import first.")
        chosen = accounts.chosen_lines(db, file_id)
        fixes = db.execute(
            "SELECT MAX(id), COUNT(undone_at), COUNT(*) FROM fixes WHERE file_id = ?", (file_id,)
        ).fetchone()
        where = db.execute("PRAGMA database_list").fetchone()["file"]
        key = (where, file_id, file["sheet"], file["matches"], tuple(fixes), tuple(sorted(chosen.items())))
        with _lock:
            if key in _kept:
                _kept.move_to_end(key)
                return _kept[key]
        ledger = Ledger(file, quality.apply_fixes(db, file), chosen)
    with _lock:
        for old in [k for k in _kept if k[:2] == key[:2]]:
            del _kept[old]
        _kept[key] = ledger
        while len(_kept) > MOST_KEPT:
            _kept.popitem(last=False)
    return ledger


def _money(value):
    return round(float(value), 2) + 0.0


def calculate(ledger, months, segment=None, region=None):
    """Every figure for some months. All of them are None when the ledger has no entries then."""
    months = [m for m in months if m in set(ledger.months)]
    nothing = dict.fromkeys([k for k in BEHIND if k != "revenueGrowth"])
    if not months:
        return nothing
    cube = ledger.cube[ledger.pick(ledger.cube, segment, region)]
    sums = cube[cube["month"].isin(months)].groupby("line")["value"].sum()

    def total(lines):
        """None when the ledger never mentions these lines, and 0 when only this scope has none."""
        known = [line for line in lines if line in ledger.lines]
        return _money(sum(sums.get(line, 0) for line in known)) if known else None

    revenue, goods, running, costs = total(["revenue"]), total(["goods"]), total(RUNNING), total(COSTS)

    def less(*amounts):
        if revenue is None or all(a is None for a in amounts):
            return None
        return _money(revenue - sum(a or 0 for a in amounts))

    def share(part, whole):
        return 100 * part / whole if part is not None and whole is not None and whole > 0 else None

    net = less(costs)
    capital = cube[cube["line"].eq("capital") & cube["month"].le(max(months))]["value"]
    return {
        **nothing,
        **{cost: total([cost]) for cost in COSTS},
        "revenue": revenue,
        "expenses": costs,
        "operatingCosts": running,
        "grossProfit": less(goods),
        "operatingProfit": less(goods, running),
        "netProfit": net,
        "grossMargin": share(less(goods), revenue),
        "netMargin": share(net, revenue),
        "capital": _money(capital.sum()) if len(capital) else None,
        "roi": share(net, _money(capital.sum()) if len(capital) else None),
    }


def growth(now, before):
    """The change in percent, or None when there is nothing sensible to compare with."""
    if now is None or not before or before < 0:
        return None
    return 100 * (now - before) / before


def year_earlier(ledger, months):
    """The same months a year before, or None unless the ledger covers every one of them."""
    earlier = [m - 12 for m in months if m in set(ledger.months)]
    return earlier if earlier and set(earlier) <= set(ledger.months) else None


def default_period(ledger):
    """The financial year of the last entry."""
    if not ledger.months:
        return None
    return {"start": words.year_of(ledger.months[-1]) * 12 + words.APRIL, "months": 12}


def basics(file_id):
    """What every screen needs to know about a ledger."""
    ledger = load(file_id)
    return {
        "id": ledger.id,
        "name": ledger.name,
        "first": ledger.months[0] if ledger.months else None,
        "last": ledger.months[-1] if ledger.months else None,
        "period": default_period(ledger),
        "segments": ledger.segments,
        "regions": ledger.regions,
        "lines": [line for line in ["revenue", *COSTS] if line in ledger.lines],
        "notes": notes(ledger),
        "unknown_accounts": ledger.unknown_accounts,
    }


def notes(ledger):
    """What a reader should know before trusting the figures."""
    found = []

    def records(count):
        return f"{words.group_digits(count)} {'record' if count == 1 else 'records'}"

    if ledger.unused["account"]:
        named = f" ({words.listed(ledger.unknown_accounts[:5])}{' and others' if len(ledger.unknown_accounts) > 5 else ''})" if ledger.unknown_accounts else ""
        found.append(f"{records(ledger.unused['account'])} left out because DataLens doesn’t know which line the account belongs to{named}.")
    if ledger.unused["date"]:
        found.append(f"{records(ledger.unused['date'])} left out because the date is missing or can’t be read.")
    if ledger.unused["amount"]:
        found.append(f"{records(ledger.unused['amount'])} left out because the amount is missing or can’t be read.")
    if ledger.ignored_accounts:
        found.append(f"Not part of profit and loss, so left out: {words.listed(ledger.ignored_accounts)}.")
    absent = [COSTS[line] for line in ("goods", "finance", "tax") if line not in ledger.lines]
    if ledger.lines and absent:
        found.append(f"The ledger has no entries for {words.listed(absent)}, so profit is shown without {'it' if len(absent) == 1 else 'them'}.")
    names = {"revenue": "Revenue is", "returns": "Sales returns are", "costs": "Costs are"}
    for kind in ledger.negative_kinds:
        if kind in names:
            found.append(f"{names[kind]} written as negative amounts in this ledger. DataLens reads the size of each amount.")
    if ledger.negative_costs:
        one = len(ledger.negative_costs) == 1
        found.append(
            f"{words.listed(ledger.negative_costs)} {'has' if one else 'have'} the opposite sign to the other costs in this ledger. "
            f"DataLens counts {'it' if one else 'them'} as {'a cost' if one else 'costs'}."
        )
    return found


def reasons(ledger, now, before):
    """Why a figure is missing, in a few words."""
    if all(value is None for value in now.values()):
        return dict.fromkeys(BEHIND, "No entries in this period")
    why = {}
    for figure, value in now.items():
        if value is None and figure in BEHIND:
            if "revenue" in BEHIND[figure] and "revenue" not in ledger.lines:
                why[figure] = "The ledger has no revenue entries"
            elif figure == "roi":
                known = ledger.cube["line"].eq("capital").any()
                none = "No invested capital is recorded for this choice" if known else "The ledger has no invested capital"
                why[figure] = none if now["capital"] is None else "Can’t be calculated from these entries"
            elif figure in ("grossProfit", "grossMargin") and "goods" not in ledger.lines:
                why[figure] = "The ledger has no cost of goods sold"
            elif figure.endswith("Margin"):
                why[figure] = "No revenue to compare with"
            else:
                why[figure] = "The ledger has no such entries"
    if before is None:
        why["revenueGrowth"] = "The ledger doesn’t cover the same months last year"
    elif growth(now["revenue"], before["revenue"]) is None:
        why["revenueGrowth"] = "No revenue in the same months last year"
    return why


class Scope:
    """The months, segment and region a person is looking at."""

    def __init__(self, ledger, start=None, months=None, segment=None, region=None):
        if start is None or months is None:
            period = default_period(ledger) or {"start": 0, "months": 1}
            start, months = period["start"], period["months"]
        if not 1 <= months <= 120:
            raise FileProblem("Choose a period of 1 to 120 months.")
        self.ledger, self.start, self.length = ledger, start, months
        self.segment, self.region = segment, region
        self.months = list(range(start, start + months))
        self.active = [m for m in self.months if m in set(ledger.months)]
        self.earlier = year_earlier(ledger, self.months)
        self.name = words.period_name(start, months)
        self.now = calculate(ledger, self.months, segment, region)
        self.before = calculate(ledger, self.earlier, segment, region) if self.earlier else None
        self.now["revenueGrowth"] = growth(self.now["revenue"], self.before["revenue"]) if self.before else None

    def month(self, month):
        return calculate(self.ledger, [month], self.segment, self.region)


def _groups(ledger, by):
    names = ledger.segments if by == "segment" else ledger.regions
    statement = ledger.cube[ledger.cube["line"].ne("capital")]
    blank = statement[by].eq("").any()
    return [*names, *([""] if blank and names else [])]


def view(scope):
    """The Overview, Profit and loss and Report screens, for one scope."""
    ledger = scope.ledger
    months = []
    for month in scope.months:
        there = month in scope.active
        earlier = month - 12 in set(ledger.months)
        months.append(
            {
                "month": month,
                "now": scope.month(month) if there else None,
                "before": scope.month(month - 12) if earlier else None,
            }
        )
    grid = []
    segments = [scope.segment] if scope.segment is not None else _groups(ledger, "segment")
    regions = [scope.region] if scope.region is not None else _groups(ledger, "region")
    if segments or regions:
        for segment in segments or [None]:
            for region in regions or [None]:
                figures = calculate(ledger, scope.months, segment, region)
                grid.append({"segment": segment, "region": region, "netProfit": figures["netProfit"], "revenue": figures["revenue"]})
    by_segment = []
    for segment in segments:
        now = calculate(ledger, scope.months, segment, scope.region)
        before = calculate(ledger, scope.earlier, segment, scope.region) if scope.earlier else None
        by_segment.append(
            {
                "name": segment,
                "revenue": now["revenue"],
                "netProfit": now["netProfit"],
                "netMargin": now["netMargin"],
                "revenueGrowth": growth(now["revenue"], before["revenue"]) if before else None,
            }
        )
    return {
        "start": scope.start,
        "length": scope.length,
        "active": scope.active,
        "now": scope.now,
        "before": scope.before,
        "why": reasons(ledger, scope.now, scope.before),
        "months": months,
        "grid": grid,
        "segments": by_segment,
        "fixes": _fixes(ledger, _behind(scope, "netProfit")),
        "notes": notes(ledger),
    }


def _behind(scope, figure):
    """Marks the rows that belong to a figure, including the ones a person left out."""
    frame, ledger = scope.ledger.frame, scope.ledger
    months = scope.active + (scope.earlier or [] if figure == "revenueGrowth" else [])
    rows = frame["month"].isin(months) & frame["line"].isin(BEHIND[figure]) & frame["amount"].notna()
    if figure == "roi" and scope.active:
        rows |= frame["line"].eq("capital") & frame["month"].between(0, max(scope.active)) & frame["amount"].notna()
    return rows & ledger.pick(frame, scope.segment, scope.region)


def _fixes(ledger, rows):
    """The decisions made on Data quality about some rows, newest first."""
    counts = {}
    for fixes in ledger.frame.loc[rows, "fixes"]:
        for fix in fixes:
            counts[fix] = counts.get(fix, 0) + 1
    if not counts:
        return []
    with connect() as db:
        made = db.execute("SELECT id, problem, action FROM fixes WHERE file_id = ? ORDER BY id DESC", (ledger.id,))
        return [{**dict(fix), "cells": counts[fix["id"]]} for fix in made if fix["id"] in counts]


def explain(scope, figure, page=1):
    """The entries and fixes behind one figure. The largest entries come first."""
    if figure not in BEHIND:
        raise FileProblem("DataLens doesn’t calculate that figure.")
    ledger = scope.ledger
    rows = _behind(scope, figure)
    entries = ledger.frame[rows & ledger.usable]
    entries = entries.iloc[entries["value"].abs().argsort(kind="stable")[::-1]]
    pages = max(1, -(-len(entries) // PAGE_SIZE))
    page = min(max(page, 1), pages)
    shown = entries.iloc[(page - 1) * PAGE_SIZE : page * PAGE_SIZE]
    return {
        "figure": figure,
        "start": scope.start,
        "length": scope.length,
        "active": scope.active,
        "now": scope.now,
        "before": scope.before,
        "why": reasons(ledger, scope.now, scope.before).get(figure),
        "fixes": _fixes(ledger, rows),
        "notes": notes(ledger),
        "total": len(entries),
        "page": page,
        "pages": pages,
        "entries": [
            {
                "id": int(row.id),
                "row_number": int(row.row_number),
                "date": row.date,
                "account": row.account,
                "segment": row.segment,
                "region": row.region,
                "amount": row.amount,
                "fixed": bool(row.fixes),
            }
            for row in shown.itertuples()
        ],
    }


def compare(file_id, by, year=None):
    """Two financial years side by side, for each segment, region or quarter."""
    ledger = load(file_id)
    if not ledger.months:
        return {"year": None, "years": [], "rows": [], "months": [], "total": None, "active": []}
    years = list(range(words.year_of(ledger.months[0]), words.year_of(ledger.months[-1]) + 1))
    year = year if year in years else years[-1]
    start = year * 12 + words.APRIL

    def row(name, first, length, **filters):
        scope = Scope(ledger, first, length, **filters)
        return {"name": name, "start": first, "length": length, "now": scope.now, "before": scope.before}

    if by == "quarter":
        rows = [row(f"Q{q + 1}", start + q * 3, 3) for q in range(4)]
    else:
        rows = [row(name, start, 12, **{by: name}) for name in _groups(ledger, by)]

    def monthly(month):
        return calculate(ledger, [month]) if month in set(ledger.months) else None

    return {
        "year": year,
        "years": years[::-1],
        "active": [m for m in range(start, start + 12) if m in set(ledger.months)],
        "rows": rows,
        "total": row("Total", start, 12),
        "months": [{"month": m, "now": monthly(m), "before": monthly(m - 12)} for m in range(start, start + 12)],
    }


CORRELATED = ["revenue", "goods", "salaries", "marketing", "logistics", "netProfit"]
FEWEST_MONTHS = 3  # a correlation between two months is always 1 or −1


def statistics(file_id, segment=None, region=None):
    """How the monthly totals spread and move together, and the costs that stand out."""
    ledger = load(file_id)
    monthly = pd.DataFrame([calculate(ledger, [m], segment, region) for m in ledger.months])
    lines = [line for line in ["revenue", *COSTS, "netProfit"] if line in monthly and monthly[line].notna().any()]

    def number(value):
        return None if pd.isna(value) else float(value)

    summary = []
    for line in lines:
        totals = monthly[line].astype(float)
        summary.append(
            {
                "line": line,
                "mean": number(totals.mean()),
                "median": number(totals.median()),
                "deviation": number(totals.std()),
                "lowest": number(totals.min()),
                "highest": number(totals.max()),
                "lowest_month": ledger.months[int(totals.argmin())],
                "highest_month": ledger.months[int(totals.argmax())],
            }
        )

    pairs = []
    measures = [line for line in CORRELATED if line in lines]
    if len(ledger.months) >= FEWEST_MONTHS:
        table = monthly[measures].astype(float)
        # A total that never changes can't move together with anything.
        table = table[[m for m in measures if table[m].nunique() > 1]]
        matrix = table.corr()
        for i, one in enumerate(measures):
            for other in measures[:i]:
                known = one in matrix and other in matrix
                pairs.append({"one": one, "other": other, "value": number(matrix.loc[one, other]) if known else None})

    flagged, count = unusual(ledger, segment, region)
    return {
        "months": ledger.months,
        "measures": measures,
        "correlations": pairs,
        "summary": summary,
        "unusual": flagged,
        "unusual_count": count,
    }


def unusual(ledger, segment=None, region=None):
    """Costs more than twice the typical amount for the same account, segment and region."""
    frame = ledger.frame
    costs = frame[ledger.usable & frame["line"].isin(COSTS) & ledger.pick(frame, segment, region)].copy()
    if costs.empty:
        return [], 0
    groups = costs.assign(size=costs["value"].abs()).groupby(["account", "segment", "region"])["size"]
    costs["typical"], costs["entries"] = groups.transform("median"), groups.transform("size")
    # With one or two entries there is no typical amount yet.
    costs = costs[(costs["entries"] >= 3) & (costs["typical"] > 0)]
    costs["times"] = costs["value"].abs() / costs["typical"]
    found = costs[costs["times"] > UNUSUAL].sort_values("times", ascending=False, kind="stable")
    keep = ["row_number", "date", "month", "account", "segment", "region", "amount", "typical", "times"]
    return json.loads(found[keep].head(MOST_FLAGGED).to_json(orient="records", double_precision=10)), len(found)
