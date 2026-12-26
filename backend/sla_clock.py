"""Calendar-aware SLA clock. All stored datetimes are UTC."""

import os

from datetime import datetime, timedelta, timezone, time, date
from zoneinfo import ZoneInfo

from holiday_service import (
    automatic_holiday_dates,
    configured_holiday_state,
    configured_major_holiday_codes,
    is_auto_holiday,
    is_legacy_auto_holiday,
    normalize_holiday_state,
)


UTC = timezone.utc

TERMINAL = {
    "resolved",
    "closed",
    "archived",
    "rejected",
    "cancelled",
    "canceled",
}

RESPONSE = {
    "in progress",
    "pending user",
    "on hold",
    "resolved",
    "closed",
}


# ============================================================
# NORMALIZE UTC DATETIME
# ============================================================

def utc(value):

    if value is None:
        return None

    return (
        value.replace(tzinfo=UTC)
        if value.tzinfo is None
        else value.astimezone(UTC)
    )


def status_key(value):

    return str(value or "").strip().lower()


# ============================================================
# SLA BUSINESS CALENDAR
# ============================================================

def calendar_config():

    """Snapshot company calendar for each SLA cycle."""

    config = {
        "timezone": os.getenv(
            "SLA_TIMEZONE",
            "Asia/Kolkata",
        ),

        "start": os.getenv(
            "SLA_WORK_START",
            "09:30",
        ),

        "end": os.getenv(
            "SLA_WORK_END",
            "18:00",
        ),

        "weekdays": sorted({
            int(x)
            for x in os.getenv(
                "SLA_WORK_WEEKDAYS",
                "0,1,2,3,4,5",
            ).split(",")
            if x.strip()
        }),

        "second_saturday_off": os.getenv(
            "SLA_SECOND_SATURDAY_OFF",
            "true",
        ).lower() in {"true", "1", "yes"},

        "holidays": sorted({
            date.fromisoformat(x.strip()).isoformat()
            for x in os.getenv(
                "SLA_HOLIDAYS",
                "",
            ).split(",")
            if x.strip()
        }),
    }

    ZoneInfo(config["timezone"])

    if (
        not config["weekdays"]
        or not all(
            0 <= i <= 6
            for i in config["weekdays"]
        )
    ):
        raise ValueError(
            "SLA_WORK_WEEKDAYS must contain weekdays "
            "0 (Mon) through 6 (Sun)"
        )

    if (
        time.fromisoformat(config["start"])
        >= time.fromisoformat(config["end"])
    ):
        raise ValueError(
            "SLA_WORK_START must be earlier than SLA_WORK_END"
        )

    # Keep company-entered dates separate from automatic public holidays.
    config["company_holidays"] = list(config["holidays"])
    config["major_holiday_codes"] = list(configured_major_holiday_codes())

    # Opt in only after RPPL confirms that the selected major holidays
    # are non-working days for the support team.
    config["auto_public_holidays"] = os.getenv(
        "SLA_AUTO_PUBLIC_HOLIDAYS", "false"
    ).strip().lower() in {"true", "1", "yes"}

    if config["auto_public_holidays"]:
        configured_state = os.getenv("SLA_HOLIDAY_STATE", "").strip()
        state = (
            normalize_holiday_state(configured_state)
            if configured_state else configured_holiday_state()
        )
        config["holiday_state"] = state

        # Store a bounded multi-year snapshot in the existing "holidays"
        # field so existing consumers of the SLA policy see the same dates.
        # Cover prior-year assignments and deadlines that cross New Year.
        current_year = datetime.now(ZoneInfo(config["timezone"])).year
        years = list(range(current_year - 1, current_year + 3))
        detected = set()
        for year in years:
            detected.update(automatic_holiday_dates(
                year, state, config["major_holiday_codes"]
            ))

        config["automatic_holiday_years"] = years
        config["holidays"] = sorted(set(config["holidays"]) | detected)

    return config


# ============================================================
# WORKING HOURS WINDOW
# ============================================================

def work_window(day, cal):

    if (
        day.weekday() not in cal["weekdays"]

        or day.isoformat() in cal["holidays"]

        # Old stored policies have no automatic flag and keep their
        # original behavior. Beyond the snapshot, generate the specific
        # year on demand rather than treating it as holiday-free.
        or (
            cal.get("auto_public_holidays", False)
            and day.year not in cal.get("automatic_holiday_years", [])
            and (
                is_auto_holiday(day, cal["holiday_state"], cal["major_holiday_codes"])
                if "major_holiday_codes" in cal
                else is_legacy_auto_holiday(day, cal["holiday_state"])
            )
        )

        or (
            cal["second_saturday_off"]
            and day.weekday() == 5
            and 8 <= day.day <= 14
        )
    ):
        return None

    tz = ZoneInfo(cal["timezone"])

    return (
        datetime.combine(
            day,
            time.fromisoformat(cal["start"]),
            tz,
        ).astimezone(UTC),

        datetime.combine(
            day,
            time.fromisoformat(cal["end"]),
            tz,
        ).astimezone(UTC),
    )


