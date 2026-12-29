"""The Excel and CSV files a person can download. The PDF is made by the browser from the Report screen."""

import csv
import io

import openpyxl
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

import figures
import observations
import words
from accounts import COSTS, LINES, RUNNING

STATEMENT = [
    ("revenue", "Revenue"),
    ("goods", COSTS["goods"]),
    ("grossProfit", "Gross profit"),
    *[(line, COSTS[line]) for line in RUNNING],
    ("operatingCosts", "Total operating costs"),
    ("operatingProfit", "Operating profit"),
    ("finance", COSTS["finance"]),
    ("tax", COSTS["tax"]),
    ("netProfit", "Net profit"),
]
TOTALS = {"revenue", "grossProfit", "operatingCosts", "operatingProfit", "netProfit"}
RECORDS = ["Row in file", "Date", "Account", "Statement line", "Segment", "Region", "Amount (₹)", "Changed on Data quality"]
MISSING = "Not available"


def _records(scope):
    """The corrected ledger records of the period, without the ones left out."""
    ledger = scope.ledger
    frame = ledger.frame
    rows = ~frame["left_out"] & frame["month"].isin(scope.months) & ledger.pick(frame, scope.segment, scope.region)
    for row in frame[rows].itertuples():
        line = {"": "Not recognised", "none": "Left out of the figures"}.get(row.line) or LINES[row.line]
        amount = None if row.amount != row.amount else row.amount
        yield [row.row_number, row.date, row.account, line, row.segment, row.region, amount, "Yes" if row.fixes else ""]


def _safe(text):
    """Stops a spreadsheet from running a cell such as "=1+1" that came out of somebody's file."""
    return f"'{text}" if isinstance(text, str) and text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def as_csv(scope):
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(RECORDS)
    for row in _records(scope):
        row[1] = "-".join(reversed(row[1].split("-")))
        writer.writerow(map(_safe, row))
    return out.getvalue().encode("utf-8-sig")  # so that Excel shows ₹ and Indian languages


def _clean(value):
    """Excel refuses invisible control characters, which some programs leave in their files."""
    return ILLEGAL_CHARACTERS_RE.sub("", value) if isinstance(value, str) else value


