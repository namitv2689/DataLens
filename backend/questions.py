"""Answers a typed question from the figures, with fixed rules and no AI.

It looks for words it knows: a figure, a period, a segment or region, and what is asked about
them. Every amount comes from figures.py. An answer about the future is marked as such, states
its method, and is only given when the ledger has enough months to work from.
"""

import re

import figures
import words
from accounts import COSTS, RUNNING
from observations import IN_PERCENT, NAMES, _by_month, _capital, _change, _earlier_name, _rank, observe, show
from words import listed, percent, rupees

SPENDING = r"( (costs?|expenses?|spend(ing)?|bills?))?"
MEASURE_WORDS = [
    ("grossMargin", r"\bgross (profit )?margins?\b"),
    ("grossProfit", r"\bgross profits?\b"),
    ("operatingProfit", r"\boperating profits?\b"),
    ("operatingCosts", r"\b(operating|running) (costs?|expenses?)\b"),
    ("netMargin", r"\b(net )?(profit )?margins?\b"),
    ("roi", r"\broi\b|\breturn on investment\b"),
    ("revenueGrowth", r"\b(revenue|sales) growth\b"),
    ("goods", r"\bcosts? of (goods|sales)( sold)?\b|\bgoods\b|\bcogs\b|\bpurchases?\b"),
    ("salaries", rf"\b(salar(y|ies)|wages?|staff|payroll|employees?){SPENDING}\b"),
    ("marketing", rf"\b(marketing|advertis\w*|promotions?){SPENDING}\b"),
    ("rent", rf"\b(rent( and utilities)?|utilit(y|ies)|electricity){SPENDING}\b"),
    ("logistics", rf"\b(logistics?|delivery|shipping|transport|freight){SPENDING}\b"),
    ("technology", rf"\b(technology|software|tech){SPENDING}\b"),
    ("other", r"\bother (operating )?(costs?|expenses?)\b"),
    ("finance", rf"\b(finance|interest){SPENDING}\b"),
    ("tax", r"\b(income )?tax(es)?\b"),
    ("netProfit", r"\b(net )?profits?\b|\bprofitable\b|\bearn(ed|s|ings)?\b|\bloss(es)?\b|\blose\b|\blost\b"),
    ("revenue", r"\brevenues?\b|\bsales?\b|\bsold\b|\bsell(s|ing)?\b|\bturnover\b|\bincome\b"),
    ("expenses", r"\b(total )?(expenses?|costs?)\b|\bspen[dt](ing)?\b|\bexpensive\b"),
    ("grow", r"\bgrowth\b|\bgrow(n|ing|s)?\b|\bgrew\b"),
]
PLURAL = {"salaries", "rent", "other", "operatingCosts", "expenses"}
TESTABLE = {"revenue", "expenses", "operatingCosts", *COSTS}
MONTH_WORDS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
MONTH = r"\b(" + "|".join([*(m for m in MONTH_WORDS if m != "may"), "sept", *(m[:3] for m in MONTH_WORDS if m != "may")]) + r")\b"
# "may" is also an ordinary word, so it needs a word such as "in" before it or a year after it
MAY = r"(?:(?<=\bin )|(?<=\band )|(?<=\bto )|(?<=\bwith )|(?<=\bvs )|(?<=\bfor ))(may)\b|\b(may)(?= 20\d\d)"
YEAR = r"20\d\d"
MOST = r"\b(most|highest|best|largest|biggest|top|maximum|max|strongest|greatest)\b"
LEAST = r"\b(least|lowest|worst|smallest|minimum|min|weakest|fewest)\b"
UP = r"\b(rises?|rose|increases?|increased|goes up|go up|went up|grows?|grew|raised?|up|higher|more|doubles?|doubled|triples?|tripled)\b"
DOWN = r"\b(falls?|fell|decreases?|decreased|drops?|dropped|goes down|go down|went down|cuts?|reduced?|lowered|lower|down|less|halves?|halved|half)\b"
VERSUS = r"\b(compared?|comparison|versus|vs|difference between|against)\b"
WHAT_IF = r"\b(what if|what happens if|suppose|imagine)\b"
FUTURE = r"\b(will|next (year|month|quarter)|coming (year|months?|quarter)|next \w+ months|forecasts?|predict(ion|ed)?|projection|projected|future|going to (be|go|rise|fall|grow|increase|decrease|drop|make|earn|lose|cost|spend|sell|happen|change|improve|pay|get))\b"
ADVICE = (
    r"\bhow (can|do|could|should|might|to)\b.*\b(increase|improve|reduce|cut|lower|decrease|grow|raise|boost|save|earn|make|control)\b"
    r"|\bshould (i|we)\b|\bwhat (can|should|could) (i|we) do\b|\b(advice|advise|suggest(ions?)?|recommend(ations?)?|tips)\b"
)
HEALTH = r"\bhealthy\b|\bdoing (well|badly|ok|okay)\b|\bhow (is|are|was|were|did|has) (my|the|our|we|things|it|i)\b.*\b(business|company|shop|firm|do|doing|things|going|been)\b|\b(summary|summarise|summarize|overview)\b"
LOSS = r"\b(loss(es)?|lose|losing|lost)\b"
AVERAGE = r"\b(average|avg|mean)\b"
SHARE = r"(\b(percent(age)?|per cent|share|proportion|fraction|portion)|%) of\b"
LEAVING_OUT = r"\b(excluding|exclude|except|without|apart from|other than|not including|leaving out)\b"
BEFORE_TAX = r"\b(before|pre)[- ](income )?tax(es)?\b|\bebit(da)?\b"
SEVERAL = r"\b(second|third|fourth|2nd|3rd|4th)\b|\btop (\d+|two|three|four|five)\b"
NUMBERS = {word: i for i, word in enumerate("one two three four five six seven eight nine ten eleven twelve".split(), start=1)}
HELP = (
    "I didn’t find a figure in that question. I can answer questions such as “What was revenue in June?”, "
    "“Compare June and July sales”, “Which region has the highest costs?”, “What if rent rises 10%?” and "
    "“Will revenue grow next year?”"
)


