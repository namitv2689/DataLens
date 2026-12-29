"""Describes the figures in plain sentences. questions.py answers questions with the same words.

Every sentence is made from figures that figures.py has calculated. Nothing is guessed.
"""

import figures
import words
from accounts import COSTS
from words import percent, rupees

NAMES = {
    "revenue": "revenue",
    "expenses": "total expenses",
    "operatingCosts": "operating costs",
    "grossProfit": "gross profit",
    "operatingProfit": "operating profit",
    "netProfit": "net profit",
    "grossMargin": "gross profit margin",
    "netMargin": "net profit margin",
    "roi": "return on investment",
    "revenueGrowth": "revenue growth",
    **{line: name[0].lower() + name[1:] for line, name in COSTS.items()},
}
IN_PERCENT = {"netMargin", "grossMargin", "revenueGrowth", "roi"}


def show(figure, value):
    return percent(value) if figure in IN_PERCENT else rupees(value)


def _capital(text):
    return text[0].upper() + text[1:]


def _change(now, before):
    """'rose by ₹5,000 (12.5%)'"""
    if round(now) == round(before):
        return "stayed the same"
    grew = figures.growth(now, before)
    size = f" ({percent(abs(grew))})" if grew is not None else ""
    return f"{'rose' if now > before else 'fell'} by {rupees(abs(now - before))}{size}"


def _by_month(scope, figure):
    found = [(scope.month(m)[figure], m) for m in scope.active]
    return [(value, month) for value, month in found if value is not None]


def _earlier_name(scope):
    return f"{words.period_name(scope.start - 12, scope.length)}{', in the same months' if len(scope.active) < scope.length else ''}"


def observe(scope):
    """The main points of a period, the most important first."""
    now, before = scope.now, scope.before
    said = []
    if now["revenue"] is not None:
        text = f"Revenue was {rupees(now['revenue'])}"
        if before and before["revenue"] is not None:
            text += f". It {_change(now['revenue'], before['revenue'])} compared with {_earlier_name(scope)}"
        said.append(text + ".")
    if now["netProfit"] is not None:
        word = "loss" if now["netProfit"] < 0 else "profit"
        text = f"The business made a net {word} of {rupees(abs(now['netProfit']))}"
        if now["netMargin"] is not None and now["netProfit"] >= 0:
            text += f", so {percent(now['netMargin'])} of revenue remained after every cost"
        if before and before["netProfit"] is not None:
            text += f". Net profit {_change(now['netProfit'], before['netProfit'])}"
        said.append(text + ".")
    costs = [(now[cost], cost) for cost in COSTS if now[cost]]
    if costs and now["expenses"]:
        value, cost = max(costs)
        said.append(
            f"The largest cost was {NAMES[cost]}, at {rupees(value)} or {percent(100 * value / now['expenses'])} of total expenses."
        )
    if before:
        moves = [
            (now[c] - before[c], c) for c in COSTS if now[c] is not None and before[c] is not None and now[c] != before[c]
        ]
        if moves:
            _, cost = max(moves, key=lambda move: abs(move[0]))
            said.append(f"The cost that changed most was {NAMES[cost]}, which {_change(now[cost], before[cost])}.")
    profits = _by_month(scope, "netProfit")
    if len(profits) > 1:
        (best, best_month), (worst, worst_month) = max(profits), min(profits)
        said.append(
            f"{words.month_name(best_month)} had the highest net profit ({rupees(best)}) and "
            f"{words.month_name(worst_month)} the lowest ({rupees(worst)})."
        )
        losses = [month for value, month in profits if value < 0]
        if losses:
            said.append(f"The business made a loss in {words.listed(words.month_name(m) for m in losses[:6])}{' and other months' if len(losses) > 6 else ''}.")
    for by in ("segment", "region"):
        if getattr(scope, by) is None:
            ranked = _rank(scope, by, "netProfit")
            if len(ranked) > 1:
                said.append(f"By {by}, {ranked[0][1]} earned the most net profit ({rupees(ranked[0][0])}) and {ranked[-1][1]} the least ({rupees(ranked[-1][0])}).")
    return said


def _rank(scope, by, figure):
    names = scope.ledger.segments if by == "segment" else scope.ledger.regions
    other = {"segment": scope.segment, "region": scope.region}
    found = [(figures.calculate(scope.ledger, scope.months, **{**other, by: name})[figure], name) for name in names]
    return sorted([pair for pair in found if pair[0] is not None], reverse=True)


def interpret(statistics):
    """What the correlations and the spread suggest, in plain sentences."""
    said = []
    if len(statistics["months"]) < figures.FEWEST_MONTHS:
        return [f"Correlations need at least {figures.FEWEST_MONTHS} months of entries."]
    known = [pair for pair in statistics["correlations"] if pair["value"] is not None]
    if known:
        strongest = max(known, key=lambda pair: abs(pair["value"]))
        way = "rise and fall together" if strongest["value"] > 0 else "move in opposite directions"
        said.append(
            f"The strongest link is between {NAMES[strongest['other']]} and {NAMES[strongest['one']]} "
            f"({_two(strongest['value'])}): they tend to {way}."
        )
        for pair in known:
            if {pair["one"], pair["other"]} == {"revenue", "netProfit"} and pair is not strongest:
                strength = "closely" if abs(pair["value"]) >= 0.7 else "partly" if abs(pair["value"]) >= 0.4 else "only loosely"
                said.append(f"Net profit follows revenue {strength} ({_two(pair['value'])}).")
    if len(statistics["months"]) < 12:
        said.append(f"This rests on only {len(statistics['months'])} months, so treat it with caution.")
    spread = [
        (100 * row["deviation"] / row["mean"], row["line"])
        for row in statistics["summary"]
        if row["line"] in COSTS and row["deviation"] is not None and row["mean"] and row["mean"] > 0
    ]
    if spread:
        size, line = max(spread)
        said.append(f"The cost that varies most from month to month is {NAMES[line]}: its standard deviation is {percent(size)} of its mean.")
    if statistics["unusual_count"]:
        one = statistics["unusual_count"] == 1
        said.append(f"{statistics['unusual_count']} cost {'entry is' if one else 'entries are'} more than twice the typical amount. Check {'it' if one else 'them'} against the bills.")
    return said


def _two(value):
    text = f"{abs(value):.2f}"
    return f"−{text}" if value < 0 and text != "0.00" else text