# ============================================================
# CALCULATE ELAPSED SLA SECONDS
# ============================================================

def elapsed_seconds(start, end, policy):

    start = utc(start)

    end = utc(end)

    if not start or not end or end <= start:
        return 0.0

    # 24/7 SLA

    if not policy.get("business_hours_only"):

        return (end - start).total_seconds()

    # BUSINESS HOURS SLA

    cal = policy["calendar"]

    tz = ZoneInfo(cal["timezone"])

    day = start.astimezone(tz).date()

    last = end.astimezone(tz).date()

    result = 0.0

    while day <= last:

        window = work_window(day, cal)

        if window:

            result += max(
                0.0,
                (
                    min(window[1], end)
                    - max(window[0], start)
                ).total_seconds(),
            )

        day += timedelta(days=1)

    return result


# ============================================================
# ADD SLA WORKING SECONDS
# ============================================================

def add_seconds(start, seconds, policy):

    start = utc(start)

    seconds = max(
        0.0,
        float(seconds),
    )

    if seconds == 0:
        return start

    # 24/7 SLA

    if not policy.get("business_hours_only"):

        return start + timedelta(
            seconds=seconds
        )

    # BUSINESS HOURS SLA

    cal = policy["calendar"]

    tz = ZoneInfo(cal["timezone"])

    day = start.astimezone(tz).date()

    while True:

        window = work_window(day, cal)

        if window:

            beginning = max(
                start,
                window[0],
            )

            available = max(
                0.0,
                (
                    window[1] - beginning
                ).total_seconds(),
            )

            if available >= seconds:

                return beginning + timedelta(
                    seconds=seconds
                )

            seconds -= available

        day += timedelta(days=1)


# ============================================================
# CHECK IF SLA CLOCK SHOULD RUN
# ============================================================

def running_for(status, policy):

    status = status_key(status)

    return (
        status not in TERMINAL

        and not (
            status == "pending user"
            and policy.get("pause_on_pending_user")
        )

        and not (
            status == "on hold"
            and policy.get("pause_on_hold")
        )
    )


# ============================================================
# CALCULATE TOTAL SLA CONSUMED SECONDS
# ============================================================

def consumed(ticket, now):

    value = float(
        ticket.sla_clock_elapsed_seconds or 0
    )

    if ticket.sla_clock_running:

        value += elapsed_seconds(
            ticket.sla_clock_updated_at,
            now,
            ticket.sla_clock_policy,
        )

    return value


# ============================================================
# CALCULATE CURRENT SLA PROGRESS
# ============================================================