# ---- Reading the question ----


def _measures(text):
    """The figures a question mentions, in the order it mentions them."""
    found = []
    for figure, pattern in MEASURE_WORDS:
        for match in re.finditer(pattern, text):
            found.append((match.start(), figure))
        text = re.sub(pattern, lambda m: "#" * len(m[0]), text)
    named = list(dict.fromkeys(figure for _, figure in sorted(found)))
    # "spend on marketing" and "did profit grow" each mean one figure, not two
    if any(figure in COSTS or figure == "operatingCosts" for figure in named) and "expenses" in named:
        named.remove("expenses")
    if "grow" in named:
        others = [figure for figure in named if figure != "grow"]
        named = others or ["revenueGrowth"]
    return named


def _named(text, names):
    """The segments or regions a question mentions, in order, and the text without them."""
    found = []
    for name in sorted(names, key=len, reverse=True):
        pattern = rf"(?<!\w){re.escape(' '.join(name.casefold().split()))}(?!\w)"
        for match in re.finditer(pattern, text):
            found.append((match.start(), name))
        text = re.sub(pattern, lambda m: "#" * len(m[0]), text)
    return list(dict.fromkeys(name for _, name in sorted(found))), text


def _periods(text, scope):
    """The (start, months) of each period a question mentions. None at all means the one on screen."""
    ledger = scope.ledger
    this_year = words.year_of(scope.start) * 12 + words.APRIL
    lone = re.findall(rf"\b{YEAR}\b", text)

    def month_at(match):
        i = next(i for i, name in enumerate(MONTH_WORDS) if name.startswith(match[0][:3]))
        after = re.match(rf" ({YEAR})\b", text[match.end() :])
        year = after[1] if after else lone[0] if len(lone) == 1 else None
        if year:
            return int(year) * 12 + i
        inside = [m for m in scope.months if m % 12 == i]
        known = [m for m in ledger.months if m % 12 == i]
        return (inside or known or [scope.start])[-1]

    months = sorted([*re.finditer(MONTH, text), *re.finditer(MAY, text)], key=lambda m: m.start())
    if months:
        if len(months) == 2 and re.fullmatch(rf"( {YEAR})? ?(to|-|–|until|till|through) ?", text[months[0].end() : months[1].start()]):
            start, end = month_at(months[0]), month_at(months[1])
            return [(start, end - start + 1 if start <= end < start + 120 else (end - start) % 12 + 1)]
        if len(months) == 1 and re.search(r"\bsince $", text[: months[0].start()]):
            start = month_at(months[0])
            return [(start, max(1, ledger.months[-1] - start + 1))]
        return list(dict.fromkeys((month_at(m), 1) for m in months))

    past = not re.search(VERSUS + r"|\b(than|from|since)\b", text)
    # "Last month" is the latest one in the ledger, whatever the date is today.
    final = ledger.months[-1]
    if past and re.search(r"\b(this|current|last|latest|previous) month\b", text):
        return [(final, 1)]
    if past and re.search(r"\b(this|current|last|latest|previous) quarter\b", text):
        return [(final - final % 3, 3)]
    recent = past and re.search(rf"\b(?:last|past|previous|latest) (\d{{1,2}}|{'|'.join(NUMBERS)}) months\b", text)
    if recent and (length := NUMBERS.get(recent[1]) or int(recent[1])):
        return [(final - length + 1, length)]
    before = 12 if past and re.search(r"\b(last|previous) year\b", text) else 0
    half = re.search(r"\bh([12])\b|\b(first|second) half\b", text)
    if half:
        base = int(lone[0]) * 12 + words.APRIL if len(lone) == 1 else this_year - before
        return [(base + (6 if half[1] == "2" or half[2] == "second" else 0), 6)]
    text = re.sub(r"\b(first|second|third|fourth) quarter\b", lambda m: f"q{['first', 'second', 'third', 'fourth'].index(m[1]) + 1}", text)
    quarters = list(re.finditer(rf"\bq([1-4])(?: (?:of )?(?:fy ?)?({YEAR}))?", text))
    if quarters:
        found = []
        for q in quarters:
            year = q[2] or (lone[0] if len(lone) == 1 else None)
            base = int(year) * 12 + words.APRIL if year else this_year - before
            found.append((base + 3 * (int(q[1]) - 1), 3))
        return list(dict.fromkeys(found))
    years = re.findall(rf"\b(?:fy ?)?({YEAR})(?:[-–/](?:20)?\d\d)?\b", text)
    if years:
        return [(int(year) * 12 + words.APRIL, 12) for year in dict.fromkeys(years)]
    return [(this_year - 12, 12)] if before else []


