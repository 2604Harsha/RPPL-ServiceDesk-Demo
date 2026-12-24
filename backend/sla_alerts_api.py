"""
RPPL Service Desk - SLA Alerts API

Supports administrator and manager SLA monitoring.
Includes approved assigned and unassigned tickets.
Preserves existing escalation history routes.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database import get_db
from models import Ticket

from approvals import approval_status_expression

from service_management_runtime import (
    calculate_ticket_sla_progress,
    get_manager_escalation_rules,
    get_ticket_escalation,
    TERMINAL_TICKET_STATUSES,
    escalation_text,
)


# ============================================================
# SLA ELIGIBLE TICKETS
# ============================================================

def sla_eligible_query(query):
    """
    Includes tickets eligible for SLA monitoring,
    regardless of their assignment status.
    """

    return query.filter(
        approval_status_expression().in_(
            ["Approved", "Not Required"]
        )
    )


# ============================================================
# SLA ALERTS ROUTER
# ============================================================

def make_sla_alerts_router(
    scoped_tickets,
    serializer,
    require_sla_manager,
):

    router = APIRouter(
        prefix="/api",
        tags=["SLA Alerts"],
    )

    @router.get("/sla/alerts")
    def sla_alerts(
        page: int = Query(
            1,
            ge=1,
        ),
        limit: int = Query(
            50,
            ge=1,
            le=200,
        ),
        user=Depends(require_sla_manager),
        db: Session = Depends(get_db),
    ):

        # ----------------------------------------------------
        # ROLE AND DEPARTMENT ACCESS
        # ----------------------------------------------------

        query = sla_eligible_query(
            scoped_tickets(db, user)
        )

        if (
            user.role == "manager"
            and user.sub_department_id is not None
        ):

            query = query.filter(
                Ticket.sub_department_id
                == user.sub_department_id
            )

        # ----------------------------------------------------
        # ESCALATION RULES
        # ----------------------------------------------------

        rules = get_manager_escalation_rules(
            db,
            None
            if user.role == "admin"
            else user.department_id,
        )

        now = datetime.now(timezone.utc)

        alerts = []
        seen = set()

        # ----------------------------------------------------
        # CALCULATE SLA ALERTS
        # ----------------------------------------------------

        for ticket in query.all():

            if ticket.id in seen:
                continue

            seen.add(ticket.id)

            status = escalation_text(
                ticket.status
            )

            if status in TERMINAL_TICKET_STATUSES:
                continue

            progress = calculate_ticket_sla_progress(
                ticket,
                now,
            )

            if not progress:
                continue

            if progress.get("sla_paused"):
                continue

            percentage = progress.get(
                "sla_percentage",
                0,
            )

            breached = bool(
                progress.get("sla_breached")
            )

            # SLA alerts begin at 75% consumption.
            if not breached and percentage < 75:
                continue

            # ------------------------------------------------
            # SERIALIZE TICKET
            # ------------------------------------------------

            row = serializer(
                db,
                ticket,
            )

            row.update({
                key: value
                for key, value in progress.items()
                if not key.startswith("sla_clock")
                and key != "created_at"
            })

            # ------------------------------------------------
            # RESOLUTION SLA TIMING
            # ------------------------------------------------

            policy = (
                progress.get("sla_clock_policy")
                or {}
            )

            target = policy.get(
                "resolution_minutes"
            )

            elapsed = progress.get(
                "sla_elapsed_minutes"
            )

            if target is not None and elapsed is not None:

                target = float(target)
                elapsed = float(elapsed)

                row["sla_resolution_target_minutes"] = (
                    target
                )

                row["sla_elapsed_minutes"] = (
                    elapsed
                )

                row["sla_remaining_minutes"] = max(
                    0.0,
                    target - elapsed,
                )

                row["sla_overdue_minutes"] = max(
                    0.0,
                    elapsed - target,
                )

            # ------------------------------------------------
            # ESCALATION DETAILS
            # ------------------------------------------------

            escalation = get_ticket_escalation(
                ticket,
                rules,
                now,
            )

            if escalation:
                row.update(escalation)

            alerts.append(row)

        # ----------------------------------------------------
        # SORT BREACHED TICKETS FIRST
        # ----------------------------------------------------

        alerts.sort(
            key=lambda row: (
                not row["sla_breached"],
                -row["sla_percentage"],
                row["id"],
            )
        )

        # ----------------------------------------------------
        # SUMMARY
        # ----------------------------------------------------

        total = len(alerts)

        breached_count = sum(
            1
            for row in alerts
            if row["sla_breached"]
        )

        at_risk_count = (
            total - breached_count
        )

        # ----------------------------------------------------
        # PAGINATION
        # ----------------------------------------------------

        start = (page - 1) * limit
        end = start + limit

        return {
            "items": alerts[start:end],
            "total": total,
            "sla_breached": breached_count,
            "at_risk": at_risk_count,
            "page": page,
            "limit": limit,
        }

    return router