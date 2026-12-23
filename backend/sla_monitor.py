import logging
import os

from datetime import datetime, timezone
from threading import Event, Thread

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from database import engine

from models import (
    Department,
    SubDepartment,
    Ticket,
    TicketHistory,
    User,
    EscalationRule,
    EscalationDelivery,
    EmailOutbox,
)

from notification_service import (
    queue_escalation_notification,
)

from service_management_runtime import (
    TERMINAL_TICKET_STATUSES,
    calculate_catalog_deadline,
    calculate_ticket_sla_progress,
    effective_escalation_rules,
    evaluate_escalation_rule,
    escalation_datetime,
    escalation_text,
    resolve_department_code,
    resolve_module_code,
)


logger = logging.getLogger(__name__)


# ============================================================
# GET ACTIVE TICKETS
# ============================================================

def active_tickets(db):
    return (
        db.query(Ticket)
        .filter(
            func.lower(
                func.trim(
                    func.coalesce(Ticket.status, "")
                )
            ).notin_(
                TERMINAL_TICKET_STATUSES
                | {
                    "rejected",
                    "cancelled",
                    "canceled",
                }
            ),
            Ticket.created_at.isnot(None),
        )
    )


# ============================================================
# GET ESCALATION RECIPIENTS
# ============================================================

def escalation_recipients(
    db,
    ticket,
    role,
):
    recipients = {}

    users = (
        db.query(User)
        .filter(
            User.is_active.is_(True)
        )
    )

    # ========================================================
    # ADMIN RECIPIENTS
    # ========================================================

    if role in {
        "admin",
        "admin_manager",
    }:

        admins = (
            users.filter(
                User.role == "admin"
            )
            .all()
        )

        for user in admins:
            recipients[user.id] = user

    # ========================================================
    # VALIDATE DEPARTMENT
    # ========================================================

    department = (
        db.get(
            Department,
            ticket.department_id,
        )
        if ticket.department_id
        else None
    )

    if (
        not department
        or not department.is_active
    ):
        return list(recipients.values())

    # ========================================================
    # VALIDATE SAP MODULE
    # ========================================================

    sap = (
        resolve_department_code(department)
        == "SAP"
    )

    module_id = ticket.sub_department_id

    if sap:

        module = (
            db.get(
                SubDepartment,
                module_id,
            )
            if module_id
            else None
        )

        if (
            not module
            or not module.is_active
            or module.department_id != department.id
            or not resolve_module_code(module)
        ):
            return list(recipients.values())

    departmental_users = users.filter(
        User.department_id == department.id
    )

    # ========================================================
    # LEVEL 1 - ASSIGNED AGENT
    # ========================================================

    if (
        role == "agent"
        and ticket.assigned_to
    ):

        agent_query = (
            departmental_users.filter(
                User.role == "agent",
                User.id == ticket.assigned_to,
            )
        )

        if sap or module_id is not None:

            agent_query = agent_query.filter(
                User.sub_department_id == module_id
            )

        agent = agent_query.first()

        if agent:
            recipients[agent.id] = agent

    # ========================================================
    # LEVEL 2 - DEPARTMENT MANAGER
    # LEVEL 3 - ADMIN AND DEPARTMENT MANAGER
    # ========================================================

    if role in {
        "manager",
        "admin_manager",
    }:

        manager_query = (
            departmental_users.filter(
                User.role == "manager"
            )
        )

        if sap or module_id is not None:

            manager_query = manager_query.filter(
                or_(
                    User.sub_department_id == module_id,
                    User.sub_department_id.is_(None),
                )
            )

        managers = manager_query.all()

        for manager in managers:
            recipients[manager.id] = manager

    return list(recipients.values())


# ============================================================
# PROCESS SINGLE TICKET SLA
# ============================================================

