"""Calendar-aware SLA clock. All stored datetimes are UTC."""
import os
from datetime import datetime, timedelta, timezone, time, date
from zoneinfo import ZoneInfo

UTC = timezone.utc
TERMINAL = {"resolved", "closed", "archived", "rejected", "cancelled", "canceled"}
RESPONSE = {"in progress", "pending user", "on hold", "resolved", "closed"}


def utc(value):
    if value is None:
        return None
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def status_key(value):
    return str(value or "").strip().lower()


def calendar_config():
    """Snapshot the company calendar so changing env vars does not change old cycles."""
    config = {
        "timezone": os.getenv("SLA_TIMEZONE", "Asia/Kolkata"),
        "start": os.getenv("SLA_WORK_START", "09:30"),
        "end": os.getenv("SLA_WORK_END", "18:00"),
        "weekdays": sorted({int(x) for x in os.getenv("SLA_WORK_WEEKDAYS", "0,1,2,3,4,5").split(",") if x.strip()}),
        "second_saturday_off": os.getenv("SLA_SECOND_SATURDAY_OFF", "true").lower() in {"true", "1", "yes"},
        "holidays": sorted({date.fromisoformat(x.strip()).isoformat() for x in os.getenv("SLA_HOLIDAYS", "").split(",") if x.strip()}),
    }
    ZoneInfo(config["timezone"])
    if not config["weekdays"] or not all(0 <= i <= 6 for i in config["weekdays"]):
        raise ValueError("SLA_WORK_WEEKDAYS must contain weekdays 0 (Mon) through 6 (Sun)")
    if time.fromisoformat(config["start"]) >= time.fromisoformat(config["end"]):
        raise ValueError("SLA_WORK_START must be earlier than SLA_WORK_END")
    return config


def work_window(day, cal):
    if (day.weekday() not in cal["weekdays"] or day.isoformat() in cal["holidays"]
            or (cal["second_saturday_off"] and day.weekday() == 5 and 8 <= day.day <= 14)):
        return None
    tz = ZoneInfo(cal["timezone"])
    return (datetime.combine(day, time.fromisoformat(cal["start"]), tz).astimezone(UTC),
            datetime.combine(day, time.fromisoformat(cal["end"]), tz).astimezone(UTC))


def elapsed_seconds(start, end, policy):
    start, end = utc(start), utc(end)
    if not start or not end or end <= start:
        return 0.0
    if not policy.get("business_hours_only"):
        return (end - start).total_seconds()
    cal = policy["calendar"]
    tz = ZoneInfo(cal["timezone"])
    day, last = start.astimezone(tz).date(), end.astimezone(tz).date()
    result = 0.0
    while day <= last:
        window = work_window(day, cal)
        if window:
            result += max(0.0, (min(window[1], end) - max(window[0], start)).total_seconds())
        day += timedelta(days=1)
    return result


def add_seconds(start, seconds, policy):
    start = utc(start)
    seconds = max(0.0, float(seconds))
    if seconds == 0:
        return start
    if not policy.get("business_hours_only"):
        return start + timedelta(seconds=seconds)
    cal = policy["calendar"]
    tz = ZoneInfo(cal["timezone"])
    day = start.astimezone(tz).date()
    while True:
        window = work_window(day, cal)
        if window:
            beginning = max(start, window[0])
            available = max(0.0, (window[1] - beginning).total_seconds())
            if available >= seconds:
                return beginning + timedelta(seconds=seconds)
            seconds -= available
        day += timedelta(days=1)


def running_for(status, policy):
    status = status_key(status)
    return (status not in TERMINAL
            and not (status == "pending user" and policy.get("pause_on_pending_user"))
            and not (status == "on hold" and policy.get("pause_on_hold")))


def consumed(ticket, now):
    value = float(ticket.sla_clock_elapsed_seconds or 0)
    if ticket.sla_clock_running:
        value += elapsed_seconds(ticket.sla_clock_updated_at, now, ticket.sla_clock_policy)
    return value


def progress(ticket, now):
    """Calculate current clock without writing to the DB."""
    policy = ticket.sla_clock_policy
    if not policy or not ticket.sla_started_at or not ticket.sla_clock_updated_at:
        return None
    now = utc(now)
    spent = consumed(ticket, now)
    target = policy["resolution_minutes"] * 60
    response_target = policy["response_minutes"] * 60
    response_spent = (ticket.sla_response_elapsed_seconds
                      if ticket.sla_first_response_at else spent)
    response_spent = spent if response_spent is None else response_spent
    breached = spent >= target
    paused = not ticket.sla_clock_running and status_key(ticket.status) not in TERMINAL
    # Keep an already reached deadline; estimate future deadline from remaining work time.
    deadline = utc(ticket.sla_deadline)
    if not breached and status_key(ticket.status) not in TERMINAL:
        if ticket.sla_clock_running:
            deadline = add_seconds(ticket.sla_clock_updated_at,
                                   max(0, target - float(ticket.sla_clock_elapsed_seconds or 0)), policy)
        else:
            deadline = add_seconds(now, target - spent, policy)
    elif deadline is None:
        deadline = now
    return {
        "created_at": utc(ticket.sla_started_at),
        "sla_deadline": deadline,
        "sla_percentage": round(spent / target * 100, 4),
        "sla_breached": breached,
        "overdue_minutes": int(max(0, spent-target) // 60),
        "sla_elapsed_minutes": spent / 60,
        "sla_paused": paused,
        "sla_status": "Breached" if breached else "Paused" if paused else "At Risk" if spent/target >= .75 else "Within SLA",
        "response_minutes": policy["response_minutes"],
        "response_elapsed_minutes": response_spent / 60,
        "response_sla_breached": response_spent >= response_target if not ticket.sla_first_response_at else response_spent > response_target,
        "sla_first_response_at": utc(ticket.sla_first_response_at),
        "response_sla_status": ("Breached" if (response_spent > response_target if ticket.sla_first_response_at else response_spent >= response_target)
                                else "Met" if ticket.sla_first_response_at else "Paused" if paused else "Waiting"),
        "sla_evaluated_at": now,
        "sla_clock_anchor": utc(ticket.sla_clock_updated_at),
        "sla_clock_anchor_elapsed": float(ticket.sla_clock_elapsed_seconds or 0),
        "sla_clock_policy": policy,
    }


def evaluate_trigger(
    rule,
    progress,
):

    if progress is None or progress.get("sla_paused"):
        return None
    trigger = status_key(rule.trigger_type)
    policy = progress["sla_clock_policy"]
    spent = progress["sla_elapsed_minutes"]
    if trigger == "sla_breach":
        threshold = policy["resolution_minutes"]
        reason = "SLA Breached"
    elif trigger == "sla_percentage" and rule.trigger_percentage is not None:
        threshold = policy["resolution_minutes"] * rule.trigger_percentage / 100
        reason = f"SLA {rule.trigger_percentage}% Consumed"
    elif trigger == "elapsed_minutes" and rule.trigger_minutes is not None:
        threshold = rule.trigger_minutes
        reason = f"{threshold} SLA minutes elapsed"
    else:
        return None
    if spent < threshold:
        return None
    anchor_elapsed = progress["sla_clock_anchor_elapsed"]
    # Exact threshold within the current running segment; if already reached in
    # an older segment, expose the evaluation time (delivery log is authoritative).
    at = (add_seconds(progress["sla_clock_anchor"], threshold * 60 - anchor_elapsed, policy)
          if threshold * 60 >= anchor_elapsed else progress["sla_evaluated_at"])
    return {"escalation_reason": reason, "escalated_at": at}


