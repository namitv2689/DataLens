"""Reading dates. FOR NAMIT TO WRITE.

Until it is written, DataLens still works: dates typed as text are shown as they are.
"""


def read_date(text):
    """Turn text such as '27-12-2026' into '2026-12-27', or None if it isn't a date."""
    # 1. Replace every "/" with "-", so both ways of writing a date look the same
    # 2. Split the text at "-". If there aren't exactly 3 parts, return None
    # 3. Turn the parts into whole numbers: day, month, year. If int() fails, return None
    # 4. If the month isn't 1 to 12, or the day isn't 1 to 31, return None
    # 5. Return the year, month and day as text: f"{year}-{month:02d}-{day:02d}"
    raise NotImplementedError  # delete this line when you start


# These run only with "py dates.py".
if __name__ == "__main__":
    assert read_date("27-12-2026") == "2026-12-27"
    assert read_date("27/12/2026") == "2026-12-27"
    assert read_date("5-4-2026") == "2026-04-05"
    assert read_date("27-13-2026") is None
    assert read_date("27-12") is None
    assert read_date("hello") is None
    print("All tests passed!")