def process_ticket(
    db,
    ticket,
    rules,
    now,
):
    # The caller must hold a PostgreSQL row lock.

    # ========================================================
    # STOP ESCALATION FOR COMPLETED TICKETS
    # ========================================================

    if escalation_text(ticket.status) in (
        TERMINAL_TICKET_STATUSES
        | {
            "rejected",
            "cancelled",
            "canceled",
        }
    ):
        return 0

    # ========================================================
    # GET SLA CYCLE START
    # ========================================================

    cycle = escalation_datetime(
        ticket.sla_started_at
        or ticket.created_at
    )

    if cycle is None:
        return 0

    # ========================================================
    # INITIALIZE MISSING SLA DEADLINE
    # ========================================================

    if ticket.sla_deadline is None:

        ticket.sla_deadline = (
            calculate_catalog_deadline(
                db,
                ticket.priority,
                ticket.department_id,
                ticket.sub_department_id,
                ticket.category,
                cycle,
            )
        )

    # ========================================================
    # CALCULATE SLA CONSUMPTION
    # ========================================================

    progress = calculate_ticket_sla_progress(
        ticket,
        now,
    )

    if progress is None:
        return 0

    # ========================================================
    # GET PREVIOUS ESCALATION DELIVERIES
    # ========================================================

    existing = (
        db.query(EscalationDelivery)
        .filter(
            EscalationDelivery.ticket_id == ticket.id,
            EscalationDelivery.cycle_started_at == cycle,
        )
        .all()
    )

    delivered = {
        (
            entry.escalation_level,
            entry.user_id,
        )
        for entry in existing
    }

    history_by_level = {
        entry.escalation_level:
            entry.event_history_id

        for entry in existing

        if entry.event_history_id is not None
    }

    count = 0

    # ========================================================
    # EXECUTE ACTIVE ESCALATION RULES
    # ========================================================

    for rule in effective_escalation_rules(
        ticket,
        rules,
    ):

        if not (
            rule.in_app_notification
            or rule.email_notification
        ):
            continue

        result = evaluate_escalation_rule(
            rule,
            progress,
        )

        if result is None:
            continue

        level = rule.escalation_level

        # ====================================================
        # FIND ELIGIBLE RECIPIENTS
        # ====================================================

        recipients = [
            user

            for user in escalation_recipients(
                db,
                ticket,
                rule.escalate_to_role,
            )

            if (
                level,
                user.id,
            ) not in delivered

            and (
                rule.in_app_notification
                or (
                    rule.email_notification
                    and user.email
                )
            )
        ]

        if not recipients:
            continue

        # ====================================================
        # GENERATE ESCALATION MESSAGE
        # ====================================================

        title = (
            f"SLA Escalation Level {level}"
        )

        message = (
            f"Ticket {ticket.ticket_number} "
            f"({ticket.priority}) is unresolved. "
            f"{result['escalation_reason']}. "
            "Please review the ticket."
        )

        # ====================================================
        # CREATE UNIQUE TICKET HISTORY EVENT
        # ====================================================

        history_id = history_by_level.get(
            level
        )

        if history_id is None:

            history = TicketHistory(
                ticket_id=ticket.id,
                changed_by=None,

                old_status=ticket.status,
                new_status=ticket.status,

                remarks=(
                    f"{title}: "
                    f"{result['escalation_reason']} "
                    f"- {rule.rule_name}"
                ),
            )

            db.add(history)
            db.flush()

            history_id = history.id

            history_by_level[level] = history_id

        # ====================================================
        # NOTIFY ALL ELIGIBLE RECIPIENTS
        # ====================================================

        for user in recipients:

            app_queued = bool(
                rule.in_app_notification
            )

            email_queued = bool(
                rule.email_notification
                and user.email
            )

            # ================================================
            # SAVE ESCALATION DELIVERY LOG
            # ================================================

            delivery = EscalationDelivery(
                ticket_id=ticket.id,

                cycle_started_at=cycle,

                escalation_level=level,

                rule_id=rule.id,

                user_id=user.id,

                event_history_id=history_id,

                in_app_queued=app_queued,

                email_queued=email_queued,

                triggered_at=now,
            )

            db.add(delivery)

            # Validate the unique delivery key before
            # creating any notification or outbox entry.

            db.flush()

            # ================================================
            # IN-APP NOTIFICATION
            # ================================================

            if app_queued:

                queue_escalation_notification(
                    db,
                    ticket,
                    user,
                    level,
                    history_id,
                    title,
                    message,
                )

            # ================================================
            # EMAIL NOTIFICATION
            # ================================================

            if email_queued:

                email = EmailOutbox(
                    ticket_id=ticket.id,

                    recipient=user.email,

                    subject=(
                        f"{title} - "
                        f"{ticket.ticket_number}"
                    ),

                    body=message,

                    status="Pending",

                    attempts=0,
                )

                db.add(email)

            delivered.add(
                (
                    level,
                    user.id,
                )
            )

            count += 1

    return count


