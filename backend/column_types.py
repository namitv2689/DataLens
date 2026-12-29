"""Guessing what a column holds."""

from amounts import clean_amount
from dates import read_date


def guess_kind(values):
    """Look at a list of texts from one column and return "date", "amount" or "text"."""
    if len(values) == 0:
        return "text"

    dates = 0
    amounts = 0
    for value in values:
        if read_date(value[:10]) is not None or read_date(value) is not None:
            dates += 1
        elif clean_amount(value) is not None:
            amounts += 1

    # A few cells may be wrong, so 80% is enough
    if dates >= 0.8 * len(values):
        return "date"
    if amounts >= 0.8 * len(values):
        return "amount"
    return "text"


# These run only with "py column_types.py", not when DataLens uses the function.
if __name__ == "__main__":
    assert guess_kind(["27-12-2026", "28-12-2026"]) == "date"
    assert guess_kind(["2026-12-27", "2026-12-28 10:30:00"]) == "date"
    assert guess_kind(["₹12,50,000", "4,500", "(300)"]) == "amount"
    assert guess_kind(["North", "South", "North"]) == "text"
    assert guess_kind(["100", "200", "300", "400", "not known"]) == "amount"
    assert guess_kind([]) == "text"
    print("All tests passed!")