# ---- What an answer rests on ----


def _basis(asked, named, measures, over=None, period=None):
    """The period, the filters and the accounts behind an answer, so that a wrong one can be spotted."""
    ledger, parts = asked.ledger, [period or asked.name]
    for by, names in (("segment", ledger.segments), ("region", ledger.regions)):
        value = getattr(asked, by)
        if not names:
            continue
        if over == by:
            parts.append(f"each {by} separately")
        elif value is None:
            parts.append(f"all {by}s")
        else:
            parts.append(f"{by} {value or 'not given'}{'' if by in named else ' (a filter is on)'}")
    notes = [f"Covers {', '.join(parts)}."]
    lines = {line for measure in measures for line in figures.BEHIND.get(measure, [])}
    frame = ledger.frame[ledger.usable]
    sorted_as = []
    for title, members in (("revenue", ["revenue"]), ("costs", list(COSTS))):
        members = [line for line in members if line in lines]
        accounts = sorted(set(frame.loc[frame["line"].isin(members), "account"]), key=str.casefold)
        if accounts:
            title = NAMES[members[0]] if len(members) == 1 else title
            more = [f"{len(accounts) - 4} more"] if len(accounts) > 5 else []
            if [a.casefold() for a in accounts] == [title.casefold()]:
                continue  # "Marketing as marketing" says nothing
            sorted_as.append(f"{listed([*(accounts[:4] if more else accounts), *more])} as {title}")
    if sorted_as:
        notes.append(f"Counts {'; '.join(sorted_as)}. If an account is in the wrong place, change it on Data import.")
    if ledger.unused["account"]:
        notes.append("Some accounts aren’t sorted yet, so their amounts are left out.")
    return notes


def _verb(figure):
    return "were" if figure in PLURAL else "was"


def _value(figure, value):
    return "not available" if value is None else show(figure, value)


# ---- Answers ----


