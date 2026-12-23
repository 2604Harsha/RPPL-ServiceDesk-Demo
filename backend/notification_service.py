from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert as pg_insert

from models import (
    Department,
    Notification,
    Ticket,
    TicketHistory,
    User,
    utc_now,
)


# ============================================================
# NOTIFICATION EVENTS
# ============================================================

EVENTS = {
    "APPROVAL_REQUIRED": (
        "Approval Required",
        "A new ticket requires your approval.",
    ),
    "TICKET_APPROVED": (
        "Ticket Approved",
        "Your ticket has been approved by the department manager.",
    ),
    "TICKET_REJECTED": (
        "Ticket Rejected",
        "Your ticket has been rejected by the department manager.",
    ),
    "TICKET_ASSIGNED": (
        "New Ticket Assigned",
        "A ticket has been assigned to you.",
    ),
    "TICKET_IN_PROGRESS": (
        "Ticket In Progress",
        "Work has started on the ticket.",
    ),
    "TICKET_PENDING_USER": (
        "Pending User",
        "The ticket is waiting for information from the requester.",
    ),
    "TICKET_ON_HOLD": (
        "Ticket On Hold",
        "The ticket has been placed on hold.",
    ),
    "TICKET_RESOLVED": (
        "Ticket Resolved",
        "Your ticket has been resolved. Please review the resolution.",
    ),
    "TICKET_REOPENED": (
        "Ticket Reopened",
        "A previously resolved ticket has been reopened.",
    ),
}


STATUS_EVENTS = {
    "In Progress": "TICKET_IN_PROGRESS",
    "Pending User": "TICKET_PENDING_USER",
    "On Hold": "TICKET_ON_HOLD",
    "Resolved": "TICKET_RESOLVED",
    "Reopened": "TICKET_REOPENED",
}


MANAGER_EVENTS = {
    "APPROVAL_REQUIRED",
    "TICKET_IN_PROGRESS",
    "TICKET_PENDING_USER",
    "TICKET_ON_HOLD",
}


EMPLOYEE_EVENTS = {
    "TICKET_APPROVED",
    "TICKET_REJECTED",
    "TICKET_RESOLVED",
}


# ============================================================
# STRICT SLA ESCALATION RECIPIENTS
# ============================================================

ESCALATION_NOTIFICATION_ROLES = {
    1: {"agent"},
    2: {"manager"},
    3: {"admin", "manager"},
}


# ============================================================
# GET DEPARTMENT MANAGERS
# ============================================================

def get_manager_ids(
    db: Session,
    ticket: Ticket,
):

    if not ticket.department_id:
        return []

    department = db.get(
        Department,
        ticket.department_id,
    )

    if not department or not department.is_active:
        return []

    managers = (
        db.query(User.id)
        .filter(
            User.role == "manager",
            User.is_active.is_(True),
            User.department_id == ticket.department_id,
        )
        .all()
    )

    return list({
        manager.id
        for manager in managers
    })


# ============================================================
# GET EMPLOYEE
# ============================================================

def get_employee_ids(
    db: Session,
    ticket: Ticket,
):

    if not ticket.requester_id:
        return []

    employee = (
        db.query(User)
        .filter(
            User.id == ticket.requester_id,
            User.role == "employee",
            User.is_active.is_(True),
        )
        .first()
    )

    if not employee:
        return []

    return [employee.id]


# ============================================================
# GET ASSIGNED AGENT
# ============================================================

def get_agent_ids(
    db: Session,
    ticket: Ticket,
):

    if not ticket.assigned_to:
        return []

    agent = (
        db.query(User)
        .filter(
            User.id == ticket.assigned_to,
            User.role == "agent",
            User.is_active.is_(True),
            User.department_id == ticket.department_id,
        )
        .first()
    )

    if not agent:
        return []

    if (
        ticket.sub_department_id is not None
        and agent.sub_department_id
        != ticket.sub_department_id
    ):
        return []

    return [agent.id]


