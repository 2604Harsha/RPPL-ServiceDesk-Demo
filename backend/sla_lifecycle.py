"""
RPPL Service Desk - SLA Lifecycle

SLA starts only after agent assignment.
Ticket creation and manager approval do not start SLA.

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


ASSIGNMENT_BASIS = "agent_assignment"


# ============================================================
# APPROVAL VALIDATION
# ============================================================

def approved(db, ticket):

    from approvals import approval_state

    if ticket.id is None:
        return False

    with db.no_autoflush:

        state = approval_state(
            db,
            ticket,
        )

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
    )

    with db.no_autoflush:

        policy = get_applicable_sla(
            db,
            ticket.priority,
            ticket.department_id,
            ticket.sub_department_id,
            ticket.category,
        )

    # No configured SLA policy:
    # ticket processing continues normally.

    if policy is None:
        return None

    return {

        "scope": [
            ticket.department_id,
            ticket.sub_department_id,
            ticket.category,
            ticket.priority,
        ],

        "policy_id": policy.id,

        "resolution_minutes": (
            policy.resolution_minutes
        ),

        "response_minutes": (
            policy.response_minutes
        ),

        "business_hours_only": bool(
            policy.business_hours_only
        ),

        "pause_on_pending_user": (
            policy.pause_on_pending_user
        ),

        "pause_on_hold": (
            policy.pause_on_hold
        ),

        "calendar": calendar_config(),

        "start_basis": ASSIGNMENT_BASIS,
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
# GET HISTORICAL ASSIGNMENT TIME
# ============================================================

def _assignment_history(db, ticket):

    if ticket.id is None:
        return None

    with db.no_autoflush:

        rows = (
            db.query(TicketHistory.created_at)
            .filter(
                TicketHistory.ticket_id == ticket.id,

                TicketHistory.old_status == "New",

                TicketHistory.new_status == "Assigned",
            )
            .order_by(TicketHistory.created_at)
            .limit(2)
            .all()
        )

    # Only use an unambiguous initial assignment record.

    if len(rows) != 1:
        return None

    return utc(rows[0][0])


# ============================================================
# INITIALIZE SLA CLOCK
# ============================================================

def _initialize(
    ticket,
    policy,
    start,
    now,
    status,
):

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


# ============================================================
# SYNCHRONIZE SLA CLOCK
# ============================================================

def sync_clock(
    db,
    ticket,
    now=None,
    previous_status=None,
    ready=None,
    first_assignment=False,
    restart=False,
):

    now = utc(
        now or datetime.now(timezone.utc)
    )

    status = status_key(ticket.status)

    policy = ticket.sla_clock_policy

    assignment_based = (

        bool(policy)

        and policy.get("start_basis")
        == ASSIGNMENT_BASIS
    )

    # ========================================================
    # PRESERVE COMPLETED HISTORICAL TICKETS
    # ========================================================

    if (
        status in TERMINAL
        and previous_status is None
        and not restart
    ):

        return False

    # ========================================================
    # SLA MUST NOT START BEFORE AGENT ASSIGNMENT
    # ========================================================

    if ticket.assigned_to is None:

        # Clear any legacy SLA started before assignment.

        if not assignment_based:

            if (
                policy
                or ticket.sla_started_at
                or ticket.sla_deadline
            ):

                clear_clock(ticket)

        # If an agent is removed after SLA started,
        # preserve the consumed time and pause the clock.

        elif ticket.sla_clock_running:

            ticket.sla_clock_elapsed_seconds = (
                consumed(ticket, now)
            )

            ticket.sla_clock_updated_at = now

            ticket.sla_clock_running = False

        return False

    # ========================================================
    # APPROVAL VALIDATION
    # ========================================================

    ready = (
        approved(db, ticket)
        if ready is None
        else ready
    )

    if not ready:

        if not assignment_based:

            clear_clock(ticket)

        elif ticket.sla_clock_running:

            ticket.sla_clock_elapsed_seconds = (
                consumed(ticket, now)
            )

            ticket.sla_clock_updated_at = now

            ticket.sla_clock_running = False

        return False

    # ========================================================
    # FIRST AGENT ASSIGNMENT
    # ========================================================

    # Reset an old approval-based clock on first assignment.
    # Do not reset an existing assignment-based clock
    # when transferring a ticket to another agent.

    if (
        restart
        or (
            first_assignment
            and not assignment_based
        )
    ):

        clear_clock(ticket)

        policy = None

        assignment_based = False

    # Do not start a new clock for completed tickets.

    if status in TERMINAL and not policy:

        return False

    # ========================================================
    # START NEW SLA CLOCK
    # ========================================================

    if (
        not policy
        or policy.get("policy_id") is None
    ):

        configured = policy_for(
            db,
            ticket,
        )

        if configured is None:

            if (
                policy
                or ticket.sla_started_at
                or ticket.sla_deadline
            ):

                clear_clock(ticket)

            return False

        # Start from the current assignment time,
        # not ticket.created_at or approval time.

        start = now

        # Recover historical assignment time if available.

        if (
            not first_assignment
            and not restart
            and status == "assigned"
        ):

            recorded = _assignment_history(
                db,
                ticket,
            )

            if recorded and recorded <= now:

                start = recorded

        clear_clock(ticket)

        _initialize(
            ticket,
            configured,
            start,
            now,
            status,
        )

        policy = configured

    # ========================================================
    # CORRECT EXISTING APPROVAL-BASED SLA
    # ========================================================

    elif (
        not assignment_based
        and status == "assigned"
        and not ticket.sla_first_response_at
    ):

        recorded = _assignment_history(
            db,
            ticket,
        )

        if recorded and recorded <= now:

            original = utc(
                ticket.sla_started_at
            )

            if (
                original is None
                or recorded > original
            ):

                configured = policy_for(
                    db,
                    ticket,
                )

                if configured is None:

                    clear_clock(ticket)

                    return False

                clear_clock(ticket)

                _initialize(
                    ticket,
                    configured,
                    recorded,
                    now,
                    status,
                )

                policy = configured

    # ========================================================
    # UPDATE EXISTING SLA CLOCK
    # ========================================================

    scope = [

        ticket.department_id,

        ticket.sub_department_id,

        ticket.category,

        ticket.priority,
    ]

    scope_changed = (
        scope != policy.get("scope")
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

    if scope_changed or running_changed:

        # Capture consumed time before updating
        # SLA settings or pause/resume state.

        spent = consumed(
            ticket,
            now,
        )

        if scope_changed:

            configured = policy_for(
                db,
                ticket,
            )

            if configured is None:

                clear_clock(ticket)

                return False

            if (
                policy.get("start_basis")
                != ASSIGNMENT_BASIS
            ):

                configured.pop(
                    "start_basis",
                    None,
                )

            policy = configured

            ticket.sla_clock_policy = policy

            running = running_for(
                status,
                policy,
            )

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
        # unless the SLA policy changes.

        if remaining > 0 or scope_changed:

            ticket.sla_deadline = add_seconds(
                now,
                max(0, remaining),
                policy,
            )

    # ========================================================
    # FIRST RESPONSE SLA
    # ========================================================

    if (

        not ticket.sla_first_response_at

        and previous_status is not None

        and status_key(previous_status)
        not in RESPONSE

        and status in RESPONSE
    ):

        ticket.sla_first_response_at = now

        ticket.sla_response_elapsed_seconds = (
            consumed(ticket, now)
        )

    return True


# ============================================================
# INSTALL SQLALCHEMY LIFECYCLE EVENTS
# ============================================================

def install_sla_lifecycle():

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

    # ========================================================
    # NEW TICKET RECORDS
    # ========================================================

    for record in list(db.new):

        if isinstance(record, Ticket):

            # Do not start SLA during ticket creation.

            clear_clock(record)

            if record.assigned_to is not None:

                db.info.setdefault(
                    "sla_new_assigned",
                    [],
                ).append(record)

        elif (

            isinstance(record, TicketHistory)

            and record.ticket_id
        ):

            history_ids.add(
                record.ticket_id
            )

    # ========================================================
    # EXISTING TICKET UPDATES
    # ========================================================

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

            state.attrs[field]
            .history.has_changes()

            for field in tracked_fields
        )

        if not changed:

            continue

        # ====================================================
        # DETECT FIRST AGENT ASSIGNMENT
        # ====================================================

        assignment = (
            state.attrs.assigned_to.history
        )

        first_assignment = (

            assignment.has_changes()

            and ticket.assigned_to is not None

            and bool(assignment.deleted)

            and assignment.deleted[0] is None
        )

        old_status = (
            state.attrs.status.history.deleted
        )

        previous_status = (

            old_status[0]

            if old_status

            else None
        )

        with db.no_autoflush:

            synced = sync_clock(

                db,

                ticket,

                now=now,

                previous_status=previous_status,

                first_assignment=first_assignment,
            )

            # Recheck assignment after database flush
            # if eligibility could not yet be confirmed.

            if (

                not synced

                and assignment.has_changes()

                and ticket.id is not None

                and ticket.assigned_to is not None
            ):

                db.info.setdefault(

                    "sla_assignment_recheck",

                    {},

                )[ticket.id] = (

                    now,

                    previous_status,

                    first_assignment,
                )


# ============================================================
# AFTER FLUSH
# ============================================================

def _after_flush(
    db,
    flush_context,
):

    ticket_ids = db.info.pop(

        "sla_history_ticket_ids",

        set(),
    )

    new_assigned = db.info.pop(

        "sla_new_assigned",

        [],
    )

    rechecks = db.info.pop(

        "sla_assignment_recheck",

        {},
    )

    ticket_ids.update(rechecks)

    # Support integrations that create tickets
    # with an agent already assigned.

    for ticket in new_assigned:

        with db.no_autoflush:

            sync_clock(

                db,

                ticket,

                first_assignment=True,
            )

    # Recheck eligibility after approval or assignment.
    # Approval alone cannot start SLA.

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

            if ticket_id in rechecks:

                assigned_at, previous, first = (
                    rechecks[ticket_id]
                )

                sync_clock(

                    db,

                    ticket,

                    now=assigned_at,

                    previous_status=previous,

                    first_assignment=first,
                )

            else:

                sync_clock(

                    db,

                    ticket,
                )