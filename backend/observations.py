"""Describes the figures in plain sentences, and answers questions about them.

Every sentence is made from figures that figures.py has calculated. Nothing is guessed.
"""

import re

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


# ---- Questions ----

MEASURE_WORDS = [
    ("revenueGrowth", r"(revenue |sales )?growth|grow(n)?\b"),
    ("grossProfit", r"gross profit"),
    ("operatingProfit", r"operating profit"),
    ("operatingCosts", r"operating (costs?|expenses?)|running costs?"),
    ("netMargin", r"margins?"),
    ("roi", r"\broi\b|return on investment"),
    ("goods", r"cost of goods|goods|\bcogs\b|purchases?"),
    ("salaries", r"salar(y|ies)|wages?|staff|payroll"),
    ("marketing", r"marketing|advertising|promotion"),
    ("rent", r"\brent|utilit|electricity"),
    ("logistics", r"logistics|delivery|shipping|transport|freight"),
    ("technology", r"technology|software|\btech\b"),
    ("other", r"other (operating )?costs?"),
    ("finance", r"finance|interest"),
    ("tax", r"\btax"),
    ("netProfit", r"profits?|profitable|earn(ed|s|ings)?|loss(es)?|lose|lost"),
    ("revenue", r"revenue|sales?|sold|sell(s|ing)?|turnover|income"),
    ("expenses", r"expenses?|costs?|spen[dt](ing)?|expensive"),
]
MONTH_WORDS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
MOST = r"\b(most|highest|best|largest|biggest|top|maximum|max|strongest|greatest)\b"
LEAST = r"\b(least|lowest|worst|smallest|minimum|min|weakest|fewest)\b"
UP = r"\b(rises?|increases?|increased|goes up|go up|grows?|raised?|up|higher|more)\b"
DOWN = r"\b(falls?|decreases?|decreased|drops?|goes down|go down|cuts?|reduced?|lowered|lower|down|less)\b"
HELP = (
    "I can answer questions such as “What was revenue in June?”, “Why did profit change?”, "
    "“Which region has the highest costs?” and “What if rent rises 10%?”"
)


def _measure(text):
    for figure, pattern in MEASURE_WORDS:
        if re.search(pattern, text):
            return figure
    return None


def _named(text, names):
    """The longest segment or region the question mentions."""
    for name in sorted(names, key=len, reverse=True):
        if re.search(rf"(?<!\w){re.escape(name.casefold())}(?!\w)", text):
            return name
    return None


def _period(text, scope):
    """The (start, months) a question mentions, or None for the period on screen."""
    ledger = scope.ledger
    year = re.search(r"\b(20\d\d)\b", text)
    for i, name in enumerate(MONTH_WORDS):
        short = name[:3] if name != "may" else "may"
        # "may" is also an ordinary word, so it needs "in May" or a year after it
        pattern = r"\bin may\b|\bmay 20\d\d" if name == "may" else rf"\b({name}|{short}|sept)\b" if name == "september" else rf"\b({name}|{short})\b"
        if re.search(pattern, text):
            if year:
                return int(year[1]) * 12 + i, 1
            inside = [m for m in scope.months if m % 12 == i]
            known = [m for m in ledger.months if m % 12 == i]
            return (inside or known or [scope.start])[-1], 1
    quarter = re.search(r"\bq([1-4])\b", text)
    base = words.year_of(scope.start) * 12 + words.APRIL
    if re.search(r"\b(last|previous) year\b", text) and not re.search(r"\b(compared|than|against|from|vs|since)\b", text):
        base -= 12
        if not quarter:
            return base, 12
    if quarter:
        return base + 3 * (int(quarter[1]) - 1), 3
    full = re.search(r"\bfy ?(20\d\d)", text)
    if full:
        return int(full[1]) * 12 + words.APRIL, 12
    return None


def answer(scope, question):
    """Returns {"text", "figure", "scope"}. "figure" can be opened in Explain this figure."""
    text = " ".join(question.casefold().split())
    ledger = scope.ledger
    if not ledger.months:
        return {"text": "The ledger has no entries that DataLens can use yet.", "scope": None}
    period = _period(text, scope)
    segment, region = _named(text, ledger.segments), _named(text, ledger.regions)
    plain = text
    for name in (segment, region):  # so that a segment called "Sales" isn't taken for revenue
        if name:
            plain = plain.replace(name.casefold(), " ")
    asked = figures.Scope(
        ledger,
        *(period or (scope.start, scope.length)),
        segment=segment or scope.segment,
        region=region or scope.region,
    )
    measure = _measure(plain)
    where = "".join(f", {name}" for name in (asked.segment, asked.region) if name)
    about = {"figure": measure, "start": asked.start, "length": asked.length, "segment": asked.segment, "region": asked.region}

    def reply(said, figure=measure):
        return {"text": said, "scope": {**about, "figure": figure} if figure else None}

    if not asked.active:
        first, last = ledger.months[0], ledger.months[-1]
        return reply(f"The ledger has no entries for {asked.name}. It covers {words.period_name(first, last - first + 1)}.", None)

    size = re.search(r"(\d+(?:\.\d+)?) ?(%|percent|per cent)", text)
    if size and re.search(r"\b(if|suppose|were to|would)\b", text):
        return reply(*_what_if(asked, measure, float(size[1]), plain))

    ranking = -1 if re.search(LEAST, plain) else 1 if re.search(MOST, plain) else 0
    by = re.search(r"\b(which|what|best|worst|top|highest|lowest)\b.*\b(month|segment|region|cost|expense|account)s?\b", plain)
    if ranking and by:
        kind = by[2]
        if kind in ("cost", "expense", "account"):
            if measure in ("expenses", None) or measure in COSTS:
                ranked = sorted([(asked.now[c], c) for c in COSTS if asked.now[c] is not None], reverse=True)
                if ranked:
                    value, cost = ranked[0] if ranking > 0 else ranked[-1]
                    return reply(f"In {asked.name}{where}, the {'largest' if ranking > 0 else 'smallest'} cost was {NAMES[cost]}, at {rupees(value)}.", cost)
        else:
            return reply(*_which(asked, kind, measure or "netProfit", ranking, where))

    if re.search(r"\b(why|reason|cause|explain|what changed|happened)\b", text):
        figure = measure or "netProfit"
        return reply(_why(asked, figure if figure in ("revenue", "expenses") or figure in COSTS else "netProfit", where), figure)

    if measure is None:
        return reply(HELP, None)
    value = asked.now.get(measure)
    if value is None:
        why = figures.reasons(ledger, asked.now, asked.before).get(measure, "it isn’t in the ledger")
        return reply(f"{_capital(NAMES[measure])} isn’t available for {asked.name}{where}. {_capital(why)}.")
    said = f"{_capital(NAMES[measure])} for {asked.name}{where} was {show(measure, value)}."
    if asked.before and asked.before.get(measure) is not None and measure not in IN_PERCENT:
        said += f" It {_change(value, asked.before[measure])} compared with {_earlier_name(asked)}."
    return reply(said)