def answer(scope, question):
    """Returns {"text", "points", "notes", "future", "scope"}. "scope" can be opened in Explain this figure."""
    text = " ".join(question.casefold().replace("’", "'").split())
    ledger = scope.ledger

    def reply(said, points=(), notes=(), future=False, where=None, figure=None):
        figure = "grossProfit" if figure == "grossMargin" else figure
        opens = where and figure and {
            "figure": figure, "start": where.start, "length": where.length, "segment": where.segment, "region": where.region,
        }  # fmt: skip
        return {"text": said, "points": list(points), "notes": list(notes), "future": future, "scope": opens or None}

    if not ledger.months:
        return reply("The ledger has no entries that DataLens can use yet.")
    segments, plain = _named(text, ledger.segments)
    regions, plain = _named(plain, ledger.regions)
    measures = _measures(plain)
    periods = _periods(plain, scope)
    named = {by for by, names in (("segment", segments), ("region", regions)) if names}

    def scoped(period=None, segment=None, region=None):
        return figures.Scope(
            ledger,
            *(period or (periods[0] if periods else (scope.start, scope.length))),
            segment=segment or (segments[0] if segments else scope.segment),
            region=region or (regions[0] if regions else scope.region),
        )

    asked = scoped()
    measure = measures[0] if measures else None

    if re.search(WHAT_IF, plain) or (re.search(r"\b(if|were to|would)\b", plain) and _size(plain)):
        return _what_if(asked, [m for m in measures if m in TESTABLE], plain, named, reply)
    if re.search(LEAVING_OUT, plain) and (named or measures):
        return reply("DataLens can’t leave something out of a figure. To see each part on its own, ask a question such as “Revenue by region”.")
    if re.search(ADVICE, plain):
        return _advice(asked, measure, plain, named, reply)
    if re.search(FUTURE, plain):
        return _forecast(asked, measure, plain, periods, named, reply)
    if not asked.active:
        first, last = ledger.months[0], ledger.months[-1]
        return reply(f"The ledger has no entries for {asked.name}. It covers {words.period_name(first, last - first + 1)}.")

    versus = re.search(VERSUS, plain)
    ranking = -1 if re.search(LEAST, plain) else 1 if re.search(MOST, plain) else 0
    if measure == "netProfit" and re.search(LOSS, plain) and not re.search(r"\bprofit", plain):
        ranking = -ranking  # the biggest loss is the lowest profit
    kind = _kind(plain)
    if len(segments) > 1 and len(regions) > 1:
        return reply("Compare either segments or regions in one question, such as “Compare " + " and ".join(regions[:2]) + " sales”.")
    for by, names in (("segment", segments), ("region", regions)):
        if len(names) > 1:
            return _compare([(name, scoped(**{by: name})) for name in names], measures, named, by, reply)
    if len(periods) > 1:
        return _compare([(words.period_name(*p), scoped(p)) for p in periods], measures, named, "period", reply)

    if measure == "netProfit" and re.search(BEFORE_TAX, plain):
        points = [_sentence(asked, figure) for figure in ("netProfit", "tax")]
        return reply(
            f"DataLens only shows profit after tax. Adding income tax back to net profit gives the profit before it. For {asked.name}{_where(asked)}:",
            points, _basis(asked, named, ["netProfit"]), where=asked, figure="netProfit",
        )  # fmt: skip
    if re.search(SHARE, plain) and (said := _share(asked, measures, plain)):
        return reply(said, notes=_basis(asked, named, ["netProfit"]), where=asked, figure=next(m for m in measures if m != "revenue"))
    if re.search(AVERAGE, plain) and kind in (None, "month", "cost") and (measure in TESTABLE or measure in ("netProfit", "grossProfit", "operatingProfit")):
        total = asked.now[measure]
        if total is not None:
            count = len(asked.active)
            said = (
                f"{_capital(NAMES[measure])} averaged {rupees(total / count)} a month in {asked.name}{_where(asked)}: "
                f"{rupees(total)} over {count} {'month' if count == 1 else 'months'} with entries."
            )
            return reply(said, notes=_basis(asked, named, [measure]), where=asked, figure=measure)
    over = re.search(r"\b(?:which|what|best|worst|highest|lowest|strongest|weakest) (?:financial )?(quarter|year)\b", plain)
    if over and (ranking or re.search(r"\b(higher|lower|better|worse)\b", plain)) and kind is None and not periods:
        sides = _spans(scoped, asked, over[1])
        if len(sides) > 1:
            return _compare(sides, [measure or "netProfit"], named, "period", reply)
    if ranking and re.search(SEVERAL, plain) and kind == "cost" and (measure in ("expenses", None) or measure in COSTS):
        ranked = sorted([(asked.now[c], c) for c in COSTS if asked.now[c] is not None], reverse=True)
        points = [f"{_capital(NAMES[cost])}: {rupees(value)}" for value, cost in ranked]
        return reply(f"Costs in {asked.name}{_where(asked)}, the largest first:", points, _basis(asked, named, ["expenses"]), where=asked, figure="expenses")
    if ranking and re.search(SEVERAL, plain) and kind in ("month", "segment", "region"):
        return _which(asked, kind, measure or "netProfit", ranking, named, reply, everything=True)
    if kind == "month" and not ranking and measure == "netProfit" and re.search(LOSS, plain):
        losses = [(month, value) for value, month in _by_month(asked, "netProfit") if value < 0]
        said = "These months made a loss" if losses else "No month made a loss"
        points = [f"{words.month_name(month)}: {rupees(value)}" for month, value in losses]
        return reply(f"{said} in {asked.name}{_where(asked)}{':' if losses else '.'}", points, _basis(asked, named, ["netProfit"]), where=asked, figure="netProfit")
    if kind == "month" and not ranking and measure and re.search(r"\b(by|per|each|every) month", plain):
        return _which(asked, kind, measure, 0, named, reply, everything=True)
    if kind in ("segment", "region") and (ranking or versus or re.search(rf"\b(by|per|each|every|which) {kind}", plain)):
        return _which(asked, kind, measure or "netProfit", ranking, named, reply, everything=not ranking)
    if kind == "month" and ranking:
        return _which(asked, kind, measure or "netProfit", ranking, named, reply)
    if ranking and kind == "cost" and (measure in ("expenses", None) or measure in COSTS):
        ranked = sorted([(asked.now[c], c) for c in COSTS if asked.now[c] is not None], reverse=True)
        if ranked:
            value, cost = ranked[0] if ranking > 0 else ranked[-1]
            said = f"In {asked.name}{_where(asked)}, the {'largest' if ranking > 0 else 'smallest'} cost was {NAMES[cost]}, at {rupees(value)}."
            return reply(said, notes=_basis(asked, named, ["expenses"]), where=asked, figure=cost)

    if re.search(r"\b(why|reasons?|causes?|caused|explain|what changed|happened)\b", plain):
        figure = measure if measure in ("revenue", "expenses") or measure in COSTS else "netProfit"
        said, compared = _why(asked, figure)
        caution = ["These are the largest movements in the ledger. They don’t prove what caused the change."] if compared else []
        return reply(said, notes=[*caution, *_basis(asked, named, [figure])], where=asked, figure=figure)

    if re.search(HEALTH, plain) and measure is None:
        points = observe(asked)
        return reply(
            f"DataLens can’t judge the business as a whole. These are the main points for {asked.name}{_where(asked)}:",
            points, _basis(asked, named, ["netProfit"]), where=asked, figure="netProfit",
        )  # fmt: skip
    if measure is None and versus:
        measures = ["revenue", "expenses", "netProfit"]
    if len(measures) > 1 and (versus or re.search(r"\band\b|,", plain)):
        points = [_sentence(asked, figure) for figure in measures]
        return reply(f"For {asked.name}{_where(asked)}:", points, _basis(asked, named, measures), where=asked, figure=measures[-1])
    if measure is None:
        if periods or named:
            points = [_sentence(asked, figure) for figure in ("revenue", "expenses", "netProfit")]
            return reply(f"For {asked.name}{_where(asked)}:", points, _basis(asked, named, ["netProfit"]), where=asked, figure="netProfit")
        return reply(HELP)
    known = asked.now.get(measure) is not None
    return reply(_sentence(asked, measure, full=True), notes=_basis(asked, named, [measure]), where=asked if known else None, figure=measure)