# ============================================================
# GET NORMAL NOTIFICATION RECIPIENTS
# ============================================================

def get_notification_recipients(
    db: Session,
    ticket: Ticket,
    event: str,
):

    recipient_ids = set()

    if event in MANAGER_EVENTS:

        recipient_ids.update(
            get_manager_ids(db, ticket)
        )

    elif event in EMPLOYEE_EVENTS:

        recipient_ids.update(
            get_employee_ids(db, ticket)
        )

    elif event == "TICKET_ASSIGNED":

        recipient_ids.update(
            get_agent_ids(db, ticket)
        )

    elif event == "TICKET_REOPENED":

        recipient_ids.update(
            get_manager_ids(db, ticket)
        )

        recipient_ids.update(
            get_agent_ids(db, ticket)
        )

    return sorted(recipient_ids)


# ============================================================
# GET UNIQUE TICKET HISTORY EVENT
# ============================================================

def get_event_history_id(
    db: Session,
    ticket: Ticket,
    history_id=None,
):

    db.flush()

    query = (
        db.query(TicketHistory.id)
        .filter(
            TicketHistory.ticket_id == ticket.id
        )
    )

    if history_id is not None:

        event_id = (
            query.filter(
                TicketHistory.id == history_id
            )
            .scalar()
        )

    else:

        event_id = (
            query.order_by(
                TicketHistory.id.desc()
            )
            .limit(1)
            .scalar()
        )

    if event_id is None:
        raise RuntimeError(
            f"Ticket {ticket.id} has no valid "
            "history event for notification creation."
        )

    return event_id


# ============================================================
# CREATE NORMAL TICKET NOTIFICATION
# ============================================================

def notify_ticket_event(
    db: Session,
    ticket: Ticket,
    event: str,
    actor_id=None,
    history_id=None,
):

    if event not in EVENTS:
        raise ValueError(
            f"Invalid notification event: {event}"
        )

    db.flush()

    if ticket.id is None:
        raise RuntimeError(
            "Ticket must be saved before "
            "creating notifications."
        )

    recipient_ids = get_notification_recipients(
        db=db,
        ticket=ticket,
        event=event,
    )

    if not recipient_ids:
        return

    event_history_id = get_event_history_id(
        db=db,
        ticket=ticket,
        history_id=history_id,
    )

    title, message = EVENTS[event]

    created_at = utc_now()

    notification_rows = [
        {
            "user_id": recipient_id,
            "ticket_id": ticket.id,
            "actor_id": actor_id,
            "event_history_id": event_history_id,
            "notification_type": event,
            "title": title,
            "message": message,
            "is_read": False,
            "is_cleared": False,
            "created_at": created_at,
        }
        for recipient_id in recipient_ids
    ]

    statement = (
        pg_insert(Notification.__table__)
        .values(notification_rows)
        .on_conflict_do_nothing(
            index_elements=[
                Notification.user_id,
                Notification.ticket_id,
                Notification.notification_type,
                Notification.event_history_id,
            ]
        )
    )

    db.execute(statement)


# ============================================================
# STATUS CHANGE NOTIFICATION
# ============================================================

def notify_status_change(
    db: Session,
    ticket: Ticket,
    old_status: str,
    actor_id=None,
    history_id=None,
):

    previous_status = str(
        old_status or ""
    ).strip()

    current_status = str(
        ticket.status or ""
    ).strip()

    if (
        previous_status.casefold()
        == current_status.casefold()
    ):
        return

    event = STATUS_EVENTS.get(current_status)

    if not event:
        return

    notify_ticket_event(
        db=db,
        ticket=ticket,
        event=event,
        actor_id=actor_id,
        history_id=history_id,
    )


# ============================================================
# ROLE-BASED NOTIFICATION QUERY
# ============================================================

