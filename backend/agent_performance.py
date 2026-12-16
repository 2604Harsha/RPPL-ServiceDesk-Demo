from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import User, Department, Ticket, Feedback
from security import get_current_user


router = APIRouter(
    prefix="/api/admin/agent-performance",
    tags=["Agent Performance"],
)


# =========================================
# ADMIN PERMISSION
# =========================================

def require_admin(
    current_user: User = Depends(get_current_user)
):
    if (
        not current_user.is_active
        or current_user.role != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="Admin access required."
        )

    return current_user


# =========================================
# DATETIME HELPER
# =========================================

def normalize_datetime(value):
    if value is None:
        return None

    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)

    return value.astimezone(timezone.utc)



@router.get("")
def get_agent_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    now = datetime.now(timezone.utc)

    departments = db.query(Department).order_by(
        Department.name
    ).all()

    department_map = {
        department.id: department.name
        for department in departments
    }

    agents = db.query(User).filter(
        func.lower(User.role) == "agent"
    ).order_by(
        User.full_name
    ).all()

    agent_ids = [agent.id for agent in agents]

    tickets = db.query(Ticket).filter(
        Ticket.assigned_to.in_(agent_ids)
    ).all()

    ticket_ids = [ticket.id for ticket in tickets]

    feedback_records = db.query(Feedback).filter(
        Feedback.ticket_id.in_(ticket_ids)
    ).all()

    # Group tickets by agent

    agent_tickets = {}

    for ticket in tickets:
        agent_tickets.setdefault(
            ticket.assigned_to, []
        ).append(ticket)

    # Group feedback by ticket

    feedback_map = {}

    for feedback in feedback_records:
        feedback_map.setdefault(
            feedback.ticket_id, []
        ).append(feedback.rating)

    results = []

    for agent in agents:

        assigned_tickets = agent_tickets.get(
            agent.id, []
        )

        total = len(assigned_tickets)

        counts = {
            "new": 0,
            "assigned": 0,
            "in_progress": 0,
            "pending_user": 0,
            "on_hold": 0,
            "resolved": 0,
            "closed": 0,
            "reopened": 0,
        }

        sla_met = 0
        sla_breached = 0
        sla_completed_breached = 0

        resolution_hours = []
        ratings = []

        for ticket in assigned_tickets:

            status = str(
                ticket.status or ""
            ).strip().lower().replace(" ", "_")

            if status in counts:
                counts[status] += 1

            created_at = normalize_datetime(
                ticket.created_at
            )

            resolved_at = normalize_datetime(
                ticket.resolved_at
            )

            closed_at = normalize_datetime(
                ticket.closed_at
            )

            deadline = normalize_datetime(
                ticket.sla_deadline
            )

            completed = status in (
                "resolved",
                "closed"
            )

            completion_time = (
                resolved_at or closed_at
                if completed else None
            )

            # Resolution duration

            if (
                completed
                and completion_time
                and created_at
            ):
                hours = (
                    completion_time - created_at
                ).total_seconds() / 3600

                if hours >= 0:
                    resolution_hours.append(hours)

            # SLA calculation

            if deadline:

                if completed and completion_time:

                    if completion_time <= deadline:
                        sla_met += 1
                    else:
                        sla_breached += 1
                        sla_completed_breached += 1

                elif not completed and now > deadline:
                    sla_breached += 1

            # Employee feedback

            ratings.extend(
                feedback_map.get(ticket.id, [])
            )

        completed_count = (
            counts["resolved"] +
            counts["closed"]
        )

        pending_count = total - completed_count

        resolution_rate = (
            round(
                completed_count / total * 100,
                2
            )
            if total else None
        )

        evaluated_sla = (
            sla_met + sla_completed_breached
        )

        sla_percentage = (
            round(
                sla_met / evaluated_sla * 100,
                2
            )
            if evaluated_sla else None
        )

        average_resolution_time = (
            round(
                sum(resolution_hours) /
                len(resolution_hours),
                2
            )
            if resolution_hours else None
        )

        average_rating = (
            round(
                sum(ratings) / len(ratings),
                2
            )
            if ratings else None
        )

        results.append({
            "agent_id": agent.id,
            "employee_id": agent.employee_id,
            "agent_name": agent.full_name,
            "email": agent.email,

            "department_id": agent.department_id,

            "department": department_map.get(
                agent.department_id,
                "Unassigned"
            ),

            "designation": agent.designation,
            "is_active": bool(agent.is_active),

            "total_assigned": total,

            **counts,

            "completed": completed_count,
            "pending": pending_count,

            "sla_met": sla_met,
            "sla_breached": sla_breached,

            "sla_percentage": sla_percentage,

            "resolution_rate": resolution_rate,

            "average_resolution_hours":
                average_resolution_time,

            "average_rating": average_rating,

            "feedback_count": len(ratings),
        })

    return {
        "departments": [
            {
                "id": department.id,
                "name": department.name,
                "code": department.code,
            }
            for department in departments
        ],

        "agents": results,

        "last_updated": now.isoformat(),
    }