def _where(scope):
    return "".join(f", {name}" for name in (scope.segment, scope.region) if name)


def _sentence(scope, figure, full=False):
    """One figure, and how it changed from the year before."""
    value = scope.now.get(figure)
    place = f" for {scope.name}{_where(scope)}" if full else ""
    if value is None:
        why = figures.reasons(scope.ledger, scope.now, scope.before).get(figure, "It isn’t in the ledger")
        return f"{_capital(NAMES[figure])} {'aren’t' if figure in PLURAL else 'isn’t'} available{place}. {_capital(why)}."
    said = f"{_capital(NAMES[figure])}{place} {_verb(figure)} {show(figure, value)}."
    if scope.before and scope.before.get(figure) is not None and figure not in IN_PERCENT:
        said += f" {'They' if figure in PLURAL else 'It'} {_change(value, scope.before[figure])} compared with {_earlier_name(scope)}."
    return said


def _share(scope, measures, text):
    """"Salaries were 9.5% of revenue", or None when a question doesn't name both the part and the whole."""
    whole = "revenue" if "revenue" in measures else "expenses" if re.search(r"\b(costs?|expenses?|spending|spend)\b", text) else None
    part = next((m for m in measures if m not in ("revenue", "expenses") and m not in IN_PERCENT and m in scope.now), None)
    if not whole or not part or whole == "expenses" and part not in (*COSTS, "operatingCosts"):
        return None
    value, total = scope.now[part], scope.now[whole]
    if value is None or not total or total < 0:
        return None
    return f"{_capital(NAMES[part])} {_verb(part)} {percent(100 * value / total)} of {NAMES[whole]} in {scope.name}{_where(scope)}: {rupees(value)} of {rupees(total)}."


def _spans(scoped, asked, over):
    """Every quarter of the period, or every year of the ledger, that has entries."""
    months = asked.ledger.months
    if over == "quarter":
        starts, length = sorted({m - m % 3 for m in asked.active}), 3
    else:
        starts, length = [year * 12 + words.APRIL for year in range(words.year_of(months[0]), words.year_of(months[-1]) + 1)], 12
    sides = [(words.period_name(start, length), scoped((start, length))) for start in starts]
    return [side for side in sides if side[1].active]


def _kind(text):
    """Whether a question is about months, segments, regions or kinds of cost."""
    found = re.search(r"\b(?:which|what|by|per|each|every|compare|most|least|\w+est|best|worst|top)\b.*?\b(months?|segments?|regions?|costs?|expenses?|accounts?)\b(?: (month|segment|region)s?\b)?", text)
    if not found:
        return None
    # "Which cost is highest in each region" is still about regions, and so is "the highest cost region"
    spread = re.search(r"\b(?:by|per|each|every) (month|segment|region)\b", text)
    word = (spread and spread[1]) or found[2] or found[1].rstrip("s")
    return "cost" if word in ("cost", "expense", "account") else word


def _compare(sides, measures, named, by, reply):
    """The same figures for two or more segments, regions or periods."""
    measures = measures or ["revenue", "netProfit"]
    empty = [name for name, side in sides if not side.active]
    if empty:
        return reply(f"The ledger has no entries for {listed(empty)}, so there is nothing to compare.")
    points = []
    for figure in measures:
        found = [(name, side.now.get(figure)) for name, side in sides]
        said = f"{_capital(NAMES[figure])}: {listed(f'{name} {_value(figure, value)}' for name, value in found)}."
        known = [(value, name) for name, value in found if value is not None]
        if len(known) > 1:
            (high, top), (low, bottom) = max(known), min(known)
            gap = high - low
            if show(figure, high) == show(figure, low):
                said += " They are the same."
            elif figure in IN_PERCENT:
                said += f" {top} is ahead of {bottom} by {percent(gap).rstrip('%')} percentage points."
            else:
                more = figures.growth(high, low)
                said += f" {top} is higher than {bottom} by {rupees(gap)}{f' ({percent(more)})' if more is not None else ''}."
        points.append(said)
    first = sides[0][1]
    if by == "period":
        intro, period = f"{_capital(listed(name for name, _ in sides))}{_where(first)}:", listed(name for name, _ in sides)
    else:
        intro, period = f"In {first.name}{''.join(f', {v}' for k, v in _filters(first).items() if v and k != by)}:", None
    notes = _basis(first, named, measures, by, period)
    if by == "period" and len({len(side.active) for _, side in sides}) > 1:
        notes.insert(0, "The ledger doesn’t cover the same number of months in each period.")
    return reply(intro, points, notes)


