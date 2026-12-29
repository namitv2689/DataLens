"""Opens a CSV or Excel file and returns its column names and rows. Every cell becomes text."""

import csv
import io
import re
from contextlib import contextmanager
from datetime import date, datetime, time

import openpyxl

LARGEST_FILE = 10 * 1024 * 1024
MOST_ROWS = 500_000
MOST_COLUMNS = 200
HEADER_SEARCH = 20  # the header row is looked for in this many rows


class FileProblem(Exception):
    """The file can't be used. The message is shown to the person."""


def check(name, content):
    if not re.search(r"\.(csv|xlsx)$", name, re.IGNORECASE):
        raise FileProblem(f"{name} can’t be used. Choose a CSV or Excel (.xlsx) file.")
    if not content:
        raise FileProblem(f"{name} is empty. Choose a file that has records in it.")
    if len(content) > LARGEST_FILE:
        raise FileProblem(
            f"{name} is larger than 10 MB. Choose a smaller file, or split it by year."
        )


def is_excel(name):
    return name.lower().endswith(".xlsx")


def sheet_names(content):
    """The sheets of an Excel file that have something in them."""
    with _open_book(content) as book:
        return [
            sheet.title
            for sheet in book.worksheets
            if any(any(_text(cell) for cell in row) for row in _sheet_rows(sheet))
        ]


def read_table(name, content, sheet=None):
    """Returns (columns, rows, header_row). A row is (its number in the file, [cells]).

    header_row is None when the file has no header, and the columns are then numbered.
    """
    if is_excel(name):
        with _open_book(content) as book:
            return _table(_sheet_rows(book[sheet]))
    try:
        return _table(_csv_rows(content))
    except csv.Error:
        raise FileProblem(f"{name} can’t be read as a CSV file.") from None


@contextmanager
def _open_book(content):
    book = None
    try:
        book = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        yield book
    except FileProblem:
        raise
    except Exception:  # a damaged file can fail in many ways, some of them only while its rows are read
        raise FileProblem(
            "This Excel file can’t be opened. If it has a password, remove it, then save it again as .xlsx."
        ) from None
    finally:
        if book:
            book.close()


def _sheet_rows(sheet):
    sheet.reset_dimensions()  # some programs save the wrong sheet size, which would hide rows
    return sheet.iter_rows(values_only=True)


def _csv_rows(content):
    text = _decode(content)
    if "\0" in text:
        raise FileProblem("This file isn’t a CSV file, although its name says so.")
    return csv.reader(io.StringIO(text, newline=""), delimiter=_delimiter(text))


def _decode(content):
    if content.startswith((b"\xff\xfe", b"\xfe\xff")):
        return content.decode("utf-16", errors="replace")
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return content.decode("cp1252", errors="replace")  # how older Windows programs save


def _delimiter(text):
    """The separator that splits the first lines into the most columns, most consistently."""

    def filled_columns(delimiter):
        reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
        widths = [len(row) for _, row in zip(range(50), reader) if row]
        return max((width * widths.count(width) for width in set(widths) if width > 1), default=0)

    return max(",;\t|", key=filled_columns)


def _text(cell):
    if cell is None:
        return ""
    if isinstance(cell, datetime):
        return cell.date().isoformat() if cell.time() == time() else cell.isoformat(" ", "seconds")
    if isinstance(cell, date):
        return cell.isoformat()
    if isinstance(cell, float) and cell.is_integer():
        return str(int(cell))
    return str(cell).strip()


def _table(raw_rows):
    rows = []
    for number, raw in enumerate(raw_rows, start=1):
        cells = [_text(cell) for cell in raw]
        while cells and not cells[-1]:
            cells.pop()
        if not cells:
            continue
        if len(cells) > MOST_COLUMNS:
            raise FileProblem(f"This file has more than {MOST_COLUMNS} columns. Remove some and try again.")
        rows.append((number, cells))
        if len(rows) > MOST_ROWS + HEADER_SEARCH:
            raise FileProblem("This file has more than 5,00,000 records. Split it by year.")

    header_at = _find_header(rows)
    names, header_row = [], None
    if header_at is not None:
        header_row, names = rows[header_at]
        rows = rows[header_at + 1 :]
    if not rows:
        raise FileProblem("No records were found. The file needs a row of column names with records below it.")

    width = max(len(names), max(len(cells) for _, cells in rows))
    names = names + [""] * (width - len(names))
    for _, cells in rows:
        cells.extend([""] * (width - len(cells)))

    # Leave out columns that have no name and no values.
    kept = [i for i in range(width) if names[i] or any(cells[i] for _, cells in rows)]
    if len(kept) < width:
        rows = [(number, [cells[i] for i in kept]) for number, cells in rows]
    return _unique([names[i] for i in kept]), rows, header_row


def _find_header(rows):
    """The first nearly full row in which every cell is a label, not a date or a number."""
    top = rows[:HEADER_SEARCH]
    widest = max((sum(map(bool, cells)) for _, cells in rows[:50]), default=0)
    for i, (_, cells) in enumerate(top):
        filled = [cell for cell in cells if cell]
        if len(filled) >= 0.6 * widest and all(map(_is_label, filled)):
            return i
    return None


def _is_label(cell):
    return not cell[0].isdigit() and any(c.isalpha() for c in cell)


def _unique(names):
    """Names a blank column "Column 3", and a repeated one "amount (2)"."""
    result = []
    for i, name in enumerate(names, start=1):
        name = base = name or f"Column {i}"
        copy = 2
        while name in result:
            name = f"{base} ({copy})"
            copy += 1
        result.append(name)
    return result
