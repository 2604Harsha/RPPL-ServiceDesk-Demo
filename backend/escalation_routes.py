from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session

from database import get_db

from models import (
    Ticket,
    EscalationRule,
    EscalationDelivery,
)

from service_management_runtime import (
    TERMINAL_TICKET_STATUSES,
    escalation_text,
    calculate_ticket_sla_progress,
    get_ticket_escalation,
)


# ============================================================
# SLA AND ESCALATION API ROUTER
# ============================================================

def make_escalation_router(
    scoped_tickets,
    serialize_ticket,
    require_staff,
):

    router = APIRouter(
        prefix="/api",
        tags=["SLA and Escalation"],
    )

    # ========================================================
    # ROLE-BASED TICKET ACCESS
    # ========================================================

    def visible(db, user):

        query = scoped_tickets(
            db,
            user,
        )

        if (
            user.role == "manager"
            and user.sub_department_id is not None
        ):

            query = query.filter(
                Ticket.sub_department_id
                == user.sub_department_id
            )

        return query

    ROLE_ESCALATIONS = {
        "agent": {
            "agent",
        },

        "manager": {
            "manager",
            "admin_manager",
        },

        # Admin can monitor every escalation level.
        "admin": None,
    }

    # ========================================================
    # GET SLA ALERTS
    # ========================================================

    @router.get("/sla/alerts")
    def alerts(
        page: int = Query(1, ge=1),

        limit: int = Query(
            50,
            ge=1,
            le=200,
        ),

        user=Depends(require_staff),

        db: Session = Depends(get_db),
    ):

        current_time = datetime.now(
            timezone.utc
        )

        # ====================================================
        # GET ACTIVE ESCALATION RULES
        # ====================================================

        rules = (
            db.query(EscalationRule)
            .filter(
                EscalationRule.is_active.is_(True)
            )
            .all()
        )

        rows = []

        # ====================================================
        # GET ROLE-BASED TICKETS
        # ====================================================

        tickets = visible(
            db,
            user,
        ).all()

        for ticket in tickets:

            if escalation_text(ticket.status) in (
                TERMINAL_TICKET_STATUSES
                | {
                    "rejected",
                    "cancelled",
                    "canceled",
                }
            ):
                continue

            # =================================================
            # CALCULATE SLA PROGRESS
            # =================================================

            progress = calculate_ticket_sla_progress(
                ticket,
                current_time,
            )

            if progress is None:
                continue

            # =================================================
            # GET CURRENT ESCALATION LEVEL
            # =================================================

            escalation = get_ticket_escalation(
                ticket,
                rules,
                current_time,
                ROLE_ESCALATIONS[user.role],
            )

            if (
                not escalation
                and not progress["sla_breached"]
            ):
                continue

            # =================================================
            # SERIALIZE SLA ALERT
            # =================================================

            rows.append({
                **serialize_ticket(db, ticket),

                **progress,

                **(
                    escalation

                    or {
                        "is_escalated": False,
                        "escalation_level": None,
                    }
                ),

                "sla_status": (
                    "Breached"

                    if progress["sla_breached"]

                    else "At Risk"
                ),
            })

        # ====================================================
        # SORT SLA BREACHES FIRST
        # ====================================================

        rows.sort(
            key=lambda item: (
                not item["sla_breached"],
                item["sla_deadline"],
                item["id"],
            )
        )

        offset = (
            page - 1
        ) * limit

        return {
            "items":
                rows[offset:offset + limit],

            "total":
                len(rows),

            "sla_breached":
                sum(
                    row["sla_breached"]
                    for row in rows
                ),
        }

    # ========================================================
    # GET TICKET ESCALATION HISTORY
    # ========================================================

    @router.get(
        "/tickets/{ticket_id}/escalations"
    )
    def escalation_history(
        ticket_id: int,

        user=Depends(require_staff),

        db: Session = Depends(get_db),
    ):

        # ====================================================
        # VALIDATE TICKET ACCESS
        # ====================================================

        ticket = (
            visible(db, user)
            .filter(
                Ticket.id == ticket_id
            )
            .first()
        )

        if ticket is None:

            raise HTTPException(
                status_code=404,
                detail="Ticket not found",
            )

        # ====================================================
        # GET ESCALATION DELIVERY HISTORY
        # ====================================================

        query = (
            db.query(EscalationDelivery)
            .filter(
                EscalationDelivery.ticket_id
                == ticket_id
            )
        )

        # Agents can view only their own deliveries.

        if user.role == "agent":

            query = query.filter(
                EscalationDelivery.user_id
                == user.id
            )

        records = (
            query.order_by(
                EscalationDelivery.triggered_at.desc(),
                EscalationDelivery.id.desc(),
            )
            .all()
        )

        return [
            {
                "id": row.id,

                "rule_id": row.rule_id,

                "escalation_level":
                    row.escalation_level,

                "user_id":
                    row.user_id,

                "cycle_started_at":
                    row.cycle_started_at,

                "triggered_at":
                    row.triggered_at,

                "in_app_queued":
                    row.in_app_queued,

                "email_queued":
                    row.email_queued,
            }
            for row in records
        ]

    return router