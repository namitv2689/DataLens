"""Uploaded files: saving, matching, showing and deleting them."""

import json
import os
from pathlib import Path

import matching
import reader
from database import connect
from reader import FileProblem

PAGE_SIZE = 50
SAMPLE = 500  # how many rows are looked at to work out what a column holds


class NotFound(Exception):
    pass


def _folder():
    """Original files are kept here, unchanged, next to the database."""
    database = os.environ.get("DATALENS_DB")
    folder = (Path(database).parent if database else Path(__file__).parent) / "uploads"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _original(file):
    return _folder() / f"{file['id']}{Path(file['name']).suffix.lower()}"


def find(db, file_id):
    file = db.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
    if file is None:
        raise NotFound
    return file


def _make_current(db, file):
    db.execute("UPDATE files SET is_current = (id = ?) WHERE user_id = ?", (file["id"], file["user_id"]))


def _forget_fixes(db, file_id):
    db.execute(
        "DELETE FROM fixed_cells WHERE fix_id IN (SELECT id FROM fixes WHERE file_id = ?)", (file_id,)
    )
    db.execute("DELETE FROM fixes WHERE file_id = ?", (file_id,))


def _store_table(db, file_id, sheet, table):
    names, rows, header_row = table
    _forget_fixes(db, file_id)
    db.execute("DELETE FROM ledger_rows WHERE file_id = ?", (file_id,))
    db.executemany(
        "INSERT INTO ledger_rows (file_id, row_number, cells) VALUES (?, ?, ?)",
        ((file_id, number, json.dumps(cells, ensure_ascii=False)) for number, cells in rows),
    )
    db.execute(
        """
        UPDATE files
        SET sheet = ?, header_row = ?, columns = ?, row_count = ?, matches = NULL, dates_read = 0
        WHERE id = ?
        """,
        (sheet, header_row, json.dumps(names, ensure_ascii=False), len(rows), file_id),
    )


def add(user_id, name, content):
    reader.check(name, content)
    sheets = []
    if reader.is_excel(name):
        sheets = reader.sheet_names(content)
        if not sheets:
            raise FileProblem(f"{name} has no records in it.")
    # With several sheets, the person chooses one first.
    sheet = sheets[0] if len(sheets) == 1 else None
    table = None if len(sheets) > 1 else reader.read_table(name, content, sheet)

    with connect() as db:
        file = db.execute(
            "INSERT INTO files (user_id, name, size, sheets) VALUES (?, ?, ?, ?) RETURNING id, name, user_id",
            (user_id, name, len(content), json.dumps(sheets, ensure_ascii=False)),
        ).fetchone()
        if table:
            _store_table(db, file["id"], sheet, table)
        _make_current(db, file)
        _original(file).write_bytes(content)
    return get(file["id"])


def choose_sheet(file_id, sheet):
    with connect() as db:
        file = find(db, file_id)
    if sheet not in json.loads(file["sheets"]):
        raise FileProblem("That sheet isn’t in this file.")
    table = reader.read_table(file["name"], _original(file).read_bytes(), sheet)
    with connect() as db:
        find(db, file_id)
        _store_table(db, file_id, sheet, table)
    return get(file_id)


def list_all(user_id):
    with connect() as db:
        rows = db.execute(
            """
            SELECT id, name, size, uploaded_at, sheet, row_count, is_current,
                   matches IS NOT NULL AS matched
            FROM files WHERE user_id = ? ORDER BY id DESC
            """,
            (user_id,),
        ).fetchall()
    return [
        {**dict(row), "is_current": bool(row["is_current"]), "matched": bool(row["matched"])}
        for row in rows
    ]


def get(file_id):
    """Everything about one file except its rows."""
    with connect() as db:
        file = find(db, file_id)
        fixes = db.execute(
            "SELECT COUNT(*) FROM fixes WHERE file_id = ? AND undone_at IS NULL", (file_id,)
        ).fetchone()[0]
        names = json.loads(file["columns"])
        filled = [0] * len(names)
        sample = []
        for (cells,) in db.execute(
            "SELECT cells FROM ledger_rows WHERE file_id = ? ORDER BY id", (file_id,)
        ):
            cells = json.loads(cells)
            for i, cell in enumerate(cells):
                filled[i] += cell != ""
            if len(sample) < SAMPLE:
                sample.append(cells)
        problems = db.execute(
            "SELECT problems, COUNT(*) FROM ledger_rows WHERE file_id = ? GROUP BY problems",
            (file_id,),
        ).fetchall()

    issues = [0] * len(names)
    for columns, count in problems:
        for i in json.loads(columns):
            issues[i] += count

    values = [[cells[i] for cells in sample] for i in range(len(names))]
    kinds = [matching.kind_of(column) for column in values]
    matches = json.loads(file["matches"]) if file["matches"] else None
    return {
        "id": file["id"],
        "name": file["name"],
        "sheets": json.loads(file["sheets"]),
        "sheet": file["sheet"],
        "header_row": file["header_row"],
        "row_count": file["row_count"],
        "columns": [
            {
                "name": name,
                "kind": kinds[i],
                "examples": list(dict.fromkeys(v for v in values[i] if v))[:3],
                "blank": file["row_count"] - filled[i],
                "issues": issues[i],
            }
            for i, name in enumerate(names)
        ],
        "matches": matches,
        "suggested": matching.suggest(names, kinds),
        "fixes": fixes,
    }


