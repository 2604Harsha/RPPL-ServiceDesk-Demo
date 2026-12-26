"""Automatic major Indian holidays and weekly offs for RPPL Service Desk."""

import calendar
import os
import re
from datetime import date, timedelta
from functools import lru_cache

import holidays
from holidays.constants import GOVERNMENT, OPTIONAL, PUBLIC


STATE_NAMES = {
    "IN": "India (national)",
    "AP": "Andhra Pradesh",
    "TS": "Telangana",
}


# A narrow, configurable allowlist. Match individual holiday names exactly;
# never treat an entire day or a longer festival label as another holiday.
# The keys remain stable across library name variations and SLA snapshots.
MAJOR_HOLIDAYS = {
    "BHOGI": ("Bhogi", ("Bhogi", "Bhogi Panduga")),
    "SANKRANTI": ("Sankranti", (
        "Makar Sankranti", "Makara Sankranti", "Sankranti",
    )),
    "REPUBLIC_DAY": ("Republic Day", ("Republic Day",)),
    "HOLI": ("Holi", ("Holi",)),
    "UGADI": ("Ugadi", ("Ugadi", "Yugadi")),
    "MAY_DAY": ("May Day", ("May Day", "Labour Day", "International Workers' Day")),
    "EID_UL_FITR": ("Ramzan (Eid-ul-Fitr)", (
        "Id-ul-Fitr", "Eid-ul-Fitr", "Eid al-Fitr", "Ramzan",
    )),
    "INDEPENDENCE_DAY": ("Independence Day", ("Independence Day",)),
    "GANESH_CHATURTHI": ("Ganesh Chaturthi", (
        "Ganesh Chaturthi", "Ganesh Chaturthi / Vinayak Chaturthi",
        "Vinayak Chaturthi", "Vinayaka Chavithi", "Vinayaka Chaturthi",
    )),
    "GANDHI_JAYANTI": ("Mahatma Gandhi Jayanti", (
        "Mahatma Gandhi's Jayanti", "Mahatma Gandhi Jayanti",
        "Gandhi Jayanti",
    )),
    "DUSSEHRA": ("Vijaya Dasami", ("Dussehra", "Vijayadashami", "Vijaya Dashami", "Vijaya Dasami")),
    "DIWALI": ("Deepavali", ("Diwali", "Diwali (Deepavali)", "Deepavali")),
    "CHRISTMAS": ("Christmas", ("Christmas", "Christmas Day")),

    # Available if RPPL approves any additional major holidays in the future.
    "NEW_YEAR": ("New Year's Day", ("New Year's Day",)),
    "MAHA_SHIVARATRI": ("Maha Shivaratri", ("Maha Shivaratri", "Mahashivaratri")),
    "GOOD_FRIDAY": ("Good Friday", ("Good Friday",)),
    "RAM_NAVAMI": ("Sri Rama Navami", ("Ram Navami", "Sri Rama Navami")),
    "BAKRID": ("Bakrid", ("Id-ul-Zuha (Bakrid)", "Eid al-Adha", "Bakrid")),
}

# Exactly the company calendar supplied by the user, plus Deepavali.
# Codes not in this default allowlist (e.g. Holi and Ramzan) remain optional.
DEFAULT_MAJOR_HOLIDAY_CODES = (
    "BHOGI", "SANKRANTI", "REPUBLIC_DAY", "UGADI", "MAY_DAY",
    "INDEPENDENCE_DAY", "GANESH_CHATURTHI", "GANDHI_JAYANTI",
    "DUSSEHRA", "DIWALI", "CHRISTMAS",
)

# The user supplied RPPL's 2026 dates. Use those for AP/TS, even where a
# government date differs. No recurring hardcoded festival dates: other
# years come from the library and the fixed/relative rules below.
RPPL_HOLIDAY_OVERRIDES = {
    2026: {
        "BHOGI": (1, 14),
        "SANKRANTI": (1, 15),
        "REPUBLIC_DAY": (1, 26),
        "UGADI": (3, 19),
        "MAY_DAY": (5, 1),
        "INDEPENDENCE_DAY": (8, 15),
        "GANESH_CHATURTHI": (9, 14),
        "GANDHI_JAYANTI": (10, 2),
        "DUSSEHRA": (10, 20),
        "CHRISTMAS": (12, 25),
    }
}

