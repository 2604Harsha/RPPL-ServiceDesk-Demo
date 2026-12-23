"""Integrate the SLA clock with existing approvals and ORM ticket mutations."""
from datetime import datetime, timezone
from sqlalchemy import event, inspect
from sqlalchemy.orm import Session
from models import Ticket, TicketHistory
from sla_clock import (
    utc, status_key, TERMINAL, RESPONSE, calendar_config, elapsed_seconds,
    add_seconds, consumed, running_for,
)


def approved(db, ticket):
    # Reuse the project's existing approval policy rather than guessing approval status.
    from approvals import approval_ready_query
    if ticket.id is None:
        return False
    with db.no_autoflush:
        return approval_ready_query(db.query(Ticket).filter(Ticket.id == ticket.id)).first() is not None


def policy_for(db, ticket):
    from service_management_runtime import get_applicable_sla, DEFAULT_SLA_MINUTES
    policy = get_applicable_sla(db, ticket.priority, ticket.department_id,
                               ticket.sub_department_id, ticket.category)
    resolution = policy.resolution_minutes if policy else DEFAULT_SLA_MINUTES.get(ticket.priority, 2880)
    return {
        "scope": [ticket.department_id, ticket.sub_department_id, ticket.category, ticket.priority],
        "policy_id": policy.id if policy else None,
        "resolution_minutes": resolution,
        "response_minutes": policy.response_minutes if policy else min(60, resolution),
        "business_hours_only": bool(policy and policy.business_hours_only),
        "pause_on_pending_user": policy.pause_on_pending_user if policy else True,
        "pause_on_hold": policy.pause_on_hold if policy else True,
        "calendar": calendar_config(),
    }


def clear_clock(ticket):
    ticket.sla_started_at = None
    ticket.sla_deadline = None
    ticket.sla_clock_policy = None
    ticket.sla_clock_updated_at = None
    ticket.sla_clock_elapsed_seconds = None
    ticket.sla_clock_running = None
    ticket.sla_first_response_at = None
    ticket.sla_response_elapsed_seconds = None


def sync_clock(db, ticket, now=None, previous_status=None, ready=None):
    """Call while holding the ticket row lock. No commit here."""
    now = utc(now or datetime.now(timezone.utc))
    status = status_key(ticket.status)
    ready = approved(db, ticket) if ready is None else ready
    policy = ticket.sla_clock_policy
    if not ready:
        # Pending/rejected approval has no new SLA cycle.
        if not policy and (ticket.sla_started_at or ticket.sla_deadline):
            clear_clock(ticket)
        elif policy and ticket.sla_clock_running:
            ticket.sla_clock_elapsed_seconds = consumed(ticket, now)
            ticket.sla_clock_updated_at = now
            ticket.sla_clock_running = False
        return False
    if not policy:
        if status in TERMINAL and previous_status is None:
            return False
        policy = policy_for(db, ticket)
        # Preserve the start of already-approved legacy tickets, if known.
        start = utc(ticket.sla_started_at or (ticket.created_at if ticket.sla_deadline else now))
        start = min(start or now, now)
        ticket.sla_started_at = start
        ticket.sla_clock_policy = policy
        ticket.sla_clock_elapsed_seconds = elapsed_seconds(start, now, policy)
        ticket.sla_clock_updated_at = now
        ticket.sla_clock_running = running_for(status, policy)
        ticket.sla_deadline = add_seconds(start, policy["resolution_minutes"] * 60, policy)
    else:
        scope = [ticket.department_id, ticket.sub_department_id, ticket.category, ticket.priority]
        scope_changed = scope != policy["scope"]
        running = running_for(status, policy)
        if scope_changed or running != bool(ticket.sla_clock_running):
            spent = consumed(ticket, now)
            if scope_changed:
                policy = policy_for(db, ticket)
                ticket.sla_clock_policy = policy
                running = running_for(status, policy)
            ticket.sla_clock_elapsed_seconds = spent
            ticket.sla_clock_updated_at = now
            ticket.sla_clock_running = running
            remaining = policy["resolution_minutes"] * 60 - spent
            # Preserve a reached deadline if same policy; new scope may change target.
            if remaining > 0 or scope_changed:
                ticket.sla_deadline = add_seconds(now, max(0, remaining), policy)
    if (not ticket.sla_first_response_at and previous_status is not None
            and status_key(previous_status) not in RESPONSE and status in RESPONSE):
        ticket.sla_first_response_at = now
        ticket.sla_response_elapsed_seconds = consumed(ticket, now)
    return True


def install_sla_lifecycle():
    """Also applies to ticket creation by the existing email ingestion code."""
    if event.contains(Session, "before_flush", _before_flush):
        return
    event.listen(Session, "before_flush", _before_flush)
    event.listen(Session, "after_flush_postexec", _after_flush)


def _before_flush(db, flush_context, instances):
    now = datetime.now(timezone.utc)
    history_ids = db.info.setdefault("sla_history_ticket_ids", set())
    for ticket in list(db.new):
        if isinstance(ticket, Ticket):
            clear_clock(ticket)
        elif isinstance(ticket, TicketHistory) and ticket.ticket_id:
            history_ids.add(ticket.ticket_id)
    for ticket in list(db.dirty):
        if not isinstance(ticket, Ticket):
            continue
        state = inspect(ticket)
        fields = ("status", "priority", "category", "department_id", "sub_department_id")
        if not any(state.attrs[name].history.has_changes() for name in fields):
            continue
        old = state.attrs.status.history.deleted
        previous = old[0] if old else None
        # Status edits are locked by the main ticket endpoints. Other integrations
        # should lock their ticket before changing its lifecycle.
        with db.no_autoflush:
            sync_clock(db, ticket, now, previous_status=previous)


def _after_flush(db, flush_context):
    # Approval routes normally write ticket history. Once that transaction's
    # changes are flushed, start the clock immediately when approval is ready.
    # The monitor is the fallback for approval paths without history rows.
    ids = db.info.pop("sla_history_ticket_ids", set())
    for ticket_id in sorted(ids):
        with db.no_autoflush:
            ticket = (db.query(Ticket).filter(Ticket.id == ticket_id)
                      .with_for_update().first())
            if ticket is not None and status_key(ticket.status) not in TERMINAL:
                sync_clock(db, ticket)
