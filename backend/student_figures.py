"""The figures of the student area. Everything is worked out from the entries, each time it is asked for.

Living money and startup money are two pockets. Money that a student moves from one to the other
leaves the first and arrives in the second, so both always agree with the entries.
"""

from calendar import monthrange
from datetime import date, timedelta

SMALL = 200  # payments below this are "small payments"
STARTUP_KINDS = ("product", "batch", "sale", "setup", "cost", "contribution")


class Book:
    """Everything one student has entered."""

    def __init__(self, settings, entries, today):
        self.settings, self.entries, self.today = settings, entries, today

    def open(self, kind):
        """The entries that aren't finished."""
        return [entry for entry in self.entries[kind] if not entry.get("done")]


def _total(entries, amount=lambda entry: entry["amount"]):
    return round(sum(map(amount, entries)), 2)


def _month_after(day, steps=1):
    """The first day of the month that comes `steps` after the month of `day`."""
    months = day.year * 12 + day.month - 1 + steps
    return date(months // 12, months % 12 + 1, 1)


def following(plan, day):
    """The next date of something that comes back every month or year. None when it doesn't."""
    if plan.get("every", "once") == "once":
        return None
    year, month = int(day[:4]), int(day[5:7]) + (1 if plan["every"] == "month" else 12)
    year, month = year + (month - 1) // 12, (month - 1) % 12 + 1
    return date(year, month, min(plan["day"], monthrange(year, month)[1])).isoformat()


def _dates(plan, before):
    """Every date of a planned entry before a day, the overdue ones too."""
    day, found = plan["date"], []
    while day and day < before and len(found) < 500:
        found.append(day)
        day = following(plan, day)
    return found


# ---- Living money ----


def share(expense):
    """The student's own part of an expense. The rest is what friends owe."""
    return expense["amount"] / (1 + len(expense["shared_with"]))


def owed_by_friends(book):
    owed = {friend["id"]: 0.0 for friend in book.entries["friend"]}
    for expense in book.entries["expense"]:
        for friend in expense["shared_with"]:
            owed[friend] += share(expense)
    for payback in book.entries["payback"]:
        owed[payback["friend"]] -= payback["amount"]
    return {friend: round(amount, 2) for friend, amount in owed.items()}


def _movements(book, start, end):
    """What changed the living money from one day up to, but not including, another."""

    def within(kind):
        return [entry for entry in book.entries[kind] if start <= entry["date"] < end]

    expenses = within("expense")
    own = _total(expenses, share)
    return {
        "came_in": _total(within("income")),
        "own": -own,
        "for_friends": -round(_total(expenses) - own, 2),
        "paid_back": _total(within("payback")),
        "repaid": -_total(within("repayment")),
        "moved": -_total(within("move")),
    }


def _living_table(book, first, end):
    """How the living money got from the start of a month to its end. None before the student started."""
    start = book.settings["start"]
    if start is None or start["date"] >= end:
        return None
    if start["date"] >= first:
        opening, since = start["amount"], start["date"]
    else:
        opening, since = round(start["amount"] + sum(_movements(book, start["date"], first).values()), 2), first
    changes = _movements(book, since, end)
    return {
        "opening": opening,
        "opened": start["date"] if start["date"] >= first else None,  # None: carried over from the month before
        **changes,
        "left": round(opening + sum(changes.values()), 2),
    }


def _until(book):
    """The day before which the money has to last: the next money that is certain, or else the end of the month."""
    tomorrow = (book.today + timedelta(days=1)).isoformat()
    coming = []
    for plan in book.open("expected"):
        if plan["certain"]:
            # Money that is late doesn't shorten the wait. Its next date does.
            later = [day for day in _dates(plan, "2101-01-01") if day >= tomorrow][:1] if plan["every"] != "once" else (
                [plan["date"]] if plan["date"] >= tomorrow else []
            )
            coming += [(day, plan["name"]) for day in later]
    day, name = min(coming, default=(_month_after(book.today).isoformat(), None))
    return {"date": day, "name": name, "days": (date.fromisoformat(day) - book.today).days}


def _dues(book, until):
    """What has to be paid before the next money, in the order it comes. Overdue ones count as today."""
    now = book.today.isoformat()
    found = []
    for kind in ("bill", "subscription"):
        for plan in book.open(kind):
            if plan.get("active", True):
                found += [
                    {"kind": kind, "name": plan["name"], "amount": plan["amount"], "date": max(day, now), "due": day}
                    for day in _dates(plan, until)
                ]
    for debt in book.open("debt"):
        # A debt that comes later is kept aside from now on.
        found.append(
            {"kind": "debt", "name": debt["name"], "amount": debt["amount"], "date": max(debt["date"], now), "due": debt["date"]}
        )
    return sorted(found, key=lambda due: due["date"])


def can_move(free, need, days):
    """The most that can leave the living money when each day still needs `need`."""
    return max(0, int(free - need * days + 1e-6))


def _living(book, until, dues):
    table = _living_table(book, book.today.replace(day=1).isoformat(), _month_after(book.today).isoformat())
    if table is None:
        return None
    kept = {
        "bills": _total(due for due in dues if due["kind"] != "debt"),
        "debts": _total(due for due in dues if due["kind"] == "debt"),
        # A term cost due before the next money has to be paid in full. For a later one, only the savings stay.
        "term": _total(book.open("term"), lambda one: one["amount"] if one["date"] < until["date"] else one["saved"]),
        "emergency": book.settings["emergency"],
    }
    free = round(table["left"] - sum(kept.values()), 2)
    return {"left": table["left"], **kept, "free": free, "per_day": free / until["days"], "table": table}


# ---- Startup money ----


def stock_of(book, product):
    made = sum(batch["quantity"] for batch in book.entries["batch"] if batch["product"] == product)
    return made - sum(sale["quantity"] for sale in book.entries["sale"] if sale["product"] == product and sale["stocked_then"])


def _charges(book, start, end):
    """The monthly costs that came between two days, each on its own day of the month."""
    total = 0
    for cost in book.entries["cost"]:
        last = min(end, cost["stopped"] or end)
        plan = {**cost, "every": "month", "day": int(cost["date"][8:])}
        total += cost["amount"] * sum(day >= start for day in _dates(plan, last))
    return round(total, 2)


def _startup_table(book, end):
    """Every rupee that went into or out of the startup before a day."""

    def before(kind):
        return [entry for entry in book.entries[kind] if entry["date"] < end]

    sales = before("sale")
    paid = [sale for sale in sales if sale["paid"] and sale["paid"] < end]
    contributions = before("contribution")
    return {
        "mine": round(_total(one for one in contributions if one["mine"]) + _total(before("move")), 2),
        "others": _total(one for one in contributions if not one["mine"]),
        "sales_paid": _total(paid, lambda sale: sale["quantity"] * sale["price"]),
        "setup": -_total(before("setup")),
        "made": -_total(before("batch"), lambda batch: batch["quantity"] * batch["material"]),
        "to_order": -_total(
            (sale for sale in sales if not sale["stocked_then"]), lambda sale: sale["quantity"] * sale["material_then"]
        ),
        "sent": -_total(sales, lambda sale: sale["quantity"] * sale["delivery_then"]),
        "monthly": -_charges(book, "", end),
    }


def startup_cash(book, end="9999"):
    return round(sum(_startup_table(book, _tomorrow(book) if end == "9999" else end).values()), 2)


def _tomorrow(book):
    return (book.today + timedelta(days=1)).isoformat()


def _profit(book, start, end):
    """Sales less the cost of what was sold and the monthly costs. Setup costs are shown on their own."""
    sales = [sale for sale in book.entries["sale"] if start <= sale["date"] < end]
    parts = {
        "sales": _total(sales, lambda sale: sale["quantity"] * sale["price"]),
        "making": -_total(sales, lambda sale: sale["quantity"] * sale["material_then"]),
        "sending": -_total(sales, lambda sale: sale["quantity"] * sale["delivery_then"]),
        "monthly": -_charges(book, start, end),
    }
    return {**parts, "profit": round(sum(parts.values()), 2), "sold": sum(sale["quantity"] for sale in sales)}


def _unpaid(book, end):
    return _total(
        (s for s in book.entries["sale"] if s["date"] < end and not (s["paid"] and s["paid"] < end)),
        lambda sale: sale["quantity"] * sale["price"],
    )


def _startup(book):
    end = _tomorrow(book)
    table = _startup_table(book, end)
    cash = round(sum(table.values()), 2)
    now = book.today.isoformat()
    fixed = _total(cost for cost in book.entries["cost"] if not cost["stopped"] or cost["stopped"] > now)
    return {
        "cash": cash,
        "table": table,
        "mine": table["mine"],
        "fixed": fixed,
        "lasts": max(0, cash) / fixed if fixed else None,  # months without a sale
        "month": _profit(book, book.today.replace(day=1).isoformat(), end),
        "setup": -table["setup"],
        "unpaid": _unpaid(book, end),
        "stock": {product["id"]: stock_of(book, product["id"]) for product in book.open("product") if product["stocked"]},
    }


# ---- What the screens show ----


def _by_category(expenses):
    found = {}
    for expense in expenses:
        found[expense["category"]] = found.get(expense["category"], 0) + share(expense)
    return {category: round(amount, 2) for category, amount in found.items()}


def _in_month(book, kind, month):
    return [entry for entry in book.entries[kind] if entry["date"][:7] == month]


def view(book):
    """Everything the student screens need. A figure that can't be worked out yet is None."""
    until = _until(book)
    dues = _dues(book, until["date"])
    month = book.today.isoformat()[:7]
    expenses = _in_month(book, "expense", month)
    small = [expense for expense in expenses if expense["amount"] < SMALL]
    on = book.settings["startup"] is True
    # Friends and products that were removed keep their names for the older entries.
    keeps = ("friend", "product")
    entries = {
        kind: [entry for entry in found if kind in keeps or not entry.get("done")]
        for kind, found in book.entries.items()
        if on or kind not in STARTUP_KINDS
    }
    return {
        "today": book.today.isoformat(),
        "until": until,
        "settings": book.settings,
        "entries": entries,
        "dues": dues,
        "living": _living(book, until, dues),
        "friends": owed_by_friends(book),
        "spent": _by_category(expenses),
        "small": {"count": len(small), "total": _total(small)},
        "startup": _startup(book) if on else None,
        "startup_saved": any(book.entries[kind] for kind in (*STARTUP_KINDS, "move")),
    }


def review(book, month=None):
    """One month on a page. `month` is such as "2027-01", and the current one when left out."""
    first = date.fromisoformat(f"{month}-01") if month else book.today.replace(day=1)
    end = min(_month_after(first).isoformat(), _tomorrow(book))
    first, name = first.isoformat(), first.isoformat()[:7]
    expenses = _in_month(book, "expense", name)
    dated = [e["date"][:7] for kind in ("income", "expense", "payback", "repayment", "move") for e in book.entries[kind]]
    start = book.settings["start"]
    on = book.settings["startup"] is True
    if on:
        dated += [e["date"][:7] for kind in ("sale", "setup", "batch", "cost", "contribution") for e in book.entries[kind]]
    earliest = min([book.today.isoformat()[:7], *([start["date"][:7]] if start else []), *dated])
    months, day = [], date.fromisoformat(f"{earliest}-01")
    while day <= book.today:
        months.append(day.isoformat()[:7])
        day = _month_after(day)
    current = name == book.today.isoformat()[:7]
    until = _until(book)
    living = _living(book, until, _dues(book, until["date"])) if current else None
    return {
        "month": name,
        "months": months[::-1],
        "current": current,
        "to": (date.fromisoformat(end) - timedelta(days=1)).isoformat(),
        "spent": dict(sorted(_by_category(expenses).items(), key=lambda pair: -pair[1])),
        "spent_total": _total(expenses, share),
        "before_start": bool(start) and any(e["date"] < start["date"] for e in expenses),
        "living": _living_table(book, first, end),
        "per_day": living and living["per_day"],
        "until": until if current else None,
        "startup_on": on,
        "expenses": sorted(expenses, key=lambda e: (e["date"], e["id"])),
        "startup": {
            **_profit(book, first, end),
            "moved": _total(_in_month(book, "move", name)),
            "setup": _total(_in_month(book, "setup", name)),
            "unpaid": _unpaid(book, end),
            "cash": startup_cash(book, end),
            "list": [sale for sale in _in_month(book, "sale", name)],
        }
        if on
        else None,
    }
