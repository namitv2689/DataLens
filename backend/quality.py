"""The Data quality screen: finds problems, saves the decisions about them and undoes them.

The rows read from the file are never changed. clean_rows() works out the corrected rows by
applying each saved decision to them, so later calculations should start from clean_rows().
"""

import json
import re
from collections import Counter, defaultdict
from statistics import median

import matching
from data_checks import count_missing, find_duplicates, find_unusual
from database import connect
from ledgers import find
from reader import FileProblem

PAGE_SIZE = 25

# Each problem, and what a person can do about it.
ACTIONS = {
    "missing": ["correct", "leave_out", "keep"],
    "unreadable": ["correct", "leave_out", "keep"],
    "duplicates": ["leave_out", "keep"],
    "date_formats": ["convert", "keep"],
    "unusual": ["keep", "correct", "leave_out"],
}

DAY, MONTH = r"(0?[1-9]|[12]\d|3[01])", r"(0?[1-9]|1[0-2])"
DATE_FORMATS = {
    "YYYY-MM-DD": r"\d{4}-\d\d-\d\d( \d\d:\d\d:\d\d)?",
    "YYYY/MM/DD": r"\d{4}/\d\d/\d\d",
    "DD-MM-YYYY": f"{DAY}-{MONTH}-\\d{{4}}",
    "DD/MM/YYYY": f"{DAY}/{MONTH}/\\d{{4}}",
}


def _date_format(text):
    for name, pattern in DATE_FORMATS.items():
        if re.fullmatch(pattern, text):
            return name
    return None


def _apply_fixes(db, file):
    """Every row of the file after the decisions so far.

    "texts" is what each field says, and "values" is what DataLens reads from it.
    "kept" holds the problems a person has looked at and decided to keep.
    """
    matches = json.loads(file["matches"])
    rows = {}
    for row in db.execute("SELECT * FROM ledger_rows WHERE file_id = ? ORDER BY id", (file["id"],)):
        cells = json.loads(row["cells"])
        rows[row["id"]] = {
            "id": row["id"],
            "row_number": row["row_number"],
            "cells": cells,
            "texts": {field: cells[i] for field, i in matches.items()},
            # The date is read again here in case read_date was written after the columns were matched.
            "values": {field: row[field] for field in matches}
            | {"date": row["date"] or matching.to_date(cells[matches["date"]])},
            "left_out": False,
            "kept": set(),
        }
    for cell in db.execute(
        """
        SELECT problem, action, row_id, field, new_value
        FROM fixes JOIN fixed_cells ON fix_id = fixes.id
        WHERE file_id = ? AND undone_at IS NULL ORDER BY fixes.id
        """,
        (file["id"],),
    ):
        row, field, new = rows[cell["row_id"]], cell["field"], cell["new_value"]
        if cell["action"] == "leave_out":
            row["left_out"] = True
        elif cell["action"] == "keep":
            row["kept"].add((cell["problem"], field))
        else:
            row["texts"][field] = new
            row["values"][field] = matching.to_amount(new) if field == "amount" else new
            if field == "date":  # a corrected date is always written the standard way
                row["kept"].add(("date_formats", field))
    return list(rows.values())


def clean_rows(file_id):
    """The rows to calculate with: corrected, and without the ones left out."""
    with connect() as db:
        file = find(db, file_id)
        if not file["matches"]:
            return []
        return [row for row in _apply_fixes(db, file) if not row["left_out"]]


def _find_cells(rows, usual_format, dates_ready):
    """Looks for every problem. Returns {problem: [(row, field, note)]}."""
    found = {problem: [] for problem in ACTIONS}

    for row in rows:
        for field, text in row["texts"].items():
            if not text:
                found["missing"].append((row, field, None))
            elif row["values"][field] is None and (
                field == "amount" or dates_ready or not _date_format(text)
            ):
                found["unreadable"].append((row, field, None))

    # Repeated rows always share a date and an amount. Comparing only those is much faster.
    alike = defaultdict(list)
    for row in rows:
        record = {f: row["values"][f] if row["values"][f] is not None else row["texts"][f] for f in row["texts"]}
        alike[record["date"], record["amount"]].append((row, record))
    for group in alike.values():
        for i in find_duplicates([record for _, record in group]):
            row, record = group[i]
            first = next(other for other, same in group if same == record)
            found["duplicates"].append((row, None, first))
    found["duplicates"].sort(key=lambda cell: cell[0]["id"])

    for row in rows:
        name = _date_format(row["texts"]["date"])
        if name and name != usual_format:
            found["date_formats"].append((row, "date", name))

    accounts = defaultdict(list)
    for row in rows:
        accounts[row["texts"]["account"]].append(row)
    for group in accounts.values():
        amounts = [row["values"]["amount"] for row in group]
        for i in find_unusual(amounts):
            usual = median(abs(amount) for amount in amounts if amount is not None)
            found["unusual"].append((group[i], "amount", usual))
    found["unusual"].sort(key=lambda cell: cell[0]["id"])

    # A person has already decided about the ones they kept.
    return {
        problem: [cell for cell in cells if (problem, cell[1]) not in cell[0]["kept"]]
        for problem, cells in found.items()
    }


def _count_formats(texts):
    formats = Counter(map(_date_format, texts))
    del formats[None]
    return formats


def _look(db, file_id):
    """Returns (file, all rows, rows not left out, problems found)."""
    file = find(db, file_id)
    if not file["matches"]:
        raise FileProblem("Confirm the columns of this file on Data import first.")
    rows = _apply_fixes(db, file)
    used = [row for row in rows if not row["left_out"]]
    # The usual format is the file's own, so that it stays the same whatever is fixed.
    date = json.loads(file["matches"])["date"]
    formats = _count_formats(row["cells"][date] for row in rows)
    usual_format = formats.most_common(1)[0][0] if formats else None
    return file, rows, used, _find_cells(used, usual_format, matching.dates_are_ready())


