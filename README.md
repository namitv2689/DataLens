# DataLens

An interactive data analytics platform: upload a CSV or Excel file and turn it into clean data, charts and reports.

**Status:** every screen works on your own computer. Putting it online is the next step.

- **Data import** reads a CSV or Excel ledger, matches its columns and sorts its accounts into revenue and costs.
- **Data quality** finds duplicates, gaps and odd values. You choose how to treat each one, and can undo it.
- **Overview**, **Profit and loss**, **Compare** and **Statistics** calculate and chart the figures.
- **Explain this figure** shows the formula, the data fixes and the ledger entries behind any number.
- **Report** prepares a management report as a PDF, an Excel file or a CSV file.
- **The student area** opens from “I’m a student” on the home page. It has its own menu and keeps each student's entries in their account.

A figure that the ledger can't support is shown as “Not available”, with the reason. Nothing is estimated.

| Folder | What it is |
| --- | --- |
| `frontend/` | The pages people see, in React with Vite |
| `backend/` | The calculations and storage, in Python with FastAPI and SQLite |

## The student area

A student first enters the money they have now. Every list starts empty, and every figure comes from what they enter.

- **Day by day** (or **Two pockets** with a startup) shows whether the money lasts until the next money that is certain, and the most that can safely move to a startup.
- **Monthly money** has quick entry (“chai 20”), limits, expected money, bills, subscriptions, costs split with friends, money owed, term costs, emergency money, fees and loans. A bank or UPI statement can be uploaded as a CSV or Excel file.
- **My startup** first asks whether the student has a startup. “No” removes it from the menu, and **Student settings** at the bottom of the page brings it back. Hiding it never deletes anything. It has products, stock, sales, customer bills, costs, profit, cash, a price test, money put in, and pointers on rules and funding.
- **Month review** is one page for each month, as a PDF or an Excel file.

How some figures are counted:

- Money that is expected, or owed by a friend or customer, counts only once it has arrived.
- A term cost due before the next certain money is set aside in full. For a later one, only what is saved for it is.
- Without any certain money listed, the days are counted to the end of the month.
- A monthly startup cost is taken from the startup's cash on its day of each month.
- “Today” is the date in India.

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

Open http://localhost:5173 and press **Create an account**. The first account also takes over any files that were uploaded before accounts existed. To check that the backend and database are connected, open **System check** at the bottom of any page. Press Ctrl+C in each window to stop.

To see every screen filled in, upload `samples/two-year-ledger.csv` on **Data import** and select **Confirm columns**.

For a PDF, select **Export PDF** on **Report**, then **Save as PDF** in the browser's print window.

These paths assume you downloaded the code into your user folder, which is where Command Prompt opens.

### Get the latest version

Stop both windows with Ctrl+C. Then, in the `datalens` folder:

1. `git pull`
2. `cd backend`
3. `.venv\Scripts\python -m pip install -r requirements.txt`
4. `cd ..\frontend`
5. `npm install`

Start both windows again as above.

### Forgotten password

In the `backend` folder, run `.venv\Scripts\python users.py "Your name"` and type a new password.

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
| How a date such as 27-12-2026 is read | `backend/dates.py` |
| How a column's type is guessed | `backend/column_types.py` |
| How missing values, duplicates and unusual amounts are found | `backend/data_checks.py` |
| How problems are treated, recorded and undone | `backend/quality.py` |
| Which account belongs to which line, such as “Shop rent” to Rent | `backend/accounts.py` |
| How revenue, costs, profit, growth and ROI are calculated | `backend/figures.py` |
| What each figure means, and the formula shown for it | `frontend/src/lib/figures.js` |
| The observations | `backend/observations.py` |
| The answers in “Ask your ledger”, which use fixed rules and no AI | `backend/questions.py` |
| The summary written by AI | `backend/ai.py` |
| The Excel and CSV files | `backend/exports.py` |
| Accounts, passwords and sign-in | `backend/users.py` |
| The student area: what each entry holds and how it is checked | `backend/student.py` |
| The student area: how its figures are calculated | `backend/student_figures.py` |
| How a bank or UPI statement is read | `backend/statements.py` |
| The student screens and their forms | `frontend/src/screens/student/`, `frontend/src/parts/student/` and `frontend/src/lib/studentForms.js` |
| How a file is opened and its header found | `backend/reader.py` |
| How files and records are saved | `backend/ledgers.py` and `backend/database.py` |

`samples/` has three made-up ledgers to try: a tidy CSV file, a messy Excel file with two sheets, and a two-year CSV file that fills every screen.

## Run it on Mac or Linux

Use `python3` instead of `py`, `.venv/bin/python` instead of `.venv\Scripts\python`, and `/` in paths.

## Checks

- Backend tests, from `backend`: `.venv\Scripts\python -m pytest`
- Frontend checks, from `frontend`: `npm test`, `npm run lint` and `npm run build`

The database is the file `backend/datalens.db`, and the original ledgers are kept in `backend/uploads/`. Both are created when needed and are not uploaded to GitHub.

## Settings

All are optional. The backend reads them from its environment.

| Setting | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Adds a “Write a summary with AI” button beside the observations. It uses the Claude API, which is a paid service, and sends it the totals on the page, not the ledger entries. Everything else works without it. |
| `DATALENS_SIGNUP` | `off` stops new accounts once the first one exists. |
| `DATALENS_DB` | Where the database file is kept. The uploaded files are kept beside it. |

On your own computer, put them in a file named `backend/.env`, one on each line, such as `DATALENS_SIGNUP=off`. Then start the backend with `--env-file .env` at the end of its command. The file is not uploaded to GitHub, so keys stay private.

## Before you host it

- **One service is enough.** Run `npm run build` in `frontend`. The backend then serves the pages and the API together: `python -m uvicorn main:app --host 0.0.0.0 --port 8000`, from `backend`.
- **Use a host with a permanent disk**, and point `DATALENS_DB` to a file on it. Without one, accounts and ledgers disappear at every restart.
- **Run one process.** Do not add `--workers`. The database is a single file, and counts of wrong passwords are kept in that process.
- **Use https.** Most hosts provide it. The sign-in cookie is then sent only over https. If the host puts its own server in front, it must pass on the `X-Forwarded-Proto` header.
- **Create your own account first, then set `DATALENS_SIGNUP=off`** if nobody else should join.
- **Back up** the folder that holds the database.