def match(file_id, matches):
    """Saves which column is which, then reads the dates and amounts."""
    matches = {field: i for field, i in matches.items() if i is not None}
    missing = [field for field in matching.REQUIRED if field not in matches]
    if missing:
        raise FileProblem(f"Choose a column for the {' and the '.join(missing)}.")
    if len(set(matches.values())) < len(matches):
        raise FileProblem("Each column can be used only once.")

    with connect() as db:
        file = find(db, file_id)
        if not all(0 <= i < len(json.loads(file["columns"])) for i in matches.values()):
            raise FileProblem("That column isn’t in this file.")
        # A fix belongs to a field, so it means nothing once the field is another column.
        if file["matches"] and json.loads(file["matches"]) != matches:
            _forget_fixes(db, file_id)
        updates = []
        for row in db.execute("SELECT id, cells FROM ledger_rows WHERE file_id = ?", (file_id,)):
            cells = json.loads(row["cells"])
            values, problems = matching.read_row(cells, matches)
            updates.append({**values, "problems": json.dumps(problems), "id": row["id"]})
        db.executemany(
            """
            UPDATE ledger_rows
            SET date = :date, account = :account, amount = :amount,
                segment = :segment, region = :region, problems = :problems
            WHERE id = :id
            """,
            updates,
        )
        db.execute(
            "UPDATE files SET matches = ?, dates_read = 1 WHERE id = ?", (json.dumps(matches), file_id)
        )
    return get(file_id)


def read_older_dates():
    """Reads the dates in files that were matched before DataLens could read them. Fixes stay."""
    with connect() as db:
        files = db.execute("SELECT id, matches FROM files WHERE matches IS NOT NULL AND dates_read = 0").fetchall()
    for file in files:
        match(file["id"], json.loads(file["matches"]))


def open_file(file_id):
    with connect() as db:
        _make_current(db, find(db, file_id))


def delete(file_id):
    with connect() as db:
        file = find(db, file_id)
        _forget_fixes(db, file_id)
        db.execute("DELETE FROM ledger_rows WHERE file_id = ?", (file_id,))
        db.execute("DELETE FROM account_lines WHERE file_id = ?", (file_id,))
        db.execute("DELETE FROM files WHERE id = ?", (file_id,))
        if file["is_current"]:
            db.execute(
                "UPDATE files SET is_current = 1 WHERE id = (SELECT MAX(id) FROM files WHERE user_id = ?)",
                (file["user_id"],),
            )
    _original(file).unlink(missing_ok=True)


def _plain(text):
    return text.lower().replace(",", "").replace("₹", "").replace(" ", "")


def _contains(cells, iso_date, words):
    """Finds "1250000" when the cell says "₹12,50,000", and the other way round."""
    cells = json.loads(cells)
    if iso_date:
        year, month, day = iso_date.split("-")
        cells.append(f"{day}-{month}-{year}")
    return any(words in _plain(cell) for cell in cells)


def rows(file_id, page=1, search="", sort=None, descending=False, only_problems=False):
    """One page of rows, after searching and sorting."""
    with connect() as db:
        file = find(db, file_id)
        db.create_function("contains", 3, _contains, deterministic=True)
        db.create_function("as_number", 1, matching.to_amount, deterministic=True)

        where, values = "file_id = :file", {"file": file_id}
        if _plain(search):
            where += " AND contains(cells, date, :search)"
            values["search"] = _plain(search)
        if only_problems:
            where += " AND problems <> '[]'"

        order = "id"
        if sort is not None and 0 <= sort < len(json.loads(file["columns"])):
            matches = json.loads(file["matches"] or "{}")
            values["cell"] = f"$[{sort}]"
            cell = "json_extract(cells, :cell)"
            way = "DESC" if descending else "ASC"
            # Cells with nothing in them always come last.
            order = f"{cell} = '', "
            if matches.get("date") == sort:
                order += f"date IS NULL, date {way}, "
            order += f"as_number({cell}) IS NULL, as_number({cell}) {way}, {cell} COLLATE NOCASE {way}, id"

        total = db.execute(f"SELECT COUNT(*) FROM ledger_rows WHERE {where}", values).fetchone()[0]
        pages = max(1, -(-total // PAGE_SIZE))
        page = min(max(page, 1), pages)
        found = db.execute(
            f"""
            SELECT id, row_number, cells, date, amount, problems FROM ledger_rows
            WHERE {where} ORDER BY {order} LIMIT {PAGE_SIZE} OFFSET {(page - 1) * PAGE_SIZE}
            """,
            values,
        ).fetchall()
    return {
        "total": total,
        "page": page,
        "pages": pages,
        "rows": [
            {**dict(row), "cells": json.loads(row["cells"]), "problems": json.loads(row["problems"])}
            for row in found
        ],
    }
