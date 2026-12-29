"""Reading dates. In a date such as 04-05-2026, the day comes first."""

MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]


def read_date(text):
    """Turn text such as '27-12-2026' into '2026-12-27', or None if it isn't a date."""
    # Some files write the month first, such as Dec 27, 2026
    words = text.replace(",", " ").split()
    if len(words) == 3 and words[0].isalpha() and words[0][:3].lower() in MONTHS:
        text = f"{words[1]} {words[0]} {words[2]}"

    # Every way of separating the parts becomes "-"
    for separator in ["/", ".", " "]:
        text = text.replace(separator, "-")
    parts = [part for part in text.split("-") if part != ""]

    if len(parts) != 3:
        return None

    day, month, year = parts

    # Some files put the year first, such as 2026-12-27
    if len(day) == 4:
        day, year = year, day

    # A year has 2 or 4 digits
    if len(year) != 4 and len(year) != 2:
        return None

    # The month may be a word, such as 27-Dec-2026 or 27 December 2026
    if month[:3].lower() in MONTHS:
        month = MONTHS.index(month[:3].lower()) + 1

    try:
        day = int(day)
        month = int(month)
        year = int(year)
    except ValueError:
        return None

    # 26 means 2026
    if year < 100:
        year = year + 2000

    if year < 1900 or year > 2100:
        return None
    if month < 1 or month > 12:
        return None
    if day < 1 or day > 31:
        return None

    return f"{year}-{month:02d}-{day:02d}"


# These run only with "py dates.py", not when DataLens uses the function.
if __name__ == "__main__":
    assert read_date("27-12-2026") == "2026-12-27"
    assert read_date("27/12/2026") == "2026-12-27"
    assert read_date("5-4-2026") == "2026-04-05"
    assert read_date("5.4.26") == "2026-04-05"
    assert read_date("2026-04-05") == "2026-04-05"
    assert read_date("1-Apr-2026") == "2026-04-01"
    assert read_date("27 December 2026") == "2026-12-27"
    assert read_date("Dec 27, 2026") == "2026-12-27"
    assert read_date("27-13-2026") is None
    assert read_date("27-12") is None
    assert read_date("27-12-12000") is None
    assert read_date("5.05.000") is None
    assert read_date("hello") is None
    print("All tests passed!")
