"""Shared by every test file."""

import pytest
from fastapi.testclient import TestClient

import matching
from main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATALENS_DB", str(tmp_path / "test.db"))
    with TestClient(app) as client:
        yield client


@pytest.fixture
def date_reader(monkeypatch):
    """Stands in for read_date, whether or not it is written yet."""

    def read(text):
        day, month, year = text.split("-")
        return f"{year}-{month}-{day}"

    monkeypatch.setattr(matching, "read_date", read)


@pytest.fixture
def no_date_reader(monkeypatch):
    def read(text):
        raise NotImplementedError

    monkeypatch.setattr(matching, "read_date", read)