def progress(ticket, now):

    """Calculate current SLA clock without writing to DB."""

    policy = ticket.sla_clock_policy

    if (
        not policy

        or not ticket.sla_started_at

        or not ticket.sla_clock_updated_at
    ):
        return None

    now = utc(now)

    # ========================================================
    # ELAPSED TIME
    # ========================================================

    spent = consumed(ticket, now)

    # ========================================================
    # SLA TARGET
    # ========================================================

    target = policy["resolution_minutes"] * 60

    response_target = policy["response_minutes"] * 60

    # ========================================================
    # REMAINING TIME
    # ========================================================

    remaining_seconds = max(
        0.0,
        target - spent,
    )

    # ========================================================
    # OVERDUE TIME
    # ========================================================

    overdue_seconds = max(
        0.0,
        spent - target,
    )

    # ========================================================
    # SLA CONSUMED PERCENTAGE
    # ========================================================

    sla_percentage = round(
        (spent / target) * 100,
        4,
    )

    # ========================================================
    # FIRST RESPONSE SLA
    # ========================================================

    response_spent = (
        ticket.sla_response_elapsed_seconds
        if ticket.sla_first_response_at
        else spent
    )

    response_spent = (
        spent
        if response_spent is None
        else response_spent
    )

    # ========================================================
    # SLA BREACH AND PAUSE
    # ========================================================

    breached = spent >= target

    paused = (
        not ticket.sla_clock_running

        and status_key(ticket.status)
        not in TERMINAL
    )

    # ========================================================
    # SLA DEADLINE
    # ========================================================

    deadline = utc(
        ticket.sla_deadline
    )

    if (
        not breached

        and status_key(ticket.status)
        not in TERMINAL
    ):

        if ticket.sla_clock_running:

            deadline = add_seconds(
                ticket.sla_clock_updated_at,

                max(
                    0,
                    target - float(
                        ticket.sla_clock_elapsed_seconds
                        or 0
                    ),
                ),

                policy,
            )

        else:

            deadline = add_seconds(
                now,
                remaining_seconds,
                policy,
            )

    elif deadline is None:

        deadline = now

    # ========================================================
    # RESOLUTION SLA STATUS
    # ========================================================

    sla_status = (
        "Breached"
        if breached

        else "Paused"
        if paused

        else "At Risk"
        if spent / target >= 0.75

        else "Within SLA"
    )

    # ========================================================
    # RESPONSE SLA STATUS
    # ========================================================

    response_breached = (
        response_spent > response_target

        if ticket.sla_first_response_at

        else response_spent >= response_target
    )

    response_status = (
        "Breached"
        if response_breached

        else "Met"
        if ticket.sla_first_response_at

        else "Paused"
        if paused

        else "Waiting"
    )

    # ========================================================
    # RETURN SLA DATA
    # ========================================================

    return {

        "created_at": utc(
            ticket.sla_started_at
        ),

        "sla_deadline": deadline,

        # SLA CONSUMPTION

        "sla_percentage": sla_percentage,

        "sla_breached": breached,

        "sla_status": sla_status,

        "sla_paused": paused,

        # ELAPSED TIME

        "sla_elapsed_minutes": (
            spent / 60
        ),

        # REMAINING TIME — NEW

        "sla_remaining_minutes": (
            remaining_seconds / 60
        ),

        # OVERDUE TIME — NEW

        "sla_overdue_minutes": (
            overdue_seconds / 60
        ),

        # TOTAL RESOLUTION TARGET — NEW

        "sla_resolution_target_minutes": (
            target / 60
        ),

        # EXISTING OVERDUE FIELD
        # Preserved for escalation compatibility.

        "overdue_minutes": int(
            overdue_seconds // 60
        ),

        # FIRST RESPONSE SLA

        "response_minutes": policy[
            "response_minutes"
        ],

        "response_elapsed_minutes": (
            response_spent / 60
        ),

        "response_sla_breached": response_breached,

        "sla_first_response_at": utc(
            ticket.sla_first_response_at
        ),

        "response_sla_status": response_status,

        # CLOCK INFORMATION

        "sla_evaluated_at": now,

        "sla_clock_anchor": utc(
            ticket.sla_clock_updated_at
        ),

        "sla_clock_anchor_elapsed": float(
            ticket.sla_clock_elapsed_seconds
            or 0
        ),

        "sla_clock_policy": policy,
    }


# ============================================================
# EVALUATE ESCALATION RULE
# ============================================================

def evaluate_trigger(rule, progress):

    if (
        progress is None

        or progress.get("sla_paused")
    ):
        return None

    trigger = status_key(
        rule.trigger_type
    )

    policy = progress[
        "sla_clock_policy"
    ]

    spent = progress[
        "sla_elapsed_minutes"
    ]

    # ========================================================
    # SLA BREACH RULE
    # ========================================================

    if trigger == "sla_breach":

        threshold = policy[
            "resolution_minutes"
        ]

        reason = "SLA Breached"

    # ========================================================
    # SLA PERCENTAGE RULE
    # ========================================================

    elif (
        trigger == "sla_percentage"

        and rule.trigger_percentage is not None
    ):

        threshold = (
            policy["resolution_minutes"]

            * rule.trigger_percentage

            / 100
        )

        reason = (
            f"SLA {rule.trigger_percentage}% Consumed"
        )

    # ========================================================
    # ELAPSED TIME RULE
    # ========================================================

    elif (
        trigger == "elapsed_minutes"

        and rule.trigger_minutes is not None
    ):

        threshold = rule.trigger_minutes

        reason = (
            f"{threshold} SLA minutes elapsed"
        )

    else:

        return None

    if spent < threshold:

        return None

    # ========================================================
    # ESCALATION TIMESTAMP
    # ========================================================

    anchor_elapsed = progress[
        "sla_clock_anchor_elapsed"
    ]

    at = (

        add_seconds(

            progress["sla_clock_anchor"],

            threshold * 60 - anchor_elapsed,

            policy,
        )

        if threshold * 60 >= anchor_elapsed

        else progress["sla_evaluated_at"]
    )

    return {

        "escalation_reason": reason,

        "escalated_at": at,
    }
