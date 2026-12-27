# DataLens

An interactive data analytics platform: upload a CSV or Excel file and turn it into clean data, charts and reports.

**Status:** Phase 1 (foundation). The app runs, and the frontend, backend and database are connected. File upload arrives in Phase 3.

| Folder | What it is |
| --- | --- |
| `frontend/` | The pages people see, in React with Vite |
| `backend/` | The calculations and storage, in Python with FastAPI and SQLite |

## Run it on Windows

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) (LTS) and [Python](https://www.python.org/downloads/) installed.

Run the commands **one at a time**: paste one line, press Enter, and wait for it to finish before the next.

### First time only

Open Command Prompt and download the code:

1. `git clone https://github.com/namitv2689/datalens.git`
2. `cd datalens`

Install the backend:

3. `cd backend`
4. `py -m venv .venv`
5. `.venv\Scripts\python -m pip install -r requirements.txt`

Install the frontend:

6. `cd ..\frontend`
7. `npm install`

### Every time

The app needs two Command Prompt windows, and both stay open while you use it.

**Window 1, the backend:**

1. `cd %USERPROFILE%\datalens\backend`
2. `.venv\Scripts\python -m uvicorn main:app --reload`

**Window 2, the frontend:**

1. `cd %USERPROFILE%\datalens\frontend`
2. `npm run dev`

Open http://localhost:5173. You should see "DataLens is running". Press Ctrl+C in each window to stop.

These paths assume you downloaded the code into your user folder, which is where Command Prompt opens.

## Run it on Mac or Linux

Use `python3` instead of `py`, `.venv/bin/python` instead of `.venv\Scripts\python`, and `/` in paths.

## Checks

- Backend tests, from `backend`: `.venv\Scripts\python -m pytest`
- Frontend checks, from `frontend`: `npm run lint` and `npm run build`

The database is the file `backend/datalens.db`. It is created on first start and is not uploaded to GitHub.
