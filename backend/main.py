"""The DataLens backend. Every address starts with /api."""

from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI
from pydantic import BaseModel, StringConstraints

import database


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
