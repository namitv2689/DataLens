# DataLens

An interactive data analytics platform: upload a CSV or Excel file and turn it into clean data, charts and reports.

**Status:** Phase 4 (clean the data). On **Data import** you can upload a CSV or Excel ledger, match its columns and look through its records. **Data quality** then finds problems in it, and you choose how to treat each one. Every choice is recorded and can be undone. The other screens stay empty until the figures are calculated.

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

Open http://localhost:5173. You should see the welcome page. To check that the backend and database are connected, open **System check** at the bottom of any page. Press Ctrl+C in each window to stop.

These paths assume you downloaded the code into your user folder, which is where Command Prompt opens.

### Get the latest version

Stop both windows with Ctrl+C. In the `datalens` folder, run `git pull`. Then start both windows again as above.

If the app then says that something is missing, install again: step 5 above for the backend, step 7 for the frontend.

## Where things are

| To change | Open |
| --- | --- |
| A colour, font or corner, everywhere at once | `frontend/src/styles/theme.css` |
| The shape or spacing of a part | `frontend/src/styles/site.css` |
| One screen | its file in `frontend/src/screens/` |
| A part used on several screens, such as the calendar | its file in `frontend/src/parts/` |
| The menu and web addresses | `frontend/src/screens.js` and `frontend/src/App.jsx` |
| How numbers and periods are written | `frontend/src/lib/` |
| How an amount such as ₹12,50,000 is read | `backend/amounts.py` |
| How a date such as 27-12-2026 is read | `backend/dates.py` (to be written) |
| How a column's type is guessed | `backend/column_types.py` (to be written) |
| How missing values, duplicates and unusual amounts are found | `backend/data_checks.py` |
| How problems are treated, recorded and undone | `backend/quality.py` |
| How a file is opened and its header found | `backend/reader.py` |
| How files and records are saved | `backend/ledgers.py` and `backend/database.py` |

`samples/` has two made-up ledgers to try: a tidy CSV file, and a messy Excel file with two sheets.

## Run it on Mac or Linux

Use `python3` instead of `py`, `.venv/bin/python` instead of `.venv\Scripts\python`, and `/` in paths.

## Checks

- Backend tests, from `backend`: `.venv\Scripts\python -m pytest`
- Frontend checks, from `frontend`: `npm test`, `npm run lint` and `npm run build`

The database is the file `backend/datalens.db`, and the original ledgers are kept in `backend/uploads/`. Both are created when needed and are not uploaded to GitHub.