def _can_convert(cells):
    return all(row["values"]["date"] for row, _, _ in cells)


def overview(file_id):
    with connect() as db:
        file, rows, used, found = _look(db, file_id)
        fixes = _history(db, file)
    texts = [row["texts"] for row in used]
    missing = {field: count_missing(texts, field) for field in json.loads(file["matches"])}
    cells = len(used) * len(missing)
    return {
        "received": len(rows),
        "retained": len(used),
        "completed": 100 * (cells - sum(missing.values())) / cells if cells else None,
        "affected": len({row["id"] for cells in found.values() for row, _, _ in cells}),
        "problems": {
            problem: {"count": len(cells), "actions": ACTIONS[problem]} for problem, cells in found.items()
        },
        "missing": missing,
        "date_formats": _count_formats(text["date"] for text in texts),
        "can_convert": _can_convert(found["date_formats"]),
        # Dates that look right but can't be used yet, because read_date isn't written.
        "unread_dates": 0
        if matching.dates_are_ready()
        else sum(row["values"]["date"] is None and bool(_date_format(row["texts"]["date"])) for row in used),
        "fixes": fixes,
    }


def _history(db, file):
    fixes = db.execute(
        """
        SELECT fixes.*, COUNT(*) AS cells FROM fixes JOIN fixed_cells ON fix_id = fixes.id
        WHERE file_id = ? GROUP BY fixes.id ORDER BY fixes.id DESC
        """,
        (file["id"],),
    ).fetchall()
    return [
        {
            **{key: fix[key] for key in ("id", "problem", "action", "made_at", "undone_at", "cells")},
            # A few are enough to show what the decision did.
            "examples": [
                dict(cell)
                for cell in db.execute(
                    """
                    SELECT row_number, field, old_value, new_value
                    FROM fixed_cells JOIN ledger_rows ON ledger_rows.id = row_id
                    WHERE fix_id = ? ORDER BY row_id LIMIT 3
                    """,
                    (fix["id"],),
                )
            ],
        }
        for fix in fixes
    ]


def _check_problem(problem):
    if problem not in ACTIONS:
        raise FileProblem("DataLens doesn’t check for that problem.")


def cells_with(file_id, problem, page=1):
    """One page of the cells that have a problem, with the row each one is in."""
    _check_problem(problem)
    with connect() as db:
        file, _, _, found = _look(db, file_id)
    cells = found[problem]
    pages = max(1, -(-len(cells) // PAGE_SIZE))
    page = min(max(page, 1), pages)
    matched = set(json.loads(file["matches"]).values())
    names = json.loads(file["columns"])

    def show(row, field, note):
        shown = {
            "row": row["id"],
            "field": field,
            "row_number": row["row_number"],
            "texts": row["texts"],
            "values": row["values"],
        }
        if problem == "duplicates":
            shown["repeats"] = note["row_number"]
            shown["differs"] = [
                names[i] for i, cell in enumerate(row["cells"]) if i not in matched and cell != note["cells"][i]
            ]
        elif problem == "date_formats":
            shown["format"] = note
        elif problem == "unusual":
            shown["usual"] = note
        return shown

    return {
        "total": len(cells),
        "page": page,
        "pages": pages,
        "cells": [show(*cell) for cell in cells[(page - 1) * PAGE_SIZE : page * PAGE_SIZE]],
    }


def _read_correction(field, value):
    value = (value or "").strip()
    if not value:
        raise FileProblem("Type the correct value first.")
    if field == "amount" and matching.to_amount(value) is None:
        raise FileProblem(f"{value} isn’t an amount. Type a number, such as 12,50,000.")
    if field == "date":
        value = matching.to_date(value)
        if value is None:
            raise FileProblem("That isn’t a date. Choose one from the calendar.")
    return value


def fix(file_id, problem, action, cells=None, value=None):
    """Saves one decision about some cells, or about every cell with the problem."""
    _check_problem(problem)
    if action not in ACTIONS[problem]:
        raise FileProblem("That can’t be done for this problem.")
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        _, _, _, found = _look(db, file_id)
        chosen = found[problem]
        if cells is not None:
            asked = set(cells)
            chosen = [cell for cell in chosen if (cell[0]["id"], cell[1]) in asked]
            if len(chosen) < len(asked):
                raise FileProblem("Some of these records have changed. Reload the page and choose again.")
        if not chosen:
            raise FileProblem("Select at least one record first.")
        if action == "correct":
            fields = {field for _, field, _ in chosen}
            if len(fields) > 1:
                raise FileProblem("Correct one column at a time.")
            value = _read_correction(fields.pop(), value)
        if action == "convert" and not _can_convert(chosen):
            raise FileProblem("These dates can’t be converted until read_date in backend/dates.py is written.")

        fix_id = db.execute(
            "INSERT INTO fixes (file_id, problem, action) VALUES (?, ?, ?)", (file_id, problem, action)
        ).lastrowid
        db.executemany(
            "INSERT INTO fixed_cells (fix_id, row_id, field, old_value, new_value) VALUES (?, ?, ?, ?, ?)",
            (
                (
                    fix_id,
                    row["id"],
                    field,
                    row["texts"][field] if field else None,
                    {"correct": value, "convert": row["values"].get("date")}.get(action),
                )
                for row, field, _ in chosen
            ),
        )
    return overview(file_id)


def undo(file_id, fix_id):
    with connect() as db:
        find(db, file_id)
        db.execute(
            """
            UPDATE fixes SET undone_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
            WHERE id = ? AND file_id = ? AND undone_at IS NULL
            """,
            (fix_id, file_id),
        )
    return overview(file_id)
