"""
RPPL Service Desk - SLA Lifecycle

Integrates the calendar-aware SLA clock with ticket approvals,
assignments, status changes and ORM ticket mutations.

All stored datetimes are UTC.
"""

from datetime import datetime, timezone

from sqlalchemy import event, inspect
from sqlalchemy.orm import Session

from models import Ticket, TicketHistory

from sla_clock import (
    utc,
    status_key,
    TERMINAL,
    RESPONSE,
    calendar_config,
    elapsed_seconds,
    add_seconds,
    consumed,
    running_for,
)


# ============================================================
# APPROVAL VALIDATION
# ============================================================

def approved(db, ticket):
    """
    Check whether the ticket is eligible for SLA processing.

    Approved:
        SLA can start and continue.

    Not Required:
        SLA can start and continue.

    Pending / Rejected:
        SLA must not start or continue.
    """

    from approvals import approval_state

    if ticket.id is None:
        return False

    with db.no_autoflush:
        state = approval_state(db, ticket)

    return status_key(state) in {
        "approved",
        "not required",
    }


# ============================================================
# SLA POLICY
# ============================================================

def policy_for(db, ticket):

    from service_management_runtime import (
        get_applicable_sla,
        DEFAULT_SLA_MINUTES,
    )

    with db.no_autoflush:
        policy = get_applicable_sla(
            db,
            ticket.priority,
            ticket.department_id,
            ticket.sub_department_id,
            ticket.category,
        )

    resolution = (
        policy.resolution_minutes
        if policy
        else DEFAULT_SLA_MINUTES.get(
            ticket.priority,
            2880,
        )
    )

    return {
        "scope": [
            ticket.department_id,
            ticket.sub_department_id,
            ticket.category,
            ticket.priority,
        ],

        "policy_id": (
            policy.id if policy else None
        ),

        "resolution_minutes": resolution,

        "response_minutes": (
            policy.response_minutes
            if policy
            else min(60, resolution)
        ),

        "business_hours_only": bool(
            policy and policy.business_hours_only
        ),

        "pause_on_pending_user": (
            policy.pause_on_pending_user
            if policy
            else True
        ),

        "pause_on_hold": (
            policy.pause_on_hold
            if policy
            else True
        ),

        "calendar": calendar_config(),
    }


# ============================================================
# CLEAR SLA CLOCK
# ============================================================

def clear_clock(ticket):

    ticket.sla_started_at = None
    ticket.sla_deadline = None

    ticket.sla_clock_policy = None
    ticket.sla_clock_updated_at = None
    ticket.sla_clock_elapsed_seconds = None
    ticket.sla_clock_running = None

    ticket.sla_first_response_at = None
    ticket.sla_response_elapsed_seconds = None


# ============================================================
# SYNCHRONIZE SLA CLOCK
# ============================================================

def sync_clock(
    db,
    ticket,
    now=None,
    previous_status=None,
    ready=None,
):
    """
    Synchronize the SLA clock.

    Call while holding the ticket row lock.

    This function does not commit the transaction.
    """

    now = utc(
        now or datetime.now(timezone.utc)
    )

    status = status_key(ticket.status)

    ready = (
        approved(db, ticket)
        if ready is None
        else ready
    )

    policy = ticket.sla_clock_policy

    # --------------------------------------------------------
    # APPROVAL PENDING OR REJECTED
    # --------------------------------------------------------

    if not ready:

        # No SLA cycle before approval.
        if not policy:

            if (
                ticket.sla_started_at
                or ticket.sla_deadline
            ):
                clear_clock(ticket)

        # Preserve consumed SLA time when paused.
        elif ticket.sla_clock_running:

            ticket.sla_clock_elapsed_seconds = (
                consumed(ticket, now)
            )

            ticket.sla_clock_updated_at = now
            ticket.sla_clock_running = False

        return False

    # --------------------------------------------------------
    # START NEW SLA CLOCK
    # --------------------------------------------------------

    if not policy:

        # Do not create a new SLA cycle for old,
        # already completed tickets.
        if (
            status in TERMINAL
            and previous_status is None
        ):
            return False

        policy = policy_for(db, ticket)

        # Preserve existing legacy SLA start if available.
        start = utc(
            ticket.sla_started_at
            or (
                ticket.created_at
                if ticket.sla_deadline
                else now
            )
        )

        start = min(
            start or now,
            now,
        )

        ticket.sla_started_at = start

        ticket.sla_clock_policy = policy

        ticket.sla_clock_elapsed_seconds = (
            elapsed_seconds(
                start,
                now,
                policy,
            )
        )

        ticket.sla_clock_updated_at = now

        ticket.sla_clock_running = running_for(
            status,
            policy,
        )

        ticket.sla_deadline = add_seconds(
            start,
            policy["resolution_minutes"] * 60,
            policy,
        )

    # --------------------------------------------------------
    # UPDATE EXISTING SLA CLOCK
    # --------------------------------------------------------

    else:

        scope = [
            ticket.department_id,
            ticket.sub_department_id,
            ticket.category,
            ticket.priority,
        ]

        scope_changed = (
            scope != policy["scope"]
        )

        running = running_for(
            status,
            policy,
        )

        was_running = bool(
            ticket.sla_clock_running
        )

        running_changed = (
            running != was_running
        )

        # Update only when policy scope or
        # clock running state changes.
        if scope_changed or running_changed:

            # Capture elapsed SLA time before changing
            # the policy or clock state.
            spent = consumed(
                ticket,
                now,
            )

            # Refresh SLA policy for changes in priority,
            # department, sub-department or category.
            if scope_changed:

                policy = policy_for(
                    db,
                    ticket,
                )

                ticket.sla_clock_policy = policy

                running = running_for(
                    status,
                    policy,
                )

            # Preserve previously consumed time.
            ticket.sla_clock_elapsed_seconds = spent

            ticket.sla_clock_updated_at = now

            ticket.sla_clock_running = running

            target_seconds = (
                policy["resolution_minutes"] * 60
            )

            remaining = (
                target_seconds - spent
            )

            # Preserve an already breached deadline
            # unless the applicable SLA policy changes.
            if remaining > 0 or scope_changed:

                ticket.sla_deadline = add_seconds(
                    now,
                    max(0, remaining),
                    policy,
                )

    # --------------------------------------------------------
    # FIRST RESPONSE SLA
    # --------------------------------------------------------

    if (
        not ticket.sla_first_response_at
        and previous_status is not None
        and status_key(previous_status) not in RESPONSE
        and status in RESPONSE
    ):

        ticket.sla_first_response_at = now

        ticket.sla_response_elapsed_seconds = (
            consumed(
                ticket,
                now,
            )
        )

    return True