def _which(scope, kind, measure, ranking, named, reply, everything=False):
    """The month, segment or region with the most or least of a figure, or all of them in order."""
    if measure == "revenueGrowth":
        found = []
        if kind != "month":
            names = scope.ledger.segments if kind == "segment" else scope.ledger.regions
            sides = [(figures.Scope(scope.ledger, scope.start, scope.length, **{**_filters(scope), kind: name}), name) for name in names]
            found = sorted([(side.now[measure], name) for side, name in sides if side.now[measure] is not None], reverse=True)
    elif kind == "month":
        found = sorted(_by_month(scope, measure), reverse=True)
    else:
        found = _rank(scope, kind, measure)
    if not found:
        return reply(f"The ledger can’t show {NAMES[measure]} by {kind} for {scope.name}.")
    notes = _basis(scope, named, [measure], kind if kind != "month" else None)
    if kind != "month" and "" in figures._groups(scope.ledger, kind):
        notes.insert(0, f"Entries without a {kind} aren’t in this comparison.")
    other = "".join(f", {v}" for by, v in _filters(scope).items() if v and by != kind)
    if everything:
        if kind == "month":
            ordered = found if ranking else sorted(found, key=lambda pair: pair[1])
            found = [(value, words.month_name(month)) for value, month in ordered]
        return reply(f"{_capital(NAMES[measure])} by {kind} in {scope.name}{other}:", [f"{name}: {show(measure, value)}" for value, name in found], notes)
    value, name = found[0] if ranking > 0 else found[-1]
    if kind == "month":
        best = figures.Scope(scope.ledger, name, 1, **_filters(scope))
        name = words.month_name(name)
    else:
        best = figures.Scope(scope.ledger, scope.start, scope.length, **{**_filters(scope), kind: name})
    said = f"In {scope.name}{other}, {name} had the {'highest' if ranking > 0 else 'lowest'} {NAMES[measure]}, at {show(measure, value)}."
    return reply(said, notes=notes, where=best, figure=measure)


def _filters(scope):
    return {"segment": scope.segment, "region": scope.region}


# ---- Changes that haven't happened ----


def _size(text):
    """("percent" or "rupees", how much) that a question changes something by."""
    share = re.search(r"(\d+(?:\.\d+)?) ?(?:%|percent\b|per cent\b)", text)
    if share:
        return "percent", float(share[1])
    amount = re.search(r"(₹|\brs\.? ?|\binr ?)? ?(\d[\d,]*(?:\.\d+)?) ?(lakhs?|crores?|thousand|k)?\b", text)
    if amount and (amount[1] or amount[3]):
        times = {"l": 1e5, "c": 1e7, "t": 1e3, "k": 1e3}[amount[3][0]] if amount[3] else 1
        return "rupees", float(amount[2].replace(",", "")) * times
    for pattern, size in ((r"\bdoubl", 100), (r"\btripl", 200), (r"\bhal(f|ve)", 50)):
        if re.search(pattern, text):
            return "percent", size
    return None


def _what_if(scope, measures, text, named, reply):
    if not measures:
        return reply("DataLens can test a change in revenue or one cost. Name it and say how much, such as “What if salaries fall 10%?”")
    if len(measures) > 1:
        return reply("DataLens tests one change at a time. Ask about each on its own, such as “What if salaries fall 10%?”")
    # "Rises to ₹50,000" names the new amount, and "rises by ₹50,000" the change.
    target = re.search(r"\b(to|becomes|became) (about |around )?(?=₹|rs\b|inr\b|\d)", text)
    measure, size = measures[0], _size(text[target.end() :] if target else text)
    if size is None:
        return reply(f"Say how much {NAMES[measure]} would change, such as “What if {NAMES[measure]} {'rise' if measure in PLURAL else 'rises'} 10%?”")
    value, net = scope.now[measure], scope.now["netProfit"]
    if value is None or net is None:
        return reply(f"That can’t be tested, because {NAMES[measure]} or net profit isn’t available for {scope.name}{_where(scope)}.")
    if target:
        if size[0] == "percent":
            return reply(f"Say by how much {NAMES[measure]} would change, such as “What if {NAMES[measure]} {'rise' if measure in PLURAL else 'rises'} by 10%?”")
        after = net + (size[1] - value if measure == "revenue" else value - size[1])
        return reply(
            f"If {NAMES[measure]} {_verb(measure)} {rupees(size[1])} for the whole of {scope.name}{_where(scope)} instead of {rupees(value)}, "
            f"net profit would be {rupees(after)} instead of {rupees(net)}.",
            notes=_alone(measure, scope, named), future=True, where=scope, figure="netProfit",
        )  # fmt: skip
    down = bool(re.search(DOWN, text))
    if down == bool(re.search(UP, text)):
        return reply("Say whether it rises or falls, such as “What if salaries fall 10%?”")
    unit, much = size
    move = value * much / 100 if unit == "percent" else much
    if down and move > max(value, 0):
        return reply(f"{_capital(NAMES[measure])} for {scope.name}{_where(scope)} {_verb(measure)} {rupees(value)}, so {'they' if measure in PLURAL else 'it'} can’t fall by that much.")
    move = -move if down else move
    after = net + (move if measure == "revenue" else -move)
    by = percent(much) if unit == "percent" else rupees(much)
    return reply(
        f"If {NAMES[measure]} {'fell' if down else 'rose'} by {by} in {scope.name}{_where(scope)}, net profit would be {rupees(after)} instead of {rupees(net)}.",
        notes=_alone(measure, scope, named), future=True, where=scope, figure="netProfit",
    )  # fmt: skip


