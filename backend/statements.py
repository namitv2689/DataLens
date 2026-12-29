"""Reads the payments out of a bank or UPI statement that a student uploads. Nothing is saved here."""

import re

import reader
from matching import to_amount, to_date
from reader import FileProblem

MOST_PAYMENTS = 2_000

# Column names that banks and UPI apps use, the most likely first.
USUAL = {
    "date": ["date", "transaction date", "txn date", "tran date", "value date", "posting date", "date time", "completed on"],
    "name": ["description", "narration", "particulars", "transaction details", "details", "transaction remarks", "remarks", "paid to", "to", "merchant", "name", "note"],
    "out": ["debit", "debit amount", "withdrawal", "withdrawal amt", "withdrawal amount", "withdrawals", "paid out", "money out", "dr", "dr amount"],
    "into": ["credit", "credit amount", "deposit", "deposit amt", "deposit amount", "deposits", "paid in", "money in", "cr", "cr amount"],
    "amount": ["amount", "transaction amount", "amount inr", "amount rs", "value"],
    "type": ["type", "dr cr", "cr dr", "debit credit", "transaction type", "txn type"],
}  # fmt: skip


def _plain(name):
    return " ".join(word for word in re.findall(r"[a-z]+", name.lower()) if word not in ("in", "inr", "rs"))


def _columns(names):
    plain = [_plain(name) for name in names]
    found = {}
    for exact in (True, False):
        for field, usual in USUAL.items():
            for name in map(_plain, usual):
                for i, column in enumerate(plain):
                    begins = not exact and len(name) > 3 and column.startswith(name)
                    if name and (column == name or begins) and field not in found and i not in found.values():
                        found[field] = i
    return found


def _number(text):
    return to_amount(re.sub(r"(?i)(?<![a-z])(inr|rs|cr|dr)(?![a-z])\.?|/-", "", text))


def _open(name, content):
    """The columns, the rows and where each field is. Some apps put a summary sheet before the payments."""
    sheets = reader.sheet_names(content) if reader.is_excel(name) else [None]
    if not sheets:
        raise FileProblem(f"{name} has no records in it.")
    for sheet in sheets:
        try:
            names, rows, _ = reader.read_table(name, content, sheet)
        except FileProblem:
            if len(sheets) == 1:
                raise
            continue
        at = _columns(names)
        if "date" in at and {"out", "into", "amount"} & at.keys():
            return rows, at
    raise FileProblem("This doesn’t look like a statement. It needs a column of dates and a column of amounts.")


def read(name, content):
    """Returns the payments, and how many rows were not payments that could be read."""
    reader.check(name, content)
    rows, at = _open(name, content)
    only_amounts = "amount" in at and "type" not in at and not ({"out", "into"} & at.keys())
    # Where some amounts have a minus, the others most likely came in. The student is asked to check.
    signed = only_amounts and any((_number(cells[at["amount"]]) or 0) < 0 for _, cells in rows)

    payments, skipped = [], 0
    for _, cells in rows:
        day = to_date(cells[at["date"]].strip())
        amount, into = _amount(cells, at)
        if day is None or not amount:
            skipped += 1
            continue
        if signed and not re.search(r"(?i)(?<![a-z])dr(?![a-z])", cells[at["amount"]]):
            into = _number(cells[at["amount"]]) > 0
        said = re.sub(r"\s+", " ", cells[at["name"]]).strip() if "name" in at else ""
        payments.append({"date": day, "name": said[:80] or "Payment", "amount": round(amount, 2), "into": into})
    if not payments:
        raise FileProblem("No payments could be read from this statement.")
    if len(payments) > MOST_PAYMENTS:
        raise FileProblem("This statement has more than 2,000 payments. Split it by month.")
    # A plain list of amounts doesn't say which way the money went.
    unsure = only_amounts and not any("+" in cells[at["amount"]] for _, cells in rows) and (signed or all(not p["into"] for p in payments))
    return {"payments": payments, "skipped": skipped, "unsure": unsure}


def _amount(cells, at):
    """(the amount, whether it came in). The amount is None when the row has none."""
    out = _number(cells[at["out"]]) if "out" in at else None
    into = _number(cells[at["into"]]) if "into" in at else None
    if out:
        return abs(out), False
    if into:
        return abs(into), True
    if "amount" not in at:
        return None, False
    text = cells[at["amount"]].replace("−", "-")
    amount = _number(text.replace("+", ""))
    if not amount:
        return None, False
    said = f"{cells[at['type']] if 'type' in at else ''} {text}".lower()
    signed = amount < 0 or "-" in text
    came_in = bool(re.search(r"(?<![a-z])(cr|c|credit|credited|received|deposit)(?![a-z])", said)) or text.strip().startswith("+")
    return abs(amount), came_in and not signed
