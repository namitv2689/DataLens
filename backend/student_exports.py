"""The month review of the student area as an Excel file. The PDF is made by the browser."""

import io

import openpyxl

from exports import _Sheet
from words import month_name

LIVING = {
    "came_in": "Money in",
    "own": "Your own spending",
    "for_friends": "Paid for friends",
    "paid_back": "Paid back by friends",
    "repaid": "Repaid to others",
}
PROFIT = {
    "sales": "Sales, including unpaid",
    "making": "Making what was sold",
    "sending": "Sending what was sold",
    "monthly": "Costs every month",
}


def _day(iso):
    return "-".join(reversed(iso.split("-"))) if iso else ""


def as_excel(review):
    year, month = map(int, review["month"].split("-"))
    name = month_name(year * 12 + month - 1)
    money = [None, "rupees"]
    book = openpyxl.Workbook()
    book.remove(book.active)

    sheet = _Sheet(book, "Month review", [44, 22])
    sheet.add([f"Month review: {name}, up to {_day(review['to'])}"], bold=True)
    sheet.add([])
    sheet.add(["Living money", "Amount"], head=True)
    living = review["living"]
    if living:
        opened = living["opened"]
        sheet.add([f"Started with on {_day(opened)}" if opened else "Left from the month before", living["opening"]], money)
        for key, label in LIVING.items():
            sheet.add([label, living[key]], money)
        if living["moved"]:
            sheet.add(["Moved to your startup" if review["startup_on"] else "Moved out earlier", living["moved"]], money)
        sheet.add(["Left", living["left"]], money, bold=True)
    else:
        sheet.add(["Left", None], money)
    sheet.add([])
    sheet.add(["Your own spending", "Amount"], head=True)
    for category, amount in review["spent"].items():
        sheet.add([category, amount], money)
    sheet.add(["Total", review["spent_total"]], money, bold=True)
    startup = review["startup"]
    if startup:
        sheet.add([])
        sheet.add(["Startup", "Amount"], head=True)
        for key, label in PROFIT.items():
            sheet.add([label, startup[key]], money)
        sheet.add(["Profit", startup["profit"]], money, bold=True)
        sheet.add(["Setup costs, not part of the profit", startup["setup"]], money)
        sheet.add(["Still to be paid by customers", startup["unpaid"]], money)
        sheet.add(["Startup cash", startup["cash"]], money, bold=True)

    sheet = _Sheet(book, "Expenses", [14, 36, 22, 16, 16])
    sheet.add(["Date", "Expense", "Category", "Paid", "Your share"], head=True)
    for one in review["expenses"]:
        own = one["amount"] / (1 + len(one["shared_with"]))
        sheet.add([_day(one["date"]), one["name"], one["category"], one["amount"], own], [None, None, None, "rupees", "rupees"])
    sheet.sheet.freeze_panes = "A2"

    if startup:
        sheet = _Sheet(book, "Sales", [14, 30, 26, 12, 16, 16, 14])
        sheet.add(["Date", "Product", "Customer", "Quantity", "Price of one", "Total", "Paid on"], head=True)
        for sale in startup["list"]:
            sheet.add(
                [_day(sale["date"]), sale["name_then"], sale["customer"], sale["quantity"], sale["price"],
                 sale["quantity"] * sale["price"], _day(sale["paid"]) or "Not paid"],
                [None, None, None, None, "rupees", "rupees"],
            )  # fmt: skip
        sheet.sheet.freeze_panes = "A2"

    out = io.BytesIO()
    book.save(out)
    return out.getvalue()