# ============================================================
# RUN ONE SLA MONITORING CYCLE
# ============================================================

def run_once(stop=None):

    if engine.dialect.name != "postgresql":

        raise RuntimeError(
            "SLA monitor requires PostgreSQL "
            "for row-level locking."
        )

    # ========================================================
    # CHECK ACTIVE ESCALATION RULES
    # ========================================================

    with Session(bind=engine) as db:

        active_rule = (
            db.query(EscalationRule.id)
            .filter(
                EscalationRule.is_active.is_(True)
            )
            .first()
        )

        if not active_rule:
            return 0

    last_id = 0

    total = 0

    # ========================================================
    # PROCESS TICKETS IN BATCHES
    # ========================================================

    while not (
        stop and stop.is_set()
    ):

        with Session(bind=engine) as db:

            ids = [
                row.id

                for row in active_tickets(db)
                .with_entities(Ticket.id)
                .filter(Ticket.id > last_id)
                .order_by(Ticket.id)
                .limit(200)
                .all()
            ]

        if not ids:
            break

        last_id = ids[-1]

        for ticket_id in ids:

            if stop and stop.is_set():
                return total

            try:

                with Session(bind=engine) as db:

                    # ========================================
                    # LOCK TICKET TO PREVENT DUPLICATE WORK
                    # ========================================

                    ticket = (
                        active_tickets(db)
                        .filter(
                            Ticket.id == ticket_id
                        )
                        .with_for_update(
                            skip_locked=True
                        )
                        .first()
                    )

                    if ticket is None:
                        continue

                    # ========================================
                    # GET APPLICABLE ESCALATION RULES
                    # ========================================

                    rules = (
                        db.query(EscalationRule)
                        .filter(
                            EscalationRule.is_active.is_(True),

                            or_(
                                EscalationRule.department_id.is_(None),

                                EscalationRule.department_id
                                == ticket.department_id,
                            ),
                        )
                        .all()
                    )

                    # ========================================
                    # PROCESS SLA ESCALATION
                    # ========================================

                    count = process_ticket(
                        db,
                        ticket,
                        rules,
                        datetime.now(timezone.utc),
                    )

                    db.commit()

                    total += count

            except Exception:

                logger.exception(
                    "SLA monitoring failed for "
                    "ticket ID %s",
                    ticket_id,
                )

    return total


# ============================================================
# AUTOMATIC SLA MONITORING LOOP
# ============================================================

def run_forever(stop):

    interval = max(
        5,
        int(
            os.getenv(
                "SLA_MONITOR_INTERVAL_SECONDS",
                "60",
            )
        ),
    )

    while not stop.is_set():

        try:

            count = run_once(stop)

            if count:

                logger.info(
                    "SLA escalation deliveries queued: %s",
                    count,
                )

        except Exception:

            logger.exception(
                "SLA monitor cycle failed"
            )

        stop.wait(interval)


# ============================================================
# INSTALL FASTAPI BACKGROUND MONITOR
# ============================================================

def install_sla_monitor(app):

    @app.on_event("startup")
    def start_sla_monitor():

        enabled = str(
            os.getenv(
                "SLA_MONITOR_ENABLED",
                "false",
            )
        ).strip().lower()

        if enabled not in {
            "true",
            "1",
            "yes",
        }:
            return

        stop = Event()

        worker = Thread(
            target=run_forever,
            args=(stop,),
            name="sla-monitor",
            daemon=True,
        )

        app.state.sla_monitor_stop = stop

        app.state.sla_monitor_thread = worker

        worker.start()

        logger.info(
            "SLA monitoring started"
        )

    # ========================================================
    # STOP MONITOR DURING APPLICATION SHUTDOWN
    # ========================================================

    @app.on_event("shutdown")
    def stop_sla_monitor():

        stop = getattr(
            app.state,
            "sla_monitor_stop",
            None,
        )

        worker = getattr(
            app.state,
            "sla_monitor_thread",
            None,
        )

        if stop is not None:
            stop.set()

        if worker is not None:
            worker.join(timeout=10)


# ============================================================
# STANDALONE PRODUCTION WORKER
# ============================================================

if __name__ == "__main__":

    logging.basicConfig(
        level=logging.INFO
    )

    stop = Event()

    try:
        run_forever(stop)

    except KeyboardInterrupt:
        stop.set()