def _alone(measure, scope, named):
    return [
        f"This changes only {NAMES[measure]} and assumes that everything else stays the same. In a real business, other amounts would probably move too.",
        *_basis(scope, named, ["netProfit"]),
    ]


def _forecast(scope, measure, text, periods, named, reply):
    """Carries the last year's change forward, for at most the 12 months after the last entry."""
    ledger, last = scope.ledger, scope.ledger.months[-1]
    measure = {None: "netProfit", "revenueGrowth": "revenue"}.get(measure, measure)
    if measure not in TESTABLE and measure != "netProfit":
        return reply(f"DataLens can only project revenue, costs and net profit, not {NAMES[measure]}.")
    if periods:
        start, length = periods[0]
        while not re.search(YEAR, text) and start <= last:
            start += 12
    else:
        several = re.search(rf"\b(?:next|coming) (\d{{1,2}}|{'|'.join(NUMBERS)}) months\b", text)
        named_length = several and (NUMBERS.get(several[1]) or int(several[1]))
        length = named_length or 1 if named_length or re.search(r"\b(next|coming) month\b", text) else 3 if re.search(r"\b(next|coming) quarter\b", text) else 12
        start = last + 1
    if start <= last or start + length - 1 > last + 12:
        return reply(
            f"DataLens only projects the 12 months after the last entry, which is in {words.month_name(last)}. "
            "Anything further would be a guess."
        )
    recent, older = range(last - 11, last + 1), range(last - 23, last - 11)
    missing = {*recent, *older} - set(ledger.months)
    if missing:
        return reply(
            "There isn’t enough data for a projection. DataLens compares the last 12 months with the 12 before them, "
            f"and the ledger has no entries for {len(missing)} of those 24 months."
        )
    base = range(start - 12, start - 12 + length)
    steps, projected = [], {}
    for figure in ["revenue", "expenses"] if measure == "netProfit" else [measure]:
        new, old, same = (figures.calculate(ledger, months, **_filters(scope))[figure] for months in (recent, older, base))
        change = figures.growth(new, old)
        if change is None or same is None:
            return reply(f"There isn’t enough data for a projection, because {NAMES[figure]} can’t be compared over the last two years{_where(scope)}.")
        projected[figure] = same * (1 + change / 100)
        moved = "stayed the same" if percent(abs(change)) == "0.0%" else f"{'rose' if change > 0 else 'fell'} by {percent(abs(change))}"
        steps.append(
            f"{_capital(NAMES[figure])} {moved} over the last 12 months, compared with the 12 before. "
            f"The same change on {rupees(same)} in {words.period_name(base[0], length)} gives {rupees(projected[figure])}."
        )
    value = projected["revenue"] - projected["expenses"] if measure == "netProfit" else projected[measure]
    if measure == "netProfit":
        steps.append("Net profit is the projected revenue less the projected total expenses.")
    period = words.period_name(start, length)
    return reply(
        f"If the last year’s change simply continued, {NAMES[measure]} for {period}{_where(scope)} would be about {rupees(value)}.",
        steps,
        [
            "This only repeats a past change. It knows nothing about prices, customers or plans.",
            *_basis(scope, named, [measure], period=f"{words.period_name(older[0], 24)}, the last 24 months"),
        ],
        future=True, where=figures.Scope(ledger, base[0], length, **_filters(scope)), figure=measure,
    )  # fmt: skip


# ---- Advice and reasons ----