# ============================================================
# INSTALL SQLALCHEMY LIFECYCLE EVENTS
# ============================================================

def install_sla_lifecycle():
    """
    Register SLA lifecycle events.

    Also supports tickets created through email ingestion.
    """

    if not event.contains(
        Session,
        "before_flush",
        _before_flush,
    ):

        event.listen(
            Session,
            "before_flush",
            _before_flush,
        )

    if not event.contains(
        Session,
        "after_flush_postexec",
        _after_flush,
    ):

        event.listen(
            Session,
            "after_flush_postexec",
            _after_flush,
        )


# ============================================================
# BEFORE FLUSH
# ============================================================

def _before_flush(
    db,
    flush_context,
    instances,
):

    now = datetime.now(timezone.utc)

    history_ids = db.info.setdefault(
        "sla_history_ticket_ids",
        set(),
    )

    # --------------------------------------------------------
    # NEW RECORDS
    # --------------------------------------------------------

    for record in list(db.new):

        if isinstance(record, Ticket):

            # SLA starts after approval.
            clear_clock(record)

        elif (
            isinstance(record, TicketHistory)
            and record.ticket_id
        ):

            history_ids.add(
                record.ticket_id
            )

    # --------------------------------------------------------
    # EXISTING TICKET UPDATES
    # --------------------------------------------------------

    for ticket in list(db.dirty):

        if not isinstance(ticket, Ticket):
            continue

        state = inspect(ticket)

        tracked_fields = (
            "status",
            "priority",
            "category",
            "department_id",
            "sub_department_id",
            "assigned_to",
        )

        changed = any(
            state.attrs[field].history.has_changes()
            for field in tracked_fields
        )

        if not changed:
            continue

        old_status = (
            state.attrs.status.history.deleted
        )

        previous_status = (
            old_status[0]
            if old_status
            else None
        )

        # Recheck eligibility after an assignment
        # has been flushed to the database.
        if (
            state.attrs.assigned_to.history.has_changes()
            and ticket.id is not None
        ):

            history_ids.add(ticket.id)

        with db.no_autoflush:

            sync_clock(
                db,
                ticket,
                now=now,
                previous_status=previous_status,
            )


# ============================================================
# AFTER FLUSH
# ============================================================

def _after_flush(
    db,
    flush_context,
):
    """
    Recheck SLA eligibility after approval or assignment
    changes have been persisted by the flush.

    Approval history starts the SLA clock immediately.
    The background SLA monitor remains the fallback.
    """

    ticket_ids = db.info.pop(
        "sla_history_ticket_ids",
        set(),
    )

    if not ticket_ids:
        return

    now = datetime.now(timezone.utc)

    for ticket_id in sorted(ticket_ids):

        with db.no_autoflush:

            ticket = (
                db.query(Ticket)
                .filter(
                    Ticket.id == ticket_id
                )
                .with_for_update()
                .first()
            )

            if ticket is None:
                continue

            if status_key(ticket.status) in TERMINAL:
                continue

            sync_clock(
                db,
                ticket,
                now=now,
            )