def _pattern(value):
    """An Excel number format with Indian commas. Excel has no single format for them."""
    digits = len(str(int(abs(value) + 0.5)))
    groups = max(0, -(-(digits - 3) // 2))
    return "₹" + "##\\," * groups + "##0" if groups else "₹##0"


class _Sheet:
    def __init__(self, book, title, widths):
        self.sheet = book.create_sheet(title)
        self.at = 0  # the last row written
        for i, width in enumerate(widths, start=1):
            self.sheet.column_dimensions[get_column_letter(i)].width = width

    def add(self, values, kinds=(), bold=False, head=False):
        self.at += 1
        for i, value in enumerate(values):
            cell = self.sheet.cell(self.at, i + 1)
            kind = kinds[i] if i < len(kinds) else None
            if value is None and kind:
                value, kind = MISSING, "missing"
            cell.value = value / 100 if kind == "percent" else _clean(value)
            if isinstance(value, str):
                cell.data_type = "s"  # never a formula
                cell.alignment = Alignment(wrap_text=not head and len(values) == 1, vertical="top")
            if kind == "rupees":
                cell.number_format = _pattern(value)
            elif kind == "percent":
                cell.number_format = "0.0%"
            elif kind == "missing":
                cell.font = Font(italic=True, color="777777")
                cell.alignment = Alignment(horizontal="right")
            if bold or head:
                cell.font = Font(bold=True)
            if head:
                cell.fill = PatternFill("solid", fgColor="E1E4EA")


def as_excel(scope):
    now, before = scope.now, scope.before or {}
    this, last = scope.name, words.period_name(scope.start - 12, scope.length)
    where = f"{scope.segment or 'All segments'}, {scope.region or 'all regions'}"
    book = openpyxl.Workbook()
    book.remove(book.active)

    sheet = _Sheet(book, "Summary", [34, 22, 22, 14])
    sheet.add([f"Management report: {this}"], bold=True)
    sheet.add([f"{scope.ledger.name}. {where}."])
    sheet.add([])
    sheet.add(["Figure", this, last, "Change"], head=True)
    for figure, name in [
        ("revenue", "Total revenue"),
        ("expenses", "Total expenses"),
        ("operatingCosts", "Total operating costs"),
        ("grossProfit", "Gross profit"),
        ("netProfit", "Net profit"),
    ]:
        sheet.add(
            [name, now[figure], before.get(figure), figures.growth(now[figure], before.get(figure))],
            [None, "rupees", "rupees", "percent"],
        )
    sheet.add(["Net profit margin", now["netMargin"], before.get("netMargin")], [None, "percent", "percent"])
    sheet.add(["Return on investment (ROI)", now["roi"], before.get("roi")], [None, "percent", "percent"])
    sheet.add([])
    sheet.add(["Key observations"], bold=True)
    for text in observations.observe(scope):
        sheet.add([text])
        sheet.sheet.merge_cells(start_row=sheet.at, end_row=sheet.at, start_column=1, end_column=4)
        sheet.sheet.row_dimensions[sheet.at].height = 32

    sheet = _Sheet(book, "Profit and loss", [30, 22, 22, 14, 14])
    sheet.add(["Particulars", this, last, "Change", "% of revenue"], head=True)
    for line, name in STATEMENT:
        if line == "other" and now["other"] is None:
            continue
        share = 100 * now[line] / now["revenue"] if now[line] is not None and now["revenue"] else None
        sheet.add(
            [name, now[line], before.get(line), figures.growth(now[line], before.get(line)), share],
            [None, "rupees", "rupees", "percent", "percent"],
            bold=line in TOTALS,
        )

    sheet = _Sheet(book, "By month", [16, 20, 20, 20, 20, 14])
    sheet.add(["Month", "Revenue", "Total expenses", "Gross profit", "Net profit", "Net margin"], head=True)
    for month in scope.months:
        found = scope.month(month)
        sheet.add(
            [words.month_name(month), *(found[f] for f in ("revenue", "expenses", "grossProfit", "netProfit", "netMargin"))],
            [None, *["rupees"] * 4, "percent"],
        )

    for by, names in (("segment", scope.ledger.segments), ("region", scope.ledger.regions)):
        if not names or getattr(scope, by) is not None:
            continue
        sheet = _Sheet(book, f"By {by}", [24, 20, 20, 20, 14])
        sheet.add([by.capitalize(), "Revenue", "Total expenses", "Net profit", "Net margin"], head=True)
        for name in figures._groups(scope.ledger, by):
            other = {"segment": scope.segment, "region": scope.region, by: name}
            found = figures.calculate(scope.ledger, scope.months, **other)
            sheet.add(
                [name or "Not stated", *(found[f] for f in ("revenue", "expenses", "netProfit", "netMargin"))],
                [None, *["rupees"] * 3, "percent"],
            )

    sheet = _Sheet(book, "Ledger", [12, 13, 26, 26, 18, 18, 18, 24])
    sheet.add(RECORDS, head=True)
    for row in _records(scope):
        sheet.at += 1
        for i, value in enumerate(row, start=1):
            cell = sheet.sheet.cell(sheet.at, i, _clean(value))
            if isinstance(value, str):
                cell.data_type = "s"
            elif i == 7 and value is not None:
                cell.number_format = _pattern(value)
    sheet.sheet.freeze_panes = "A2"

    sheet = _Sheet(book, "Basis", [110])
    sheet.add(["Basis of preparation"], bold=True)
    for text in basis(scope):
        sheet.add([text])

    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def basis(scope):
    """What the report rests on, in full sentences."""
    said = [f"Figures come from {scope.ledger.name}. The original file is unchanged."]
    if scope.active and len(scope.active) < scope.length:
        said.append(f"The ledger has entries for {len(scope.active)} of the {scope.length} months in this period.")
    if scope.before is None:
        said.append("The ledger doesn’t cover the same months a year earlier, so no comparison is shown.")
    elif len(scope.active) < scope.length:
        said.append("Last year’s figures use the same months only.")
    treated = figures._fixes(scope.ledger, figures._behind(scope, "netProfit"))
    if treated:
        cells = sum(fix["cells"] for fix in treated)
        said.append(f"{words.group_digits(cells)} {'treatment' if cells == 1 else 'treatments'} chosen on Data quality {'affects' if cells == 1 else 'affect'} these figures.")
    return [*said, *figures.notes(scope.ledger)]
