"""The student area: what a student writes down, how it is checked, and how it is saved.

student_figures.py works out the figures. Nothing here is filled in for a student: a list stays
empty, and a figure stays unavailable, until the student has entered something.
"""

import json
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, ValidationError

import student_figures
from database import connect
from reader import FileProblem

MOST_ENTRIES = 20_000
INDIA = timezone(timedelta(hours=5, minutes=30))

CATEGORIES = ["Hostel and rent", "Food", "Travel", "Phone and internet", "Study", "Fun", "Other"]

# The first category with a word that begins like this is suggested for a new expense.
USUAL_WORDS = {
    "Food": "chai tea coffee canteen mess food lunch dinner breakfast snack grocer maggi zomato swiggy samosa "
    "restaurant cafe juice milk fruit bakery blinkit zepto",
    "Travel": "auto bus metro cab ola uber rapido train petrol irctc parking flight",
    "Phone and internet": "recharge wifi phone data broadband airtel jio vi",
    "Study": "print book xerox pen pencil notes note exam course stationery photocop library",
    "Fun": "movie game party netflix trip cinema concert spotify hotstar bookmyshow",
    "Hostel and rent": "rent hostel laundry electricity",
}
WHOLE_WORDS = {"tea", "ola", "vi", "pen", "bus", "cab", "auto", "data", "note", "notes", "mess"}  # "team" is not tea

STEPS = ["udyam", "gst", "dpiit", "tax", "fund"]  # the list "Rules and funding"


def today():
    """The date in India, wherever the computer that runs DataLens is."""
    return datetime.now(INDIA).date()


# ---- What each kind of entry holds ----

Money = Annotated[float, Field(ge=0.01, le=100_000_000, allow_inf_nan=False), AfterValidator(lambda v: round(v, 2))]
MoneyOrZero = Annotated[float, Field(ge=0, le=100_000_000, allow_inf_nan=False), AfterValidator(lambda v: round(v, 2))]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Quantity = Annotated[int, Field(ge=1, le=100_000)]
Day = Annotated[date, Field(ge=date(2000, 1, 1), le=date(2100, 12, 31))]
Category = Literal[tuple(CATEGORIES)]
Every = Literal["once", "month", "year"]


