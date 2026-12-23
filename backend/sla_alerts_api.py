"""Dedicated SLA alerts endpoint. Keep existing escalation-history routes."""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from database import get_db
from approvals import approval_ready_query
from service_management_runtime import (
    calculate_ticket_sla_progress, get_manager_escalation_rules,
    get_ticket_escalation, TERMINAL_TICKET_STATUSES, escalation_text,
)


def make_sla_alerts_router(scoped_tickets, serializer, require_sla_manager):
    router = APIRouter(prefix="/api")

    @router.get("/sla/alerts")
    def sla_alerts(page: int = Query(1, ge=1),
                   limit: int = Query(50, ge=1, le=200),
                   user=Depends(require_sla_manager),
                   db: Session = Depends(get_db)):
        query = approval_ready_query(scoped_tickets(db, user))
        if user.role == "manager" and user.sub_department_id is not None:
            from models import Ticket
            query = query.filter(Ticket.sub_department_id == user.sub_department_id)
        rules = get_manager_escalation_rules(db, None if user.role == "admin" else user.department_id)
        now = datetime.now(timezone.utc)
        alerts = []
        for ticket in query.all():
            if escalation_text(ticket.status) in TERMINAL_TICKET_STATUSES:
                continue
            progress = calculate_ticket_sla_progress(ticket, now)
            if not progress or progress["sla_paused"]:
                continue
            # Alerts describe resolution SLA, not all non-breached tickets.
            if not progress["sla_breached"] and progress["sla_percentage"] < 75:
                continue
            row = serializer(db, ticket)
            row.update({k: v for k, v in progress.items() if not k.startswith("sla_clock") and k != "created_at"})
            row.update(get_ticket_escalation(ticket, rules, now) or {})
            alerts.append(row)
        alerts.sort(key=lambda row: (not row["sla_breached"], -row["sla_percentage"], row["id"]))
        total = len(alerts)
        breached = sum(r["sla_breached"] for r in alerts)
        return {"items": alerts[(page-1)*limit:page*limit], "total": total,
                "sla_breached": breached, "at_risk": total-breached,
                "page": page, "limit": limit}
    return router
