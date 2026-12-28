"""Finding problems in the records. Written by Namit."""

from statistics import median

def count_missing(rows, columns):
    count = 0
    for row in rows:
        value = row[columns]
        if value is None or str (value).strip() == "":
            count += 1
    return count

def find_duplicates(rows):
    seen = []
    duplicates = []
    for i in range(len(rows)):
        if rows[i] in seen:
            duplicates.append(i)
        else:   
            seen.append(rows[i])
    return duplicates

def find_unusual(amounts):
    """Return the positions of amounts far bigger than normal."""
    # Collect the sizes, leaving out missing amounts
    sizes = []
    for amount in amounts:
        if amount is not None:
            sizes.append(abs(amount))

    # Nothing to compare
    if len(sizes) == 0:
        return []

    # Save the position of anything over 5 times the middle size
    middle = median(sizes)
    unusual = []
    for i in range(len(amounts)):
        if amounts[i] is not None and abs(amounts[i]) > 5 * middle:
            unusual.append(i)
    return unusual


# These run only with "py data_checks.py", not when DataLens uses the functions.
if __name__ == "__main__":
    rows = [
        {"date": "01-04-2026", "account": "Sales", "amount": 50000},
        {"date": "02-04-2026", "account": "Rent", "amount": None},
        {"date": "01-04-2026", "account": "Sales", "amount": 50000},
        {"date": "03-04-2026", "account": "  ", "amount": -2000},
    ]

    assert count_missing(rows, "amount") == 1
    assert count_missing(rows, "account") == 1
    assert count_missing(rows, "date") == 0
    print("Part 1 passed!")

    assert find_duplicates(rows) == [2]
    assert find_duplicates([]) == []
    print("Part 2 passed!")

    assert find_unusual([50000, 52000, None, 5000000, 48000]) == [3]
    assert find_unusual([]) == []
    print("Part 3 passed!")
