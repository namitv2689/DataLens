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