def notification_query(
    db: Session,
    user: User,
    scoped_tickets,
):

    role = str(
        user.role or ""
    ).strip().lower()

    blocked_types = [
        f"SLA_ESCALATION_L{level}"
        for level, roles
        in ESCALATION_NOTIFICATION_ROLES.items()
        if role not in roles
    ]

    visible_ticket_ids = (
        scoped_tickets(db, user)
        .with_entities(Ticket.id)
    )

    return (
        db.query(Notification)
        .filter(
            Notification.user_id == user.id,

            Notification.is_cleared.is_(False),

            Notification.ticket_id.in_(
                visible_ticket_ids
            ),

            Notification.notification_type.notin_(
                blocked_types
            ),
        )
    )


# ============================================================
# GET ALL VISIBLE NOTIFICATIONS
# ============================================================

def get_notifications(
    db: Session,
    user: User,
    scoped_tickets,
    limit: int = 50,
    offset: int = 0,
):

    query = notification_query(
        db,
        user,
        scoped_tickets,
    )

    total = query.count()

    unread_count = query.filter(
        Notification.is_read.is_(False)
    ).count()

    rows = (
        query.join(
            Ticket,
            Ticket.id == Notification.ticket_id,
        )
        .add_entity(Ticket)
        .order_by(
            Notification.created_at.desc(),
            Notification.id.desc(),
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    items = []

    seen_notification_ids = set()

    for notification, ticket in rows:

        if notification.id in seen_notification_ids:
            continue

        seen_notification_ids.add(
            notification.id
        )

        items.append({
            "id": notification.id,
            "ticket_id": ticket.id,
            "ticket_number": ticket.ticket_number,
            "subject": ticket.subject,
            "notification_type": notification.notification_type,
            "title": notification.title,
            "message": notification.message,
            "is_read": notification.is_read,
            "created_at": notification.created_at,
            "read_at": notification.read_at,
        })

    return {
        "items": items,
        "total": total,
        "unread_count": unread_count,
    }


# ============================================================
# GET UNREAD NOTIFICATION COUNT
# ============================================================

def get_unread_count(
    db: Session,
    user: User,
    scoped_tickets,
):

    return (
        notification_query(
            db,
            user,
            scoped_tickets,
        )
        .filter(
            Notification.is_read.is_(False)
        )
        .count()
    )


# ============================================================
# CLEAR NOTIFICATIONS PERMANENTLY
# ============================================================

def clear_user_notifications(
    db: Session,
    user: User,
):

    (
        db.query(Notification)
        .filter(
            Notification.user_id == user.id,
            Notification.is_cleared.is_(False),
        )
        .update(
            {
                Notification.is_cleared: True,
            },
            synchronize_session=False,
        )
    )


# ============================================================
# CREATE STRICT ROLE-BASED SLA NOTIFICATION
# ============================================================

def queue_escalation_notification(
    db: Session,
    ticket: Ticket,
    recipient: User,
    level: int,
    history_id: int,
    title: str,
    message: str,
):

    role = str(
        recipient.role or ""
    ).strip().lower()

    allowed_roles = (
        ESCALATION_NOTIFICATION_ROLES.get(
            level,
            set(),
        )
    )

    if role not in allowed_roles:

        raise ValueError(
            f"Invalid recipient role {role} "
            f"for SLA escalation level {level}"
        )

    statement = (
        pg_insert(Notification.__table__)
        .values(
            user_id=recipient.id,
            ticket_id=ticket.id,
            actor_id=None,
            event_history_id=history_id,

            notification_type=(
                f"SLA_ESCALATION_L{level}"
            ),

            title=title,
            message=message,
            is_read=False,
            is_cleared=False,
            created_at=utc_now(),
        )
        .on_conflict_do_nothing(
            index_elements=[
                Notification.user_id,
                Notification.ticket_id,
                Notification.notification_type,
                Notification.event_history_id,
            ]
        )
    )

    db.execute(statement)