"""SQLite storage. The database is a single file, created on first start."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DEFAULT_PATH = Path(__file__).parent / "datalens.db"


@contextmanager
def connect():
    """Open the database, commit if all went well, and always close it."""
    connection = sqlite3.connect(os.environ.get("DATALENS_DB") or DEFAULT_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def _add_column(db, table, column, kind):
    """Adds a column to a table made by an earlier version of DataLens."""
    if column not in [row["name"] for row in db.execute(f"PRAGMA table_info({table})")]:
        db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {kind}")


def create_tables():
    with connect() as db:
        # Several people may use DataLens at once, and this lets them read while one of them saves.
        db.execute("PRAGMA journal_mode = WAL")
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password TEXT NOT NULL,               -- scrambled by users.py, never the password itself
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            )
            """
        )
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,               -- scrambled too
                user_id INTEGER NOT NULL REFERENCES users (id),
                ends_at TEXT NOT NULL
            )
            """
        )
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
        # Which line of the profit and loss statement each account belongs to, where the
        # person has chosen one. accounts.py suggests a line for the rest.
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS account_lines (
                file_id INTEGER NOT NULL REFERENCES files (id),
                account TEXT NOT NULL,
                line TEXT NOT NULL,
                PRIMARY KEY (file_id, account)
            )
            """
        )
        # The student area. "details" is JSON in the form that student.py checks before saving.
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS student_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users (id),
                kind TEXT NOT NULL,                   -- such as "expense" or "sale"
                details TEXT NOT NULL
            )
            """
        )
        db.execute("CREATE INDEX IF NOT EXISTS entries_of_student ON student_entries (user_id, kind)")
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS student_settings (
                user_id INTEGER PRIMARY KEY REFERENCES users (id),
                details TEXT NOT NULL
            )
            """
        )
        # NULL until the first account is made, which then takes over the files already here.
        _add_column(db, "files", "user_id", "INTEGER REFERENCES users (id)")
        _add_column(db, "test_records", "user_id", "INTEGER REFERENCES users (id)")


def add_test_record(user_id, note):
    with connect() as db:
        row = db.execute(
            "INSERT INTO test_records (user_id, note) VALUES (?, ?) RETURNING id, note, created_at",
            (user_id, note),
        ).fetchone()
        return dict(row)


def list_test_records(user_id):
    with connect() as db:
        rows = db.execute(
            "SELECT id, note, created_at FROM test_records WHERE user_id = ? ORDER BY id DESC LIMIT 20",
            (user_id,),
        ).fetchall()
        return [dict(row) for row in rows]