class Entry(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Expected(Entry):
    """Money that should come in, such as pocket money. It counts only once it has arrived."""

    name: Name
    amount: Money
    date: Day
    certain: bool = True
    every: Every = "once"


class Income(Entry):
    name: Name
    amount: Money
    date: Day


class Expense(Entry):
    name: Name
    amount: Money
    date: Day
    category: Category = "Other"
    shared_with: Annotated[list[int], Field(max_length=20)] = []  # the friends who owe an equal share


class Friend(Entry):
    name: Name


class Payback(Entry):
    friend: int
    amount: Money
    date: Day


class Bill(Entry):
    name: Name
    amount: Money
    date: Day
    category: Category = "Other"
    every: Every = "once"


class Subscription(Entry):
    name: Name
    amount: Money
    date: Day
    category: Category = "Fun"
    every: Literal["month", "year"] = "month"
    active: bool = True


class Debt(Entry):
    name: Name
    note: Note = ""
    amount: Money
    date: Day


class Repayment(Entry):
    name: Name
    amount: Money
    date: Day


class Term(Entry):
    name: Name
    amount: Money
    date: Day
    saved: MoneyOrZero = 0
    category: Category = "Study"


class Fee(Entry):
    """Large amounts to remember. They are never counted as money to spend."""

    type: Literal["fee", "scholarship", "deposit", "loan"]
    name: Name
    amount: Money
    date: Day | None = None
    rate: Annotated[float, Field(ge=0, le=60, allow_inf_nan=False)] | None = None  # percent a year, for a loan
    note: Note = ""


class Move(Entry):
    amount: float  # more than 0 goes to the startup, less than 0 comes back
    date: Day


class Product(Entry):
    name: Name
    price: Money
    material: MoneyOrZero = 0  # to make one
    delivery: MoneyOrZero = 0  # to send one
    minutes: Annotated[int, Field(ge=1, le=100_000)] | None = None
    stocked: bool = True  # False for a service, or for things made only when they are ordered
    idea: bool = False  # not on sale yet


class Batch(Entry):
    product: int
    quantity: Quantity
    material: MoneyOrZero | None = None  # what making one cost. The product's own cost when left out.
    date: Day


class Sale(Entry):
    product: int
    quantity: Quantity = 1
    price: MoneyOrZero | None = None  # for one. The product's own price when left out.
    date: Day
    paid: Day | None = None
    customer: Note = ""
    due: Day | None = None


class Setup(Entry):
    name: Name
    amount: Money
    date: Day


class Cost(Entry):
    """A cost of the startup that comes back every month, from the day it first comes."""

    name: Name
    amount: Money
    date: Day
    stopped: Day | None = None


class Contribution(Entry):
    """Money put into the startup from outside the student's living money."""

    name: Name
    mine: bool = False
    amount: Money
    date: Day


KINDS = {
    "expected": Expected, "income": Income, "expense": Expense, "friend": Friend, "payback": Payback, "bill": Bill,
    "subscription": Subscription, "debt": Debt, "repayment": Repayment, "term": Term, "fee": Fee, "move": Move,
    "product": Product, "batch": Batch, "sale": Sale, "setup": Setup, "cost": Cost, "contribution": Contribution,
}

# Something that has happened can't have a date in the future.
PAST = {"income", "expense", "payback", "repayment", "batch", "sale", "setup", "contribution"}

# What a planned entry turns into when the money really moves.
BECOMES = {"expected": "income", "bill": "expense", "subscription": "expense", "term": "expense", "debt": "repayment"}

# Written by DataLens, never by the person: which planned entry this one came from, whether it is
# finished, the day of the month it keeps to, and what a product was like when it was sold.
OURS = {"source", "source_date", "done", "day", "name_then", "material_then", "delivery_then", "stocked_then", "number"}

WORDS = {
    "name": "a name of up to 80 letters", "amount": "an amount above ₹0, up to ₹10 crore", "date": "a date", "price": "a price",
    "material": "the cost of making one", "delivery": "the cost of sending one", "minutes": "the minutes to make one",
    "quantity": "how many", "rate": "a yearly interest rate, such as 10", "saved": "the amount saved so far",
    "note": "a shorter note", "customer": "a shorter name", "product": "a product", "category": "a category",
    "friend": "a friend", "due": "the date to pay by", "paid": "the date it was paid", "stopped": "the date it stopped",
    "emergency": "an amount for emergencies", "need": "an amount for each day", "wage": "an amount for an hour",
    "start": "the money you have and the date", "limits": "an amount for each limit",
}  # fmt: skip


def _checked(model, given):
    try:
        return model.model_validate(given)
    except ValidationError as problem:
        field = next((part for part in problem.errors()[0]["loc"] if part in WORDS), None)
        raise FileProblem(f"Enter {WORDS[field]}." if field else "Something is missing or can’t be read.") from None


class _Amount(Entry):
    amount: Money


class NotThere(Exception):
    pass


# ---- Settings ----


class Start(Entry):
    amount: MoneyOrZero
    date: Day


class Settings(Entry):
    startup: bool | None = None  # None until the student answers the question
    start: Start | None = None
    emergency: MoneyOrZero = 0
    need: Annotated[float, Field(ge=0, le=100_000, allow_inf_nan=False)] | None = None
    wage: MoneyOrZero | None = None
    limits: dict[Category, MoneyOrZero] = {}
    steps: list[Literal[tuple(STEPS)]] = []
    startup_name: Note = ""
    startup_about: Note = ""
    startup_address: Note = ""


def _settings(db, user_id):
    row = db.execute("SELECT details FROM student_settings WHERE user_id = ?", (user_id,)).fetchone()
    return json.loads(row["details"]) if row else Settings().model_dump(mode="json")


def change_settings(user_id, changes):
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        changed = _checked(Settings, {**_settings(db, user_id), **changes}).model_dump(mode="json")
        if changed["start"] and changed["start"]["date"] > today().isoformat():
            raise FileProblem("That date is in the future.")
        db.execute(
            "INSERT INTO student_settings (user_id, details) VALUES (:user, :details) "
            "ON CONFLICT (user_id) DO UPDATE SET details = :details",
            {"user": user_id, "details": json.dumps(changed, ensure_ascii=False)},
        )
    return view(user_id)


# ---- Reading and saving ----


def _read(db, user_id):
    entries = {kind: [] for kind in KINDS}
    for row in db.execute("SELECT id, kind, details FROM student_entries WHERE user_id = ? ORDER BY id", (user_id,)):
        entries[row["kind"]].append({"id": row["id"], **json.loads(row["details"])})
    return student_figures.Book(_settings(db, user_id), entries, today())


def _insert(db, user_id, kind, details):
    text = json.dumps(details, ensure_ascii=False)
    return db.execute(
        "INSERT INTO student_entries (user_id, kind, details) VALUES (?, ?, ?)", (user_id, kind, text)
    ).lastrowid


def _update(db, entry):
    details = {key: value for key, value in entry.items() if key != "id"}
    db.execute(
        "UPDATE student_entries SET details = ? WHERE id = ?", (json.dumps(details, ensure_ascii=False), entry["id"])
    )


def _find(book, kind, entry_id, problem=None):
    for entry in book.entries.get(kind, []):
        if entry["id"] == entry_id:
            return entry
    raise FileProblem(problem) if problem else NotThere


def _prepare(book, kind, given, old=None):
    """Checks one entry, and adds what DataLens itself keeps with it."""
    if kind not in KINDS:
        raise NotThere
    entry = _checked(KINDS[kind], given).model_dump(mode="json")
    entry.update({key: value for key, value in (old or {}).items() if key in OURS})
    now = book.today.isoformat()
    if kind in PAST and entry["date"] > now:
        raise FileProblem("That date is in the future.")
    if "every" in entry:
        # A bill due on the 31st goes back to the 31st after a short month.
        if not old or old["date"] != entry["date"]:
            entry["day"] = int(entry["date"][8:])
    if kind == "term" and entry["saved"] > entry["amount"]:
        raise FileProblem("The amount saved can’t be more than the cost.")
    if kind == "cost" and entry["stopped"] and entry["stopped"] < entry["date"]:
        raise FileProblem("It can’t stop before it starts.")
    if kind == "expense":
        known = {friend["id"] for friend in book.entries["friend"]}
        entry["shared_with"] = sorted(set(entry["shared_with"]))
        if not known.issuperset(entry["shared_with"]):
            raise FileProblem("Choose a friend.")
    if kind == "payback":
        friend = _find(book, "friend", entry["friend"], "Choose a friend.")
        owed = student_figures.owed_by_friends(book)[friend["id"]] + (old["amount"] if old and old["friend"] == friend["id"] else 0)
        if entry["amount"] > round(owed, 2) + 0.004:
            raise FileProblem(f"That is more than {friend['name']} owes you.")
    if kind in ("batch", "sale"):
        product = _find(book, "product", entry["product"], "Choose a product.")
        if kind == "batch":
            if not product["stocked"]:
                raise FileProblem(f"{product['name']} is made to order, so it has no stock.")
            if entry["material"] is None:
                entry["material"] = product["material"]
        else:
            _prepare_sale(book, entry, product, old, now)
    return entry


def _prepare_sale(book, entry, product, old, now):
    if entry["price"] is None:
        entry["price"] = product["price"]
    # Later changes to the product don't rewrite what was already sold.
    if not old or old["product"] != entry["product"]:
        entry.update(
            name_then=product["name"], material_then=product["material"],
            delivery_then=product["delivery"], stocked_then=product["stocked"],
        )
    if entry["paid"] is None:
        if not entry["customer"]:
            raise FileProblem("Write who will pay, so that you can find it later.")
        if not entry["due"]:
            raise FileProblem("Choose the date to pay by.")
        if entry["due"] < entry["date"]:
            raise FileProblem("The date to pay by can’t be before the sale.")
    elif entry["paid"] > now:
        raise FileProblem("That date is in the future.")
    elif entry["paid"] < entry["date"]:
        raise FileProblem("It can’t be paid before the sale.")
    if entry["customer"] and not entry.get("number"):
        entry["number"] = 1 + max((sale.get("number") or 0 for sale in book.entries["sale"]), default=0)


def _check_stock(book):
    for product in book.entries["product"]:
        if product["stocked"] and student_figures.stock_of(book, product["id"]) < 0:
            raise FileProblem(f"There aren’t that many {product['name']} in stock. Record the ones you made first.")


def _check_room(db, user_id, more=1):
    if db.execute("SELECT COUNT(*) FROM student_entries WHERE user_id = ?", (user_id,)).fetchone()[0] + more > MOST_ENTRIES:
        raise FileProblem("Your student area is full. Remove some old entries first.")


def _change(user_id, work):
    """Runs `work` on the saved entries and saves everything it did, or nothing if it finds a problem."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        said = work(db, _read(db, user_id))
        after = _read(db, user_id)
        _check_stock(after)
    return {**student_figures.view(after), "said": said}


def view(user_id):
    with connect() as db:
        return student_figures.view(_read(db, user_id))


def review(user_id, month=None):
    with connect() as db:
        return student_figures.review(_read(db, user_id), month)


def add(user_id, kind, given):
    def work(db, book):
        if kind in ("move", "repayment"):  # these have their own way in
            raise NotThere
        _check_room(db, user_id)
        _insert(db, user_id, kind, _prepare(book, kind, given))

    return _change(user_id, work)


def edit(user_id, kind, entry_id, given):
    def work(db, book):
        if kind == "move":
            raise NotThere
        old = _find(book, kind, entry_id)
        if kind == "product" and old["stocked"] and given.get("stocked") is False and _is_used(book, kind, entry_id):
            raise FileProblem("This product already has stock or sales. Add a new product instead.")
        entry = _prepare(book, kind, {**old, **given}, old)
        if kind == "subscription" and entry["active"] and not old["active"]:
            # Nothing was due while it was stopped, so it goes on from its next date.
            while entry["date"] < book.today.isoformat():
                entry["date"] = student_figures.following(entry, entry["date"])
        _update(db, {"id": entry_id, **entry})

    return _change(user_id, work)


def _is_used(book, kind, entry_id):
    if kind == "friend":
        return any(entry_id in e["shared_with"] for e in book.entries["expense"]) or any(
            e["friend"] == entry_id for e in book.entries["payback"]
        )
    return any(e["product"] == entry_id for e in [*book.entries["batch"], *book.entries["sale"]])


def remove(user_id, kind, entry_id):
    def work(db, book):
        entry = _find(book, kind, entry_id)
        if kind == "friend" and round(student_figures.owed_by_friends(book)[entry_id], 2) != 0:
            raise FileProblem(f"{entry['name']} still owes you money. Settle it first.")
        if kind in ("friend", "product") and _is_used(book, kind, entry_id):
            # Earlier entries still need its name, so it only leaves the lists.
            return _update(db, {**entry, "done": True})
        db.execute("DELETE FROM student_entries WHERE id = ?", (entry_id,))
        book.entries[kind].remove(entry)
        if kind == "move" and entry["amount"] > 0 and student_figures.startup_cash(book) < 0:
            raise FileProblem("The startup has already spent that money, so it can’t come back.")
        if entry.get("source"):
            _put_back(db, book, entry)

    return _change(user_id, work)


def _put_back(db, book, entry):
    """The bill behind a removed payment is due again, unless it has been paid since."""
    for kind in BECOMES:
        for plan in book.entries[kind]:
            if plan["id"] != entry["source"]:
                continue
            if plan.get("done"):
                _update(db, {**plan, "done": False})
            elif plan["date"] == student_figures.following(plan, entry["source_date"]):
                _update(db, {**plan, "date": entry["source_date"]})


def done(user_id, kind, entry_id, amount=None, day=None):
    """The money has moved: a bill is paid, pocket money has arrived, or a customer has paid."""

    def work(db, book):
        plan = _find(book, kind, entry_id)
        when = day or book.today.isoformat()
        if kind == "sale":
            if plan["paid"]:
                raise FileProblem("This sale is already paid.")
            return _update(db, {"id": entry_id, **_prepare(book, "sale", {**plan, "paid": when}, plan)})
        if kind not in BECOMES or plan.get("done"):
            raise NotThere
        _check_room(db, user_id)
        given = {**plan, "date": when, "amount": plan["amount"] if amount is None else amount}
        new = _prepare(book, BECOMES[kind], given)
        _insert(db, user_id, BECOMES[kind], {**new, "source": entry_id, "source_date": plan["date"]})
        after = student_figures.following(plan, plan["date"])
        _update(db, {**plan, "date": after} if after else {**plan, "done": True})

    return _change(user_id, work)


def move(user_id, amount, need):
    """Moves money between the two pockets. Never more than the living money or the startup can spare."""

    def work(db, book):
        figures = student_figures.view(book)
        living = figures["living"]
        if book.settings["startup"] is not True:
            raise FileProblem("Turn on My startup first.")
        if living is None:
            raise FileProblem("First enter the money you have now.")
        checked = _checked(_Amount, {"amount": abs(amount)}).amount
        if amount > 0 and checked > student_figures.can_move(living["free"], need, figures["until"]["days"]):
            raise FileProblem("That is more than your living money can spare.")
        if amount < 0:
            startup = figures["startup"]
            if checked > startup["mine"]:
                raise FileProblem("That is more than you have put in.")
            if checked > startup["cash"] - startup["fixed"]:
                raise FileProblem("Keep one month of costs in the startup.")
        _check_room(db, user_id)
        _insert(db, user_id, "move", {"amount": checked if amount > 0 else -checked, "date": book.today.isoformat()})

    return _change(user_id, work)


# ---- Writing an expense the quick way ----


def suggest_category(name, expenses=()):
    """The category this person last chose for the same thing, or the usual one for a word in it."""
    for old in reversed(expenses):
        if old["name"].casefold() == name.casefold():
            return old["category"]
    said = re.findall(r"[^\W\d_]+", name.lower())
    for category, usual in USUAL_WORDS.items():
        for word in usual.split():
            if any(one == word or (word not in WHOLE_WORDS and one.startswith(word)) for one in said):
                return category
    return "Other"


def read_quick(text):
    """Splits "chai 20" into ("Chai", 20.0). The amount is the number beside ₹ or Rs, or else the last one."""
    number = r"\d[\d,]*(?:\.\d+)?"
    found = (
        re.search(rf"(?:₹|\brs\.?|\binr)\s*({number})", text, re.IGNORECASE)
        or re.search(rf"({number})\s*(?:₹|/-|rs\b\.?|rupees?\b)", text, re.IGNORECASE)
        or next(iter(reversed(list(re.finditer(rf"(?<![\w.])({number})(?![\w])", text)))), None)
    )
    name = re.sub(r"\s+", " ", text[: found.start()] + " " + text[found.end() :]).strip(" -,:") if found else ""
    if not name:
        raise FileProblem("Write what it was and how much, such as “chai 20”.")
    return name[0].upper() + name[1:], float(found[1].replace(",", ""))


def quick(user_id, text, category=None, shared_with=(), day=None):
    def work(db, book):
        name, amount = read_quick(text)
        _check_room(db, user_id)
        given = {
            "name": name, "amount": amount, "date": day or book.today.isoformat(), "shared_with": list(shared_with),
            "category": category or suggest_category(name, book.entries["expense"]),
        }  # fmt: skip
        entry = _prepare(book, "expense", given)
        return {**entry, "id": _insert(db, user_id, "expense", entry)}

    return _change(user_id, work)


# ---- Bank and UPI statements ----


def check_statement(user_id, payments):
    """Adds a category to each payment, and marks the ones that are already written down."""
    with connect() as db:
        book = _read(db, user_id)
    there = Counter(
        (kind, entry["date"], entry["amount"]) for kind in ("income", "expense") for entry in book.entries[kind]
    )
    for payment in payments:
        key = ("income" if payment["into"] else "expense", payment["date"], payment["amount"])
        payment["already"] = there[key] > 0
        there[key] -= 1
        payment["future"] = payment["date"] > book.today.isoformat()
        payment["category"] = None if payment["into"] else suggest_category(payment["name"], book.entries["expense"])
    return payments


def add_statement(user_id, payments):
    def work(db, book):
        _check_room(db, user_id, len(payments))
        for payment in payments:
            kind = "income" if payment.get("into") else "expense"
            _insert(db, user_id, kind, _prepare(book, kind, {**payment, "shared_with": []}))
        return len(payments)

    return _change(user_id, work)
