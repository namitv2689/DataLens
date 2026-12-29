"""Which line of the profit and loss statement each account in a ledger belongs to.

DataLens suggests a line from the account's name. The person can change it on Data import,
and an account it doesn't recognise is left out of the figures until they choose one.
"""

import re

from database import connect
from ledgers import find
from reader import FileProblem

COSTS = {
    "goods": "Cost of goods sold",
    "salaries": "Salaries",
    "marketing": "Marketing",
    "rent": "Rent and utilities",
    "logistics": "Logistics",
    "technology": "Technology",
    "other": "Other operating costs",
    "finance": "Finance cost",
    "tax": "Income tax",
}
RUNNING = ["salaries", "marketing", "rent", "logistics", "technology", "other"]
LINES = {
    "revenue": "Revenue",
    "returns": "Sales returns and discounts",  # taken off revenue
    **COSTS,
    "capital": "Invested capital",  # only for return on investment
    "none": "Leave out of the figures",
}

# Words that give an account away. The first line that fits is suggested, so the order matters:
# "Cost of sales" has to be found before "Sales". "other" is never suggested.
WORDS = [
    ("none", r"\b(gst|vat|tds|drawings?|deposits?|(opening|closing) (balance|stock)|loan (received|repaid))\b"),
    ("capital", r"\b(invested capital|capital (invested|introduced|account)|share capital|owners? capital)\b"),
    ("returns", r"\b(sales?|customer) (returns?|refunds?|discounts?|allowances?)\b|\brefunds?\b"),
    ("goods", r"\b(cost of (goods|sales|revenue)|cogs|purchases?|raw materials?|stock bought|direct materials?)\b"),
    ("tax", r"\b(income|corporate|corporation|profit) tax\b|\btax (expense|on profit)\b"),
    ("finance", r"\b(finance (costs?|charges?)|bank charges?|(loan )?interest( (paid|expense|cost|on loan))?)\b"),
    ("marketing", r"\b(marketing|advertis\w*|promotions?|branding|publicity)\b"),
    ("salaries", r"\b(salar(y|ies)|wages?|payroll|staff costs?|employee (costs?|benefits?)|bonus(es)?|stipends?)\b"),
    ("rent", r"\b(rent|utilit(y|ies)|electricity|power|water|office maintenance|premises)\b"),
    ("logistics", r"\b(logistics?|freight|shipping|delivery|courier|transport(ation)?|warehous\w*|carriage)\b"),
    ("technology", r"\b(technology|software|it (costs?|services|expenses?)|hosting|cloud|internet|subscriptions?|computers?)\b"),
    ("revenue", r"\b(sales?|revenue|turnover|fees? (received|earned)|service income|income from (sales|services))\b"),
]
# These hold a word from the list above but mean something else.
UNCLEAR = r"\b(commission|(purchase|goods) returns?|interest (income|received|earned)|rent (received|income)|receivables?|payables?|advance)\b"


def plain(account):
    """'  RENT  Paid' and 'Rent paid' are the same account."""
    return " ".join((account or "").split()).casefold()


def suggest_line(account):
    name = " ".join(re.findall(r"[^\W_]+", plain(account).replace("'", "").replace("’", "")))
    if re.search(UNCLEAR, name):
        return None
    for line, words in WORDS:
        if re.search(words, name):
            return line
    return None


def chosen_lines(db, file_id):
    return {
        row["account"]: row["line"]
        for row in db.execute("SELECT account, line FROM account_lines WHERE file_id = ?", (file_id,))
    }


def line_of(account, chosen):
    """The line of one account, or None when DataLens doesn't know it."""
    return chosen.get(plain(account)) or suggest_line(account)


def list_accounts(file_id):
    """Every account in the file, with its line. The unrecognised ones come first."""
    with connect() as db:
        file = find(db, file_id)
        if not file["matches"]:
            return []
        chosen = chosen_lines(db, file_id)
        rows = db.execute(
            """
            SELECT account, COUNT(*) AS records FROM ledger_rows
            WHERE file_id = ? AND account IS NOT NULL GROUP BY account
            """,
            (file_id,),
        ).fetchall()
        # An account may also have been typed in as a correction.
        typed = db.execute(
            """
            SELECT new_value AS account, 0 AS records FROM fixes JOIN fixed_cells ON fix_id = fixes.id
            WHERE file_id = ? AND undone_at IS NULL AND field = 'account' AND new_value IS NOT NULL
            """,
            (file_id,),
        ).fetchall()
    accounts = {}
    for row in [*rows, *typed]:
        account = accounts.setdefault(plain(row["account"]), {"account": row["account"], "records": 0})
        account["records"] += row["records"]
    for account in accounts.values():
        account["line"] = line_of(account["account"], chosen)
    return sorted(accounts.values(), key=lambda a: (a["line"] is not None, plain(a["account"])))


def choose_lines(file_id, lines):
    """Saves the person's choices, as {account: line}."""
    if any(line not in LINES for line in lines.values()):
        raise FileProblem("That isn’t a line of the profit and loss statement.")
    with connect() as db:
        find(db, file_id)
        db.executemany(
            """
            INSERT INTO account_lines (file_id, account, line) VALUES (?, ?, ?)
            ON CONFLICT (file_id, account) DO UPDATE SET line = excluded.line
            """,
            [(file_id, plain(account), line) for account, line in lines.items()],
        )
    return list_accounts(file_id)
