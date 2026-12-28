"""The DataLens backend. Every address starts with /api."""

from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, StringConstraints

import database
import ledgers
import quality
from reader import LARGEST_FILE, FileProblem


@asynccontextmanager
async def lifespan(app):
    database.create_tables()
    yield


app = FastAPI(title="DataLens", lifespan=lifespan)


class NewTestRecord(BaseModel):
    note: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]


@app.get("/api/health")
def health():
    return {"message": "DataLens is running"}


@app.get("/api/test-records")
def list_test_records():
    return database.list_test_records()


@app.post("/api/test-records", status_code=201)
def add_test_record(record: NewTestRecord):
    return database.add_test_record(record.note)


@app.exception_handler(FileProblem)
def file_problem(request, problem):
    return JSONResponse({"detail": str(problem)}, status_code=422)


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
def list_files():
    return ledgers.list_all()


@app.post("/api/files", status_code=201)
def upload_file(file: UploadFile):
    # One byte more than the limit is enough to know that a file is too large.
    return ledgers.add(file.filename, file.file.read(LARGEST_FILE + 1))


@app.get("/api/files/{file_id}")
def get_file(file_id: int):
    return ledgers.get(file_id)


@app.delete("/api/files/{file_id}", status_code=204)
def delete_file(file_id: int):
    ledgers.delete(file_id)


@app.put("/api/files/{file_id}/current", status_code=204)
def open_file(file_id: int):
    ledgers.open_file(file_id)


@app.put("/api/files/{file_id}/sheet")
def choose_sheet(file_id: int, choice: SheetChoice):
    return ledgers.choose_sheet(file_id, choice.sheet)


@app.put("/api/files/{file_id}/matches")
def match_columns(file_id: int, matches: Matches):
    return ledgers.match(file_id, matches.model_dump())


@app.get("/api/files/{file_id}/rows")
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


@app.get("/api/files/{file_id}/quality")
def get_quality(file_id: int):
    return quality.overview(file_id)


@app.get("/api/files/{file_id}/quality/{problem}")
def list_problem_cells(file_id: int, problem: str, page: int = 1):
    return quality.cells_with(file_id, problem, page)


@app.post("/api/files/{file_id}/fixes", status_code=201)
def add_fix(file_id: int, fix: NewFix):
    cells = None if fix.cells is None else [(cell.row, cell.field) for cell in fix.cells]
    return quality.fix(file_id, fix.problem, fix.action, cells, fix.value)


@app.put("/api/files/{file_id}/fixes/{fix_id}/undo")
def undo_fix(file_id: int, fix_id: int):
    return quality.undo(file_id, fix_id)
