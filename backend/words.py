"""How numbers, months and periods are written, the same way as frontend/src/lib does it."""

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
APRIL = 3


def group_digits(whole):
    """1250000 becomes 12,50,000"""
    text = str(whole)
    groups = [text[-3:]]
    text = text[:-3]
    while text:
        groups.insert(0, text[-2:])
        text = text[:-2]
    return ",".join(groups)


def rupees(value):
    """-1250000 becomes −₹12,50,000"""
    # Halves are rounded up, as the screens do
    whole = int(abs(value) + 0.5)
    return f"{'−' if value < 0 and whole else ''}₹{group_digits(whole)}"


def percent(value):
    text = f"{int(abs(value) * 10 + 0.5) / 10:.1f}"
    whole, decimal = text.split(".")
    return f"{'−' if value < 0 and text != '0.0' else ''}{group_digits(int(whole))}.{decimal}%"


# A month is a number, counted from January of year 0, so April 2026 is 2026 * 12 + 3.
def month_of(iso_date):
    return int(iso_date[:4]) * 12 + int(iso_date[5:7]) - 1


def month_name(month):
    return f"{MONTHS[month % 12]} {month // 12}"


def year_of(month):
    """The financial year a month is in, named by the year it begins in."""
    return (month - APRIL) // 12


def year_name(year):
    return f"FY {year}-{(year + 1) % 100:02d}"


def period_name(start, months):
    year = year_of(start)
    first = year * 12 + APRIL
    if (start, months) == (first, 12):
        return year_name(year)
    if months == 6 and (start - first) % 6 == 0:
        return f"H{(start - first) // 6 + 1} {year_name(year)}"
    if months == 3 and (start - first) % 3 == 0:
        return f"Q{(start - first) // 3 + 1} {year_name(year)}"
    if months == 1:
        return month_name(start)
    return f"{month_name(start)} to {month_name(start + months - 1)}"


def listed(names):
    """["a", "b", "c"] becomes "a, b and c"."""
    names = list(names)
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"