# Public holiday labels are kept compatible with the existing API/CSS.
NATIONAL_HOLIDAY_CODES = {
    "REPUBLIC_DAY", "INDEPENDENCE_DAY", "GANDHI_JAYANTI",
}


def configured_major_holiday_codes():
    """Names are set once; dates generate automatically for each year."""
    raw = os.getenv("HOLIDAY_MAJOR_CODES")
    if raw is None:
        return DEFAULT_MAJOR_HOLIDAY_CODES
    codes = tuple(dict.fromkeys(
        code.strip().upper() for code in raw.split(",") if code.strip()
    ))
    invalid = sorted(set(codes) - set(MAJOR_HOLIDAYS))
    if invalid:
        raise ValueError("Unknown HOLIDAY_MAJOR_CODES: " + ", ".join(invalid))
    return codes


def _name_key(value):
    # Normalize punctuation/case without accepting prefixes or partial matches.
    return re.sub(r"[^a-z0-9]+", "", str(value).casefold())


def normalize_holiday_state(value):
    """Use TS internally; accept the Telangana alias TG."""
    value = str(value or "").strip().upper()
    if value == "TG":
        value = "TS"

    if value not in STATE_NAMES:
        raise ValueError("Holiday state must be IN, AP or TS.")

    return value


def configured_holiday_state():
    return normalize_holiday_state(os.getenv("HOLIDAY_STATE", "AP"))


def state_for_location(location):
    """Recognize explicit state names/codes in existing profile locations."""
    value = str(location or "")
    matches = set()
    if re.search(r"(?<![A-Za-z])(?:Andhra\s+Pradesh|AP)(?![A-Za-z])", value, re.I):
        matches.add("AP")
    if re.search(r"(?<![A-Za-z])(?:Telangana|TS|TG)(?![A-Za-z])", value, re.I):
        matches.add("TS")

    # Free-text city/site names are not reliably mappable to a state.
    return matches.pop() if len(matches) == 1 else configured_holiday_state()


@lru_cache(maxsize=64)
def _holiday_calendar(year, state, category):
    """Cache each year/state/source separately; no mutation by callers."""
    return holidays.country_holidays(
        "IN",
        subdiv=None if state == "IN" else state,
        years=year,
        categories=category,
        language="en_IN",
        expand=False,
    )


def _codes_or_default(codes):
    return (
        configured_major_holiday_codes()
        if codes is None else tuple(codes)
    )


@lru_cache(maxsize=128)
def _major_calendar(year, state, codes):
    """Map selected holiday names to dates, preferring local official sources.

    Optional sources are used only for explicitly selected names missing
    from public/government data. This avoids adding extra festival days
    or unrelated holidays. All cached values are immutable tuples.
    """
    state = normalize_holiday_state(state)
    categories = (PUBLIC,) if state == "IN" else (PUBLIC, GOVERNMENT, OPTIONAL)
    remaining = set(codes)
    by_day = {}

    def add_holiday(day, code, kind):
        by_day.setdefault(day, set()).add((kind, MAJOR_HOLIDAYS[code][0]))

    # Company-specific 2026 dates take precedence over library dates.
    # The IN (national) selector still omits region-only festivals.
    if state in ("AP", "TS"):
        for code, (month, number) in RPPL_HOLIDAY_OVERRIDES.get(year, {}).items():
            if code not in remaining:
                continue
            kind = "public" if code in NATIONAL_HOLIDAY_CODES or code == "CHRISTMAS" else "state"
            add_holiday(date(year, month, number), code, kind)
            remaining.remove(code)

    # May Day has a fixed annual date even when the source does not list it.
    if "MAY_DAY" in remaining and state in ("AP", "TS"):
        add_holiday(date(year, 5, 1), "MAY_DAY", "state")
        remaining.remove("MAY_DAY")

    for category in categories:
        if not remaining:
            break

        source = _holiday_calendar(year, state, category)
        aliases = {
            _name_key(alias): code
            for code in remaining
            for alias in MAJOR_HOLIDAYS[code][1]
        }
        found = set()

        for day in sorted(source):
            for source_name in source.get_list(day):
                code = aliases.get(_name_key(source_name))
                if code is None:
                    continue

                kind = "public" if category == PUBLIC else "state"
                add_holiday(day, code, kind)
                found.add(code)

        # Prefer a public date, otherwise the state government date, and
        # finally the optional date. Do not add lower-priority duplicates.
        remaining.difference_update(found)

    # Telangana's library data can omit Bhogi. The Telugu festival is
    # observed on the day before Sankranti. Use the same holiday calendar's
    # Sankranti date, never a fixed date, where Bhogi is not supplied.
    if "BHOGI" in remaining and state in ("AP", "TS"):
        if "SANKRANTI" in codes:
            sankranti_dates = [
                day for day, labels in by_day.items()
                if any(name == MAJOR_HOLIDAYS["SANKRANTI"][0] for _, name in labels)
            ]
        else:
            sankranti_dates = list(_major_calendar(year, state, ("SANKRANTI",)))

        for day in sankranti_dates:
            bhogi = day - timedelta(days=1)
            if bhogi.year == year:
                add_holiday(bhogi, "BHOGI", "state")

    return {
        day: tuple(sorted(labels))
        for day, labels in by_day.items()
    }


