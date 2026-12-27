"""Guessing what a column holds. FOR NAMIT TO WRITE, after dates.py.

Until it is written, DataLens still works: it suggests matches from the column names.
"""

from amounts import clean_amount
from dates import read_date


def guess_kind(values):
    """Look at a list of texts from one column and return "date", "amount" or "text"."""
    # 1. If the list is empty, return "text"
    # 2. Start two counters at 0: dates and amounts
    # 3. Loop over the values. If read_date(value) is not None, add 1 to dates.
    #    Otherwise, if clean_amount(value) is not None, add 1 to amounts
    # 4. If dates is at least 80% of len(values), return "date"
    # 5. If amounts is at least 80% of len(values), return "amount"
    # 6. Otherwise return "text"
    raise NotImplementedError  # delete this line when you start


# These run only with "py column_types.py".
if __name__ == "__main__":
    assert guess_kind(["27-12-2026", "28-12-2026"]) == "date"
    assert guess_kind(["₹12,50,000", "4,500", "(300)"]) == "amount"
    assert guess_kind(["North", "South", "North"]) == "text"
    assert guess_kind(["100", "200", "300", "400", "not known"]) == "amount"
    assert guess_kind([]) == "text"
    print("All tests passed!")