def _advice(scope, measure, text, named, reply):
    """What the ledger shows about something a person wants to change. The decision stays theirs."""
    if not scope.active or scope.now["revenue"] is None and scope.now["expenses"] is None:
        return reply(f"The ledger has no entries for {scope.name} to look at.")
    now, before, points = scope.now, scope.before, []

    def share(figures_, cost):
        return 100 * figures_[cost] / figures_["revenue"] if figures_ and figures_[cost] is not None and (figures_["revenue"] or 0) > 0 else None

    if measure in COSTS:
        if now[measure] is None:
            return reply(_sentence(scope, measure, full=True))
        points.append(_sentence(scope, measure))
        part, earlier = share(now, measure), share(before, measure)
        if part is not None:
            points.append(f"That is {percent(part)} of revenue" + (f", compared with {percent(earlier)} a year earlier." if earlier is not None else "."))
        points += _extremes(scope, measure, ("highest",))
        test = measure
    elif measure == "revenue":
        points.append(_sentence(scope, "revenue"))
        months = sorted(_by_month(scope, "revenue"))
        if len(months) > 1:
            (low, low_month), (high, high_month) = months[0], months[-1]
            points.append(f"{words.month_name(high_month)} had the highest revenue ({rupees(high)}) and {words.month_name(low_month)} the lowest ({rupees(low)}).")
        points += _extremes(scope, "revenue", ("highest", "lowest"))
        test = "revenue"
    else:
        costs = sorted([(now[c], c) for c in (RUNNING if measure == "operatingCosts" else COSTS) if now[c]], reverse=True)
        if costs and now["expenses"] and now["expenses"] > 0:
            points.append("The largest costs were " + listed(f"{NAMES[c]} ({rupees(v)}, {percent(100 * v / now['expenses'])} of costs)" for v, c in costs[:3]) + ".")
        if before:
            rises = sorted([(now[c] - before[c], c) for _, c in costs if before[c] is not None and now[c] > before[c]], reverse=True)[:2]
            if rises:
                points.append("The costs that rose most were " + listed(f"{NAMES[c]} (up {rupees(v)}{_grew(now[c], before[c])})" for v, c in rises) + ".")
            if None not in (now["revenue"], before["revenue"]):
                points.append(f"For comparison, revenue {_change(now['revenue'], before['revenue'])}.")
        if measure not in ("expenses", "operatingCosts"):
            points += _extremes(scope, "netProfit", ("lowest",))
        test = costs[0][1] if costs else "revenue"
    more = test == "revenue" or measure in COSTS and re.search(UP + r"|\b(hire|recruit|spend|invest)\b", text)
    way = "rise" if more else "fall"
    return reply(
        f"DataLens can’t make this decision for you, but this is what the ledger shows for {scope.name}{_where(scope)}:",
        points,
        [f"To test an idea, ask a question such as “What if {NAMES[test]} {way}{'' if test in PLURAL else 's'} 10%?”",
         *_basis(scope, named, [measure if measure in COSTS or measure == "revenue" else "netProfit"])],
        where=scope, figure=measure if measure in COSTS or measure in ("revenue", "expenses", "operatingCosts") else "netProfit",
    )  # fmt: skip


def _grew(now, before):
    size = figures.growth(now, before)
    return f" or {percent(size)}" if size is not None else ""


def _extremes(scope, figure, ends):
    """The segment and the region with the highest or lowest amount."""
    said = []
    for by in ("segment", "region"):
        ranked = _rank(scope, by, figure) if getattr(scope, by) is None else []
        if len(ranked) > 1:
            shown = [(ranked[0] if end == "highest" else ranked[-1], end) for end in ends]
            said.append(f"By {by}, " + listed(f"{name} had the {end} {NAMES[figure]} ({rupees(value)})" for (value, name), end in shown) + ".")
    return said


def _why(scope, figure):
    """Compares with the year before, or for one month with the month before, and names what moved.

    Also returns whether there was anything to compare with.
    """
    where = _where(scope)
    now, before, than = scope.now, scope.before, _earlier_name(scope)
    if before is None and scope.length == 1 and scope.start - 1 in scope.ledger.months:
        before, than = scope.month(scope.start - 1), words.month_name(scope.start - 1)
    if now[figure] is None:
        return f"{_capital(NAMES[figure])} {'aren’t' if figure in PLURAL else 'isn’t'} available for {scope.name}{where}.", False
    if before is None or before[figure] is None:
        said = f"The ledger doesn’t cover the same months a year earlier, so there is no change to explain for {scope.name}{where}."
        months = _by_month(scope, figure)
        if len(months) > 1:
            (high, high_month), (low, low_month) = max(months), min(months)
            said += (
                f" Within the period, {NAMES[figure]} was highest in {words.month_name(high_month)} ({rupees(high)})"
                f" and lowest in {words.month_name(low_month)} ({rupees(low)})."
            )
        return said, False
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
        return " ".join([said, *parts]), True
    lines = [*(["revenue"] if figure == "netProfit" else []), *COSTS]
    moves = [(line, now[line], before[line]) for line in lines if now[line] is not None and before[line] is not None]
    moves = sorted([m for m in moves if round(m[1]) != round(m[2])], key=lambda m: -abs(m[1] - m[2]))[:3]
    if moves:
        said += f" The largest movements: {listed(f'{NAMES[line]} {_change(a, b)}' for line, a, b in moves)}."
    return said, True
