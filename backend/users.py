"""Accounts: signing up, signing in and staying signed in.

Forgotten password: run "python users.py NAME" in this folder and type a new one.
"""

import hashlib
import hmac
import os
import secrets
import sys
import time
from getpass import getpass

import ledgers
from database import connect, create_tables
from reader import FileProblem

SHORTEST_PASSWORD = 10
DAYS_SIGNED_IN = 30
MOST_TRIES = 8  # wrong passwords for one name before a wait
WAIT = 15 * 60  # seconds

_wrong = {}  # {name: times of recent wrong passwords}


class SignedOut(Exception):
    pass


def _scramble(password, salt):
    # scrypt is slow on purpose, so that a stolen database can't be guessed through quickly.
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=2**26).hex()


def _protect(password):
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scramble(password, salt)}"


def _matches(password, protected):
    salt, scrambled = protected.split("$")
    return hmac.compare_digest(_scramble(password, bytes.fromhex(salt)), scrambled)


NOBODY = _protect(secrets.token_hex())  # so that an unknown name takes as long as a wrong password


def signup_is_open():
    """New accounts can be switched off with DATALENS_SIGNUP=off. The first one always works."""
    if os.environ.get("DATALENS_SIGNUP", "on").lower() != "off":
        return True
    with connect() as db:
        return db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0


def _check_new_password(password):
    if len(password) < SHORTEST_PASSWORD:
        raise FileProblem(f"Use a password of at least {SHORTEST_PASSWORD} characters.")


def sign_up(name, password):
    if not signup_is_open():
        raise FileProblem("New accounts are switched off on this site.")
    _check_new_password(password)
    protected = _protect(password)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM users WHERE name = ?", (name,)).fetchone():
            raise FileProblem("That name is taken. Choose another, or sign in.")
        first = db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        user_id = db.execute("INSERT INTO users (name, password) VALUES (?, ?)", (name, protected)).lastrowid
        if first:  # files imported before DataLens had accounts
            db.execute("UPDATE files SET user_id = ? WHERE user_id IS NULL", (user_id,))
            db.execute("UPDATE test_records SET user_id = ? WHERE user_id IS NULL", (user_id,))
    return _start_session(user_id)


def _check_password(name, password):
    """Returns the user, or raises FileProblem. Too many wrong tries lead to a wait."""
    key, now = name.lower(), time.monotonic()
    recent = [tried for tried in _wrong.get(key, []) if now - tried < WAIT]
    if len(recent) >= MOST_TRIES:
        raise FileProblem("Too many wrong passwords. Wait 15 minutes, then try again.")
    with connect() as db:
        user = db.execute("SELECT * FROM users WHERE name = ?", (name,)).fetchone()
    if not _matches(password, user["password"] if user else NOBODY) or user is None:
        if len(_wrong) > 10_000:
            _wrong.clear()
        _wrong[key] = [*recent, now]
        raise FileProblem("That name and password don’t match an account.")
    _wrong.pop(key, None)
    return user


def sign_in(name, password):
    return _start_session(_check_password(name, password)["id"])


def _digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _start_session(user_id):
    token = secrets.token_urlsafe(32)
    with connect() as db:
        db.execute("DELETE FROM sessions WHERE ends_at < datetime('now')")
        db.execute(
            "INSERT INTO sessions (token, user_id, ends_at) VALUES (?, ?, datetime('now', ?))",
            (_digest(token), user_id, f"+{DAYS_SIGNED_IN} days"),
        )
    return token


def who(token):
    """The signed-in user, or SignedOut."""
    if token:
        with connect() as db:
            user = db.execute(
                """
                SELECT users.id, users.name FROM sessions JOIN users ON users.id = user_id
                WHERE token = ? AND ends_at > datetime('now')
                """,
                (_digest(token),),
            ).fetchone()
        if user:
            return dict(user)
    raise SignedOut


def sign_out(token):
    with connect() as db:
        db.execute("DELETE FROM sessions WHERE token = ?", (_digest(token),))


def change_password(user, old, new):
    """Also signs the person out everywhere. Returns a new session."""
    _check_password(user["name"], old)
    _check_new_password(new)
    _set_password(user["id"], new)
    return _start_session(user["id"])


def _set_password(user_id, password):
    with connect() as db:
        db.execute("UPDATE users SET password = ? WHERE id = ?", (_protect(password), user_id))
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def delete_account(user, password):
    """Deletes the account with every file, record, fix and student entry that belongs to it."""
    _check_password(user["name"], password)
    for file in ledgers.list_all(user["id"]):
        ledgers.delete(file["id"])
    with connect() as db:
        db.execute("DELETE FROM test_records WHERE user_id = ?", (user["id"],))
        db.execute("DELETE FROM student_entries WHERE user_id = ?", (user["id"],))
        db.execute("DELETE FROM student_settings WHERE user_id = ?", (user["id"],))
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
        db.execute("DELETE FROM users WHERE id = ?", (user["id"],))


def owns(user, file_id):
    with connect() as db:
        return db.execute(
            "SELECT 1 FROM files WHERE id = ? AND user_id = ?", (file_id, user["id"])
        ).fetchone() is not None


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Write the account's name after the command, such as: python users.py Asha")
    create_tables()
    with connect() as db:
        found = db.execute("SELECT id FROM users WHERE name = ?", (sys.argv[1],)).fetchone()
    if not found:
        sys.exit("There is no account with that name.")
    chosen = getpass("New password (it stays hidden as you type): ")
    if len(chosen) < SHORTEST_PASSWORD:
        sys.exit(f"Use at least {SHORTEST_PASSWORD} characters.")
    _set_password(found["id"], chosen)
    print("The password is changed.")
