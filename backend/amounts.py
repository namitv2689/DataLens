"""Reading amounts. Written by Namit."""


def clean_amount(text):
    """Turn text such as '₹12,50,000' into a number, or None if it isn't one."""
    text = text.replace(" ", "")
    text = text.replace(",", "")
    text = text.replace("₹", "")

    if text == "":
        return None

    # Brackets mean a negative amount, such as (5000)
    negative = False
    if text.startswith("(") and text.endswith(")"):
        negative = True
        text = text[1:-1]

    try:
        number = float(text)
    except ValueError:
        return None

    if negative:
        number = -abs(number)

    return number


# These run only with "py amounts.py", not when DataLens uses the function.
if __name__ == "__main__":
    assert clean_amount("₹ 1,234.56") == 1234.56
    assert clean_amount("₹ (1,234.56)") == -1234.56
    assert clean_amount("(-500)") == -500
    assert clean_amount(" 4,500.50 ") == 4500.50
    assert clean_amount("") is None
    assert clean_amount("abc") is None
    print("All tests passed!")
