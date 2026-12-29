"""The DataLens backend. Every address starts with /api.

Settings, all optional, are read from the environment:
DATALENS_DB        where the database file is kept, with the uploaded files beside it
DATALENS_SIGNUP    "off" stops new accounts once the first one exists
ANTHROPIC_API_KEY  switches on summaries written by AI
"""

import datetime
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, StringConstraints

import accounts
import ai
import database
import exports
import figures
import ledgers
import observations
import quality
import questions
import statements
import student
import student_exports
import users
from reader import LARGEST_FILE, FileProblem

COOKIE = "datalens_session"
PAGES = Path(__file__).parent.parent / "frontend" / "dist"  # made by "npm run build"


@asynccontextmanager
async def lifespan(app):
    database.create_tables()
    ledgers.read_older_dates()
    yield


# The pages that describe the API would be public, so they are off.
app = FastAPI(title="DataLens", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def protect(request, call_next):
    """Tells the browser to keep these pages and figures to itself."""
    # A request that changes something must come from DataLens itself, not from another website.
    if request.method not in ("GET", "HEAD") and request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
        return JSONResponse({"detail": "That request came from another website."}, status_code=403)
    # The size is checked before the file is received, so a huge one can't fill the disk.
    size = request.headers.get("content-length", "0")
    if not size.isdigit() or int(size) > LARGEST_FILE + 100_000 or "chunked" in request.headers.get("transfer-encoding", ""):
        return JSONResponse({"detail": "This file is larger than 10 MB. Choose a smaller file, or split it by year."}, status_code=413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; "
        "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    )
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


def signed_in(datalens_session: Annotated[str | None, Cookie()] = None):
    return users.who(datalens_session)


User = Annotated[dict, Depends(signed_in)]


def own_file(request: Request, user: User):
    """Somebody else's file looks exactly like one that doesn't exist."""
    if not users.owns(user, request.path_params["file_id"]):
        raise ledgers.NotFound


# Every address below /api/files/{file_id} checks that the file belongs to the person.
file_routes = APIRouter(prefix="/api/files/{file_id}", dependencies=[Depends(own_file)])


class NewTestRecord(BaseModel):
    note: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]


@app.get("/api/health")
def health():
    return {"message": "DataLens is running"}


@app.get("/api/test-records")
def list_test_records(user: User):
    return database.list_test_records(user["id"])


@app.post("/api/test-records", status_code=201)
def add_test_record(record: NewTestRecord, user: User):
    return database.add_test_record(user["id"], record.note)


# ---- Accounts ----


class Credentials(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class PasswordChange(BaseModel):
    old: Annotated[str, StringConstraints(max_length=200)]
    new: Annotated[str, StringConstraints(max_length=200)]


class Goodbye(BaseModel):
    password: Annotated[str, StringConstraints(max_length=200)]


def _remember(request, response, token):
    # Scripts can't read the cookie, other sites can't send it, and online it needs https.
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        COOKIE, token, max_age=users.DAYS_SIGNED_IN * 86400, httponly=True, samesite="lax", secure=secure
    )


def _session(user):
    return {"user": user and user["name"], "signup": users.signup_is_open(), "ai": ai.is_on()}


@app.get("/api/session")
def get_session(datalens_session: Annotated[str | None, Cookie()] = None):
    try:
        return _session(users.who(datalens_session))
    except users.SignedOut:
        return _session(None)


@app.post("/api/session", status_code=201)
def sign_in(who: Credentials, request: Request, response: Response):
    token = users.sign_in(who.name, who.password)
    _remember(request, response, token)
    return _session(users.who(token))


@app.delete("/api/session", status_code=204)
def sign_out(response: Response, datalens_session: Annotated[str | None, Cookie()] = None):
    if datalens_session:
        users.sign_out(datalens_session)
    response.delete_cookie(COOKIE)


@app.post("/api/account", status_code=201)
def sign_up(who: Credentials, request: Request, response: Response):
    token = users.sign_up(who.name, who.password)
    _remember(request, response, token)
    return _session(users.who(token))


@app.put("/api/account/password", status_code=204)
def change_password(change: PasswordChange, user: User, request: Request, response: Response):
    _remember(request, response, users.change_password(user, change.old, change.new))


@app.post("/api/account/delete", status_code=204)
def delete_account(goodbye: Goodbye, user: User, response: Response):
    users.delete_account(user, goodbye.password)
    response.delete_cookie(COOKIE)


@app.exception_handler(users.SignedOut)
def signed_out(request, problem):
    return JSONResponse({"detail": "Sign in to continue."}, status_code=401)


@app.exception_handler(FileProblem)
def file_problem(request, problem):
    return JSONResponse({"detail": str(problem)}, status_code=422)


@app.exception_handler(student.NotThere)
def entry_not_found(request, problem):
    return JSONResponse({"detail": "This entry is no longer in DataLens."}, status_code=404)


@app.exception_handler(ledgers.NotFound)
def not_found(request, problem):
    return JSONResponse({"detail": "This file is no longer in DataLens."}, status_code=404)


class SheetChoice(BaseModel):
    sheet: str


class Matches(BaseModel):
    """The position of the column that holds each field. The first column is 0."""

    date: int | None = None
    account: int | None = None
    amount: int | None = None
    segment: int | None = None
    region: int | None = None


@app.get("/api/files")
def list_files(user: User):
    return ledgers.list_all(user["id"])


@app.post("/api/files", status_code=201)
def upload_file(file: UploadFile, user: User):
    # One byte more than the limit is enough to know that a file is too large.
    return ledgers.add(user["id"], file.filename, file.file.read(LARGEST_FILE + 1))


@file_routes.get("")
def get_file(file_id: int):
    return ledgers.get(file_id)


@file_routes.delete("", status_code=204)
def delete_file(file_id: int):
    ledgers.delete(file_id)


@file_routes.put("/current", status_code=204)
def open_file(file_id: int):
    ledgers.open_file(file_id)


@file_routes.put("/sheet")
def choose_sheet(file_id: int, choice: SheetChoice):
    return ledgers.choose_sheet(file_id, choice.sheet)


@file_routes.put("/matches")
def match_columns(file_id: int, matches: Matches):
    return ledgers.match(file_id, matches.model_dump())


@file_routes.get("/rows")
def list_rows(
    file_id: int,
    page: int = 1,
    search: str = "",
    sort: int | None = None,
    descending: bool = False,
    only_problems: bool = False,
):
    return ledgers.rows(file_id, page, search, sort, descending, only_problems)


class Cell(BaseModel):
    row: int
    field: str | None = None


class NewFix(BaseModel):
    problem: str
    action: str
    cells: list[Cell] | None = None  # None means every cell that has this problem
    value: str | None = None  # the correct value, for the action "correct"


@file_routes.get("/quality")
def get_quality(file_id: int):
    return quality.overview(file_id)


@file_routes.get("/quality/{problem}")
def list_problem_cells(file_id: int, problem: str, page: int = 1):
    return quality.cells_with(file_id, problem, page)


@file_routes.post("/fixes", status_code=201)
def add_fix(file_id: int, fix: NewFix):
    cells = None if fix.cells is None else [(cell.row, cell.field) for cell in fix.cells]
    return quality.fix(file_id, fix.problem, fix.action, cells, fix.value)


@file_routes.put("/fixes/{fix_id}/undo")
def undo_fix(file_id: int, fix_id: int):
    return quality.undo(file_id, fix_id)


# ---- Figures ----


@file_routes.get("/accounts")
def list_accounts(file_id: int):
    return {"accounts": accounts.list_accounts(file_id), "lines": accounts.LINES}


@file_routes.put("/accounts")
def choose_lines(file_id: int, lines: dict[str, str]):
    return {"accounts": accounts.choose_lines(file_id, lines), "lines": accounts.LINES}


def scope_of(
    file_id: int,
    start: int | None = Query(None, ge=1900 * 12, le=2101 * 12),
    months: int | None = Query(None, ge=1, le=120),
    segment: str | None = None,
    region: str | None = None,
):
    """The part of the ledger a person is looking at. Everything is the default."""
    return figures.Scope(figures.load(file_id), start, months, segment, region)


Scope = Annotated[figures.Scope, Depends(scope_of)]


@file_routes.get("/ledger")
def get_basics(file_id: int):
    return figures.basics(file_id)


@file_routes.get("/figures")
def get_figures(scope: Scope):
    return {**figures.view(scope), "observations": observations.observe(scope), "basis": exports.basis(scope)}


@file_routes.get("/explain/{figure}")
def explain_figure(scope: Scope, figure: str, page: int = 1):
    return figures.explain(scope, figure, page)


@file_routes.get("/compare")
def get_comparison(file_id: int, by: Literal["segment", "region", "quarter"] = "segment", year: int | None = None):
    return figures.compare(file_id, by, year)


@file_routes.get("/statistics")
def get_statistics(file_id: int, segment: str | None = None, region: str | None = None):
    found = figures.statistics(file_id, segment, region)
    return {**found, "interpretation": observations.interpret(found)}


class Question(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


@file_routes.post("/questions")
def ask(scope: Scope, asked: Question):
    return questions.answer(scope, asked.question)


@file_routes.post("/ai-summary")
def write_summary(scope: Scope):
    return {"text": ai.summarise(scope)}


@file_routes.get("/export/{kind}")
def export(scope: Scope, kind: Literal["csv", "excel"]):
    name = f"DataLens {scope.name}".replace(" ", "-")
    if kind == "csv":
        content, media, name = exports.as_csv(scope), "text/csv; charset=utf-8", f"{name}.csv"
    else:
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        content, name = exports.as_excel(scope), f"{name}.xlsx"
    return Response(content, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}"'})


app.include_router(file_routes)


# ---- The student area. Every change answers with all the figures again. ----


Month = Annotated[str | None, Query(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")]


@app.get("/api/student")
def get_student(user: User):
    return student.view(user["id"])


@app.put("/api/student/settings")
def change_student_settings(changes: dict, user: User):
    return student.change_settings(user["id"], changes)


@app.post("/api/student/entries/{kind}", status_code=201)
def add_student_entry(kind: str, entry: dict, user: User):
    return student.add(user["id"], kind, entry)


@app.put("/api/student/entries/{kind}/{entry_id}")
def change_student_entry(kind: str, entry_id: int, entry: dict, user: User):
    return student.edit(user["id"], kind, entry_id, entry)


@app.delete("/api/student/entries/{kind}/{entry_id}")
def remove_student_entry(kind: str, entry_id: int, user: User):
    return student.remove(user["id"], kind, entry_id)


class Done(BaseModel):
    amount: float | None = None  # when it differs from what was planned
    date: datetime.date | None = None


@app.post("/api/student/entries/{kind}/{entry_id}/done")
def finish_student_entry(kind: str, entry_id: int, how: Done, user: User):
    return student.done(user["id"], kind, entry_id, how.amount, how.date and how.date.isoformat())


class Quick(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    category: str | None = None
    shared_with: list[int] = []
    date: datetime.date | None = None


@app.post("/api/student/quick", status_code=201)
def add_quick_expense(quick: Quick, user: User):
    day = quick.date and quick.date.isoformat()
    return student.quick(user["id"], quick.text, quick.category, quick.shared_with, day)


class Move(BaseModel):
    amount: Annotated[float, Field(allow_inf_nan=False)]  # less than 0 brings money back
    need: Annotated[float, Field(ge=0, allow_inf_nan=False)] = 0


@app.post("/api/student/move", status_code=201)
def move_money(move: Move, user: User):
    return student.move(user["id"], move.amount, move.need)


@app.post("/api/student/statement")
def read_statement(file: UploadFile, user: User):
    """Only reads the file. The student then chooses which payments to add."""
    found = statements.read(file.filename or "", file.file.read(LARGEST_FILE + 1))
    return {**found, "payments": student.check_statement(user["id"], found["payments"])}


class Payments(BaseModel):
    payments: Annotated[list[dict], Field(min_length=1, max_length=statements.MOST_PAYMENTS)]


@app.post("/api/student/statement/add", status_code=201)
def add_payments(chosen: Payments, user: User):
    return student.add_statement(user["id"], chosen.payments)


@app.get("/api/student/review")
def get_review(user: User, month: Month = None):
    return student.review(user["id"], month)


@app.get("/api/student/review/excel")
def export_review(user: User, month: Month = None):
    found = student.review(user["id"], month)
    name = f"DataLens-month-review-{found['month']}.xlsx"
    media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    content = student_exports.as_excel(found)
    return Response(content, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---- The pages, once "npm run build" has made them ----


@app.get("/{path:path}")
def page(path: str):
    """Gives out a built file, or the app itself for an address such as /overview."""
    if path == "api" or path.startswith("api/") or not (PAGES / "index.html").is_file():
        raise HTTPException(404)
    file = (PAGES / path).resolve()
    if path and file.is_relative_to(PAGES.resolve()) and file.is_file():
        return FileResponse(file)
    return FileResponse(PAGES / "index.html", headers={"Cache-Control": "no-cache"})