def _what_if(scope, measure, size, text):
    if measure not in ("revenue", "expenses", "operatingCosts") and measure not in COSTS:
        return "Name revenue or one cost, such as “What if salaries fall 10%?”", None
    value, net = scope.now[measure], scope.now["netProfit"]
    if value is None or net is None:
        return f"That can’t be tested, because {NAMES[measure]} or net profit isn’t available for {scope.name}.", None
    down = bool(re.search(DOWN, text))
    if down == bool(re.search(UP, text)):
        return "Say whether it rises or falls, such as “What if salaries fall 10%?”", None
    move = value * size / 100 * (-1 if down else 1)
    after = net + (move if measure == "revenue" else -move)
    return (
        f"If {NAMES[measure]} {'fell' if down else 'rose'} by {percent(size)} in {scope.name}, net profit would be {rupees(after)} "
        f"instead of {rupees(net)}. This assumes that everything else stays the same.",
        "netProfit",
    )


def _which(scope, kind, measure, ranking, where):
    if kind == "month":
        ranked = sorted([(v, words.month_name(m)) for v, m in _by_month(scope, measure)], reverse=True) if measure not in ("revenueGrowth",) else []
    else:
        ranked = _rank(scope, kind, measure) if measure != "revenueGrowth" else []
        where = ""
    if not ranked:
        return f"The ledger can’t show {NAMES[measure]} by {kind} for {scope.name}.", None
    value, name = ranked[0] if ranking > 0 else ranked[-1]
    return (
        f"In {scope.name}{where}, {name} had the {'highest' if ranking > 0 else 'lowest'} {NAMES[measure]}, at {show(measure, value)}.",
        measure,
    )


def _why(scope, figure, where):
    """Compares with the year before, or for one month with the month before, and names what moved."""
    now, before, than = scope.now, scope.before, _earlier_name(scope)
    if before is None and scope.length == 1 and scope.start - 1 in scope.ledger.months:
        before, than = scope.month(scope.start - 1), words.month_name(scope.start - 1)
    if now[figure] is None:
        return f"{_capital(NAMES[figure])} isn’t available for {scope.name}{where}."
    if before is None or before[figure] is None:
        said = f"The ledger doesn’t cover the same months a year earlier, so there is no change to explain for {scope.name}{where}."
        months = _by_month(scope, figure)
        if len(months) > 1:
            (high, high_month), (low, low_month) = max(months), min(months)
            said += (
                f" Within the period, {NAMES[figure]} was highest in {words.month_name(high_month)} ({rupees(high)})"
                f" and lowest in {words.month_name(low_month)} ({rupees(low)})."
            )
        return said
    said = f"{_capital(NAMES[figure])} for {scope.name}{where} {_change(now[figure], before[figure])} compared with {than}."
    if figure in COSTS or figure == "revenue":
        parts = []
        for by in ("segment", "region"):
            names = scope.ledger.segments if by == "segment" else scope.ledger.regions
            if getattr(scope, by) is None and len(names) > 1:
                months = scope.earlier or [scope.start - 1]
                other = {"segment": scope.segment, "region": scope.region}
                moves = []
                for name in names:
                    a = figures.calculate(scope.ledger, scope.months, **{**other, by: name})[figure]
                    b = figures.calculate(scope.ledger, months, **{**other, by: name})[figure]
                    moves.append((a - b, name, a, b))
                _, name, a, b = max(moves, key=lambda move: abs(move[0]))
                parts.append(f"The largest change by {by} was in {name}, where it {_change(a, b)}.")
        return " ".join([said, *parts])
    lines = [*(["revenue"] if figure == "netProfit" else []), *COSTS]
    moves = [(line, now[line], before[line]) for line in lines if now[line] is not None and before[line] is not None]
    moves = sorted([m for m in moves if round(m[1]) != round(m[2])], key=lambda m: -abs(m[1] - m[2]))[:3]
    if moves:
        said += f" The largest movements: {words.listed(f'{NAMES[line]} {_change(a, b)}' for line, a, b in moves)}."
    return said
