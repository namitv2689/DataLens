"""Works out what each column holds, and reads the dates and amounts in the matched columns."""

import math
import re
from datetime import date

from amounts import clean_amount
from column_types import guess_kind
from dates import read_date

REQUIRED = ["date", "account", "amount"]
FIELDS = [*REQUIRED, "segment", "region"]

# Column names that people often use, the most likely first.
USUAL_NAMES = {
    "date": ["date", "posting date", "transaction date", "voucher date", "day"],
    "account": ["account", "account name", "ledger", "account head", "head", "category", "particulars"],
    "amount": ["amount", "net amount", "total amount", "value", "total"],
    "segment": ["segment", "business segment", "division", "department", "business unit"],
    "region": ["region", "zone", "state", "location", "branch", "city"],
}
# "Account number" is not the account's name.
NOT_THE_FIELD = {"id", "no", "number", "code", "type"}


def dates_are_ready():
    """False until read_date in dates.py is written."""
    try:
        read_date("27-12-2026")
    except NotImplementedError:
        return False
    except (ValueError, IndexError):
        pass
    return True


def to_date(text):
    """The date as '2026-12-27', or None. Excel's own dates already arrive in that form."""
    iso = re.fullmatch(r"(\d{4})([-/])(\d\d)\2(\d\d)( \d\d:\d\d:\d\d)?", text)
    try:
        found = f"{iso[1]}-{iso[3]}-{iso[4]}" if iso else read_date(text)
        return date.fromisoformat(found).isoformat() if found else None
    except (NotImplementedError, ValueError, IndexError):
        return None


def to_amount(text):
    number = clean_amount(text)
    # Python also accepts the words "nan" and "infinity" as numbers. A ledger can't.
    return number if number is not None and math.isfinite(number) else None


def kind_of(values):
    """"date", "amount", "category" or "text", or None until guess_kind is written."""
    values = [value for value in values if value]
    try:
        kind = guess_kind(values)
    except NotImplementedError:
        return None
    if kind == "text" and len(set(values)) <= min(20, len(values) / 2):
        return "category"
    return kind


def suggest(names, kinds):
    """Suggests a column for each field, as {field: column position}."""
    plain = [" ".join(re.findall(r"[^\W_]+", name.lower())) for name in names]
    suggested = {}

    def free(i):
        return i not in suggested.values()

    for exact in (True, False):
        for field in FIELDS:
            if field in suggested:
                continue
            for usual in USUAL_NAMES[field]:
                for i, name in enumerate(plain):
                    words = set(name.split())
                    fits = name == usual or (
                        not exact and set(usual.split()) <= words and not words & NOT_THE_FIELD
                    )
                    if fits and free(i) and field not in suggested:
                        suggested[field] = i

    for field in ("date", "amount"):
        same_kind = [i for i, kind in enumerate(kinds) if kind == field and free(i)]
        if field not in suggested and len(same_kind) == 1:
            suggested[field] = same_kind[0]
    return suggested


def read_row(cells, matches, dates_ready):
    """Reads one row. "problems" lists the columns whose cell is missing or can't be read."""
    values = {field: cells[i] or None for field, i in matches.items()}
    problems = []
    for field, i in matches.items():
        if not cells[i]:
            problems.append(i)
        elif field == "amount":
            values["amount"] = to_amount(cells[i])
            if values["amount"] is None:
                problems.append(i)
        elif field == "date":
            values["date"] = to_date(cells[i])
            if values["date"] is None and dates_ready:
                problems.append(i)
    return {field: values.get(field) for field in FIELDS}, sorted(problems)
