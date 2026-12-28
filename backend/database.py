"""SQLite storage. The database is a single file, created on first start."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DEFAULT_PATH = Path(__file__).parent / "datalens.db"


@contextmanager
def connect():
    """Open the database, commit if all went well, and always close it."""
    connection = sqlite3.connect(os.environ.get("DATALENS_DB", DEFAULT_PATH))
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def create_tables():
    with connect() as db:
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS test_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            )
            """
        )
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                size INTEGER NOT NULL,
                uploaded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                sheets TEXT NOT NULL,                 -- a JSON list, empty for a CSV file
                sheet TEXT,                           -- the chosen sheet
                header_row INTEGER,
                columns TEXT NOT NULL DEFAULT '[]',   -- a JSON list of names
                row_count INTEGER NOT NULL DEFAULT 0,
                matches TEXT,                         -- JSON, such as {"date": 0, "amount": 4}
                dates_read INTEGER NOT NULL DEFAULT 0,
                is_current INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        # "cells" holds the row exactly as it is in the file. The named columns hold what
        # DataLens read from it, once the person has matched the columns.
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS ledger_rows (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_id INTEGER NOT NULL REFERENCES files (id),
                row_number INTEGER NOT NULL,
                cells TEXT NOT NULL,
                date TEXT,
                account TEXT,
                amount REAL,
                segment TEXT,
                region TEXT,
                problems TEXT NOT NULL DEFAULT '[]'   -- a JSON list of column positions
            )
            """
        )
        db.execute("CREATE INDEX IF NOT EXISTS rows_of_file ON ledger_rows (file_id)")
        # Each decision on the Data quality screen, and every cell it applies to. ledger_rows
        # is never changed by a decision, so undoing one only fills in "undone_at".
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS fixes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_id INTEGER NOT NULL REFERENCES files (id),
                problem TEXT NOT NULL,                -- such as "missing"
                action TEXT NOT NULL,                 -- "correct", "convert", "leave_out" or "keep"
                made_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                undone_at TEXT
            )
            """
        )
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS fixed_cells (
                fix_id INTEGER NOT NULL REFERENCES fixes (id),
                row_id INTEGER NOT NULL REFERENCES ledger_rows (id),
                field TEXT,                           -- NULL when the fix is about the whole row
                old_value TEXT,
                new_value TEXT
            )
            """
        )
        db.execute("CREATE INDEX IF NOT EXISTS cells_of_fix ON fixed_cells (fix_id)")


def add_test_record(note):
    with connect() as db:
        row = db.execute(
            "INSERT INTO test_records (note) VALUES (?) RETURNING id, note, created_at",
            (note,),
        ).fetchone()
        return dict(row)


def list_test_records():
    with connect() as db:
        rows = db.execute(
            "SELECT id, note, created_at FROM test_records ORDER BY id DESC LIMIT 20"
        ).fetchall()
        return [dict(row) for row in rows]