def public_holiday_names(day, state, codes=None):
    records = _major_calendar(
        day.year, normalize_holiday_state(state), _codes_or_default(codes)
    )
    return [name for kind, name in records.get(day, ()) if kind == "public"]


def state_holiday_names(day, state, codes=None):
    records = _major_calendar(
        day.year, normalize_holiday_state(state), _codes_or_default(codes)
    )
    return [name for kind, name in records.get(day, ()) if kind == "state"]


def is_auto_holiday(day, state, codes=None):
    """Only the selected major holidays are automatically detected."""
    return day in _major_calendar(
        day.year, normalize_holiday_state(state), _codes_or_default(codes)
    )


def is_legacy_auto_holiday(day, state):
    """For older stored, unfiltered SLA snapshots outside their saved years."""
    state = normalize_holiday_state(state)
    return day in _holiday_calendar(day.year, state, PUBLIC) or (
        state != "IN" and day in _holiday_calendar(day.year, state, GOVERNMENT)
    )


def automatic_holiday_dates(year, state, codes=None):
    """Return only selected major dates for SLA snapshots."""
    return sorted(
        day.isoformat()
        for day in _major_calendar(
            year, normalize_holiday_state(state), _codes_or_default(codes)
        )
    )


def weekly_off_name(day, config):
    if day.weekday() not in config["weekdays"]:
        return f"{day.strftime('%A')} - Weekly Off"

    if (
        config["second_saturday_off"]
        and day.weekday() == 5
        and 8 <= day.day <= 14
    ):
        return "Second Saturday - Weekly Off"

    return None


def get_month_holidays(year, month, state, config):
    """Merge sources into one record per date, preserving overlaps."""
    state = normalize_holiday_state(state)
    company_dates = set(config.get("company_holidays", config["holidays"]))
    codes = config.get("major_holiday_codes")
    items = []

    for number in range(1, calendar.monthrange(year, month)[1] + 1):
        day = date(year, month, number)
        public = public_holiday_names(day, state, codes)
        government = state_holiday_names(day, state, codes)
        weekly = weekly_off_name(day, config)
        company = day.isoformat() in company_dates

        labels = []
        if public:
            labels.append({"type": "public", "name": "; ".join(public)})
        if government:
            labels.append({"type": "state", "name": "; ".join(government)})
        if company:
            labels.append({"type": "company", "name": "Company Holiday"})
        if weekly:
            labels.append({"type": "weekly", "name": weekly})

        if labels:
            items.append({
                "date": day.isoformat(),
                "labels": labels,
            })

    return {
        "year": year,
        "month": month,
        "state": state,
        "state_name": STATE_NAMES[state],
        "items": items,
    }
