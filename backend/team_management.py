from collections import defaultdict

from datetime import (
    date,
    datetime,
    timedelta,
    timezone,
)

from zoneinfo import ZoneInfo

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from pydantic import BaseModel, Field

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Date,
    DateTime,
    ForeignKey,
    func,
    or_,
)

from sqlalchemy.orm import Session

from database import Base, get_db

from models import (
    Department,
    SubDepartment,
    User,
    Ticket,
    Feedback,
)

from schemas import TicketUpdate

from department_services import (
    normalize_department,
)

from approvals import (
    approval_status_expression,
    approval_state,
)


# ==========================================
# CONFIGURATION
# ==========================================

IST = ZoneInfo("Asia/Kolkata")

DEFAULT_AGENT_CAPACITY = 15

INACTIVE_STATUSES = (
    "resolved",
    "closed",
    "archived",
)

TASK_STATUSES = {
    "To Do",
    "In Progress",
    "Completed",
}

PRIORITIES = {
    "Critical",
    "High",
    "Medium",
    "Low",
}


def utc_now():

    return datetime.now(timezone.utc)


def normalize_datetime(value):

    if not value:
        return None

    if value.tzinfo is None:

        return value.replace(
            tzinfo=timezone.utc
        )

    return value.astimezone(
        timezone.utc
    )


# ==========================================
# TEAM TASK MODEL
# ==========================================

class TeamTask(Base):

    __tablename__ = "manager_team_tasks"

    id = Column(
        Integer,
        primary_key=True,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False,
        index=True,
    )

    assigned_to = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    title = Column(
        String(255),
        nullable=False,
    )

    description = Column(
        Text,
        nullable=True,
    )

    priority = Column(
        String(20),
        nullable=False,
        default="Medium",
    )

    status = Column(
        String(30),
        nullable=False,
        default="To Do",
        index=True,
    )

    due_date = Column(
        Date,
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    updated_at = Column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    completed_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )


# ==========================================
# TASK HISTORY MODEL
# ==========================================

class TeamTaskHistory(Base):

    __tablename__ = "manager_team_task_history"

    id = Column(
        Integer,
        primary_key=True,
    )

    task_id = Column(
        Integer,
        ForeignKey(
            "manager_team_tasks.id"
        ),
        nullable=False,
        index=True,
    )

    changed_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    old_status = Column(
        String(30),
        nullable=True,
    )

    new_status = Column(
        String(30),
        nullable=False,
    )

    remarks = Column(
        Text,
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class TeamTaskCreate(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=255,
    )

    description: str = Field(
        default="",
        max_length=5000,
    )

    assigned_to: int = Field(gt=0)

    priority: str = "Medium"

    due_date: date


class TeamTaskUpdate(BaseModel):

    status: str

    remarks: str = Field(
        default="",
        max_length=2000,
    )


class WorkloadAssignment(BaseModel):

    agent_id: int = Field(gt=0)


# ==========================================
# ACTIVE TICKET EXPRESSION
# ==========================================

def active_ticket_expression():

    return func.lower(
        func.trim(
            func.coalesce(
                Ticket.status,
                "",
            )
        )
    ).notin_(
        INACTIVE_STATUSES
    )


# ==========================================
# VALIDATE DEPARTMENT AGENT
# ==========================================

def get_department_agent(
    db,
    department_id,
    agent_id,
):

    agent = (
        db.query(User)

        .filter(
            User.id == agent_id,

            User.department_id
            == department_id,

            User.role == "agent",

            User.is_active.is_(True),
        )

        .first()
    )

    if not agent:

        raise HTTPException(
            status_code=400,

            detail=(
                "Select an active agent "
                "from your department."
            ),
        )

    return agent


# ==========================================
# APPROVED UNASSIGNED TICKETS
# ==========================================

def approved_unassigned_query(query):

    return query.filter(

        Ticket.assigned_to.is_(None),

        active_ticket_expression(),

        approval_status_expression()
        == "Approved",

    )


# ==========================================
# TASK SERIALIZATION
# ==========================================

def serialize_task(
    db,
    task,
):

    agent = db.get(
        User,
        task.assigned_to,
    )

    creator = db.get(
        User,
        task.created_by,
    )

    today = datetime.now(IST).date()

    return {

        "id": task.id,

        "task_number":
            f"TASK-{task.id:05d}",

        "title": task.title,

        "description":
            task.description,

        "department_id":
            task.department_id,

        "assigned_to":
            task.assigned_to,

        "agent_name": (
            agent.full_name
            if agent
            else "Unknown Agent"
        ),

        "created_by": (
            creator.full_name
            if creator
            else None
        ),

        "priority": task.priority,

        "status": task.status,

        "due_date": task.due_date,

        "created_at": task.created_at,

        "updated_at": task.updated_at,

        "completed_at":
            task.completed_at,

        "is_overdue": (
            task.status != "Completed"
            and task.due_date < today
        ),

    }


# ==========================================
# TEAM MANAGEMENT ROUTER
# ==========================================

def make_team_management_router(
    scoped_tickets,
    require_staff,
    update_ticket,
):

    router = APIRouter(
        prefix="/api/manager/team",
        tags=["Team Management"],
    )

    # ======================================
    # MANAGER PERMISSION
    # ======================================

    def require_manager(

        user=Depends(require_staff),

        db: Session = Depends(get_db),

    ):

        if (
            user.role != "manager"
            or not user.is_active
        ):

            raise HTTPException(
                status_code=403,

                detail=(
                    "Department manager "
                    "access required."
                ),
            )

        department = db.get(
            Department,
            user.department_id,
        )

        if (
            not department
            or not department.is_active
        ):

            raise HTTPException(
                status_code=403,

                detail="Department unavailable",
            )

        return user

    # ======================================
    # DEPARTMENT AGENTS AND PERFORMANCE
    # ======================================

    @router.get("/overview")
    def team_overview(

        date_from: date | None = None,

        date_to: date | None = None,

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        today = datetime.now(IST).date()

        end_day = date_to or today

        start_day = date_from or (
            end_day - timedelta(days=29)
        )

        if start_day > end_day:

            raise HTTPException(
                400,
                "Invalid date range",
            )

        if (
            end_day - start_day
        ).days > 366:

            raise HTTPException(
                400,
                "Maximum report period is 366 days",
            )

        start_time = datetime.combine(
            start_day,
            datetime.min.time(),
            tzinfo=IST,
        ).astimezone(timezone.utc)

        end_time = datetime.combine(
            end_day + timedelta(days=1),
            datetime.min.time(),
            tzinfo=IST,
        ).astimezone(timezone.utc)

        # ==================================
        # GET MANAGER DEPARTMENT
        # ==================================

        department = db.get(
            Department,
            user.department_id,
        )

        department_code = normalize_department(
            department.code
        )

        # ==================================
        # GET DEPARTMENT AGENTS
        # ==================================

        agents = (

            db.query(User)

            .filter(
                User.department_id
                == user.department_id,

                User.role == "agent",
            )

            .order_by(User.full_name.asc())

            .all()

        )

        agent_ids = [
            agent.id
            for agent in agents
        ]

        modules = {

            module.id: module.name

            for module in

            db.query(SubDepartment)

            .filter(
                SubDepartment.department_id
                == user.department_id
            )

            .all()

        }

        scope = scoped_tickets(
            db,
            user,
        )

        # ==================================
        # CURRENT AGENT TICKET COUNTS
        # ==================================

        status_counts = defaultdict(
            lambda: defaultdict(int)
        )

        status_rows = (

            scope.with_entities(

                Ticket.assigned_to,

                Ticket.status,

                func.count(Ticket.id),

            )

            .filter(
                Ticket.assigned_to.in_(
                    agent_ids
                )
            )

            .group_by(
                Ticket.assigned_to,
                Ticket.status,
            )

            .all()

        )

        for agent_id, status, count in status_rows:

            status_counts[agent_id][status] = count

        # ==================================
        # PERFORMANCE STATISTICS
        # ==================================

        performance = defaultdict(
            lambda: {
                "resolved": 0,
                "sla_met": 0,
                "sla_total": 0,
                "seconds": 0,
                "timed": 0,
                "rating_sum": 0,
                "rating_count": 0,
            }
        )

        resolved_rows = (

            scope.filter(

                Ticket.assigned_to.in_(
                    agent_ids
                ),

                Ticket.resolved_at.isnot(None),

                Ticket.resolved_at
                >= start_time,

                Ticket.resolved_at
                < end_time,

                Ticket.status.in_(
                    ["Resolved", "Closed"]
                ),

            )

            .with_entities(

                Ticket.assigned_to,

                Ticket.created_at,

                Ticket.resolved_at,

                Ticket.sla_deadline,

            )

            .all()

        )

        for (
            agent_id,
            created_at,
            resolved_at,
            sla_deadline,
        ) in resolved_rows:

            stat = performance[agent_id]

            stat["resolved"] += 1

            resolved_time = normalize_datetime(
                resolved_at
            )

            created_time = normalize_datetime(
                created_at
            )

            deadline = normalize_datetime(
                sla_deadline
            )

            if (
                created_time
                and resolved_time
                and resolved_time >= created_time
            ):

                stat["seconds"] += (
                    resolved_time - created_time
                ).total_seconds()

                stat["timed"] += 1

            if deadline and resolved_time:

                stat["sla_total"] += 1

                if resolved_time <= deadline:

                    stat["sla_met"] += 1

        # ==================================
        # AGENT FEEDBACK RATINGS
        # ==================================

        feedback_rows = (

            db.query(

                Ticket.assigned_to,

                func.sum(Feedback.rating),

                func.count(Feedback.id),

            )

            .join(
                Ticket,
                Feedback.ticket_id == Ticket.id,
            )

            .filter(

                Ticket.department_id
                == user.department_id,

                Ticket.assigned_to.in_(
                    agent_ids
                ),

                Ticket.resolved_at
                >= start_time,

                Ticket.resolved_at
                < end_time,

                Ticket.status.in_(
                    ["Resolved", "Closed"]
                ),

            )

            .group_by(Ticket.assigned_to)

            .all()

        )

        for (
            agent_id,
            rating_sum,
            rating_count,
        ) in feedback_rows:

            performance[agent_id][
                "rating_sum"
            ] = float(rating_sum or 0)

            performance[agent_id][
                "rating_count"
            ] = rating_count

        # ==================================
        # SERIALIZE AGENTS
        # ==================================

        items = []

        for agent in agents:

            counts = status_counts[
                agent.id
            ]

            stat = performance[
                agent.id
            ]

            active_workload = sum(

                value

                for status, value
                in counts.items()

                if str(
                    status or ""
                ).strip().lower()
                not in INACTIVE_STATUSES

            )

            capacity = (
                DEFAULT_AGENT_CAPACITY
            )

            available_capacity = max(
                0,
                capacity - active_workload,
            )

            workload_percentage = round(

                active_workload
                / capacity
                * 100,

                1,
            )

            items.append({

                "id": agent.id,

                "employee_id":
                    agent.employee_id,

                "full_name":
                    agent.full_name,

                "email": agent.email,

                "designation":
                    agent.designation,

                "department":
                    department.name,

                "department_code":
                    department_code,

                "sub_department_id":
                    agent.sub_department_id,

                "sub_department": modules.get(
                    agent.sub_department_id
                ),

                "is_active":
                    agent.is_active,

                "assigned":
                    counts["Assigned"],

                "in_progress":
                    counts["In Progress"],

                "pending_user":
                    counts["Pending User"],

                "on_hold":
                    counts["On Hold"],

                "total_assigned":
                    sum(counts.values()),

                "resolved_total": (
                    counts["Resolved"]
                    + counts["Closed"]
                ),

                "active_workload":
                    active_workload,

                "capacity":
                    capacity,

                "available_capacity":
                    available_capacity,

                "workload_percentage":
                    workload_percentage,

                "resolved":
                    stat["resolved"],

                "sla_met":
                    stat["sla_met"],

                "sla_breached": (
                    stat["sla_total"]
                    - stat["sla_met"]
                ),

                "sla_compliance": (

                    round(
                        stat["sla_met"]
                        / stat["sla_total"]
                        * 100,
                        1,
                    )

                    if stat["sla_total"]

                    else None

                ),

                "average_resolution_hours": (

                    round(
                        stat["seconds"]
                        / stat["timed"]
                        / 3600,
                        2,
                    )

                    if stat["timed"]

                    else None

                ),

                "rating": (

                    round(
                        stat["rating_sum"]
                        / stat["rating_count"],
                        2,
                    )

                    if stat["rating_count"]

                    else None

                ),

            })

        # ==================================
        # TEAM SUMMARY
        # ==================================

        active_agents = [
            item
            for item in items
            if item["is_active"]
        ]

        total_sla_met = sum(
            stat["sla_met"]
            for stat in performance.values()
        )

        total_sla = sum(
            stat["sla_total"]
            for stat in performance.values()
        )

        total_seconds = sum(
            stat["seconds"]
            for stat in performance.values()
        )

        timed_tickets = sum(
            stat["timed"]
            for stat in performance.values()
        )

        rating_sum = sum(
            stat["rating_sum"]
            for stat in performance.values()
        )

        rating_count = sum(
            stat["rating_count"]
            for stat in performance.values()
        )

        return {

            "department": department.name,

            "department_code":
                department_code,

            "date_from": start_day,

            "date_to": end_day,

            "agents": items,

            "summary": {

                "total_agents":
                    len(items),

                "active_agents":
                    len(active_agents),

                "inactive_agents": (
                    len(items)
                    - len(active_agents)
                ),

                "available_agents": sum(

                    1

                    for item in active_agents

                    if item["available_capacity"] > 0

                ),

                "active_workload": sum(

                    item["active_workload"]

                    for item in items

                ),

                "available_capacity": sum(

                    item["available_capacity"]

                    for item in active_agents

                ),

                "high_workload": sum(

                    1

                    for item in active_agents

                    if item["workload_percentage"] >= 85

                ),

                "unassigned":
                    approved_unassigned_query(
                        scope
                    ).count(),

                "resolved": sum(

                    item["resolved"]

                    for item in items

                ),

                "sla_compliance": (

                    round(
                        total_sla_met
                        / total_sla
                        * 100,
                        1,
                    )

                    if total_sla

                    else None

                ),

                "average_resolution_hours": (

                    round(
                        total_seconds
                        / timed_tickets
                        / 3600,
                        2,
                    )

                    if timed_tickets

                    else None

                ),

                "rating": (

                    round(
                        rating_sum
                        / rating_count,
                        2,
                    )

                    if rating_count

                    else None

                ),

            },

        }

    # ======================================
    # APPROVED UNASSIGNED TICKET QUEUE
    # ======================================

    @router.get("/workload")
    def workload_queue(

        search: str = Query(
            "",
            max_length=200,
        ),

        page: int = Query(
            1,
            ge=1,
        ),

        limit: int = Query(
            20,
            ge=1,
            le=100,
        ),

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        query = approved_unassigned_query(
            scoped_tickets(
                db,
                user,
            )
        )

        if search.strip():

            pattern = f"%{search.strip()}%"

            query = query.filter(

                or_(
                    Ticket.ticket_number.ilike(
                        pattern
                    ),

                    Ticket.subject.ilike(
                        pattern
                    ),

                    Ticket.category.ilike(
                        pattern
                    ),
                )

            )

        total = query.count()

        tickets = (

            query.order_by(

                Ticket.created_at.asc(),

                Ticket.id.asc(),

            )

            .offset(
                (page - 1) * limit
            )

            .limit(limit)

            .all()

        )

        return {

            "total": total,

            "page": page,

            "limit": limit,

            "items": [

                {

                    "id": ticket.id,

                    "ticket_number":
                        ticket.ticket_number,

                    "subject":
                        ticket.subject,

                    "category":
                        ticket.category,

                    "priority":
                        ticket.priority,

                    "status":
                        ticket.status,

                    "department_id":
                        ticket.department_id,

                    "sub_department_id":
                        ticket.sub_department_id,

                    "approval_status":
                        "Approved",

                    "created_at":
                        ticket.created_at,

                }

                for ticket in tickets

            ],

        }

    # ======================================
    # ASSIGN APPROVED TICKET
    # ======================================

    @router.post(
        "/workload/{ticket_id}/assign"
    )
    def assign_workload(

        ticket_id: int,

        data: WorkloadAssignment,

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        ticket = (

            scoped_tickets(db, user)

            .filter(
                Ticket.id == ticket_id
            )

            .with_for_update()

            .first()

        )

        if not ticket:

            raise HTTPException(
                404,
                "Ticket not found",
            )

        if ticket.assigned_to is not None:

            raise HTTPException(
                409,
                "Ticket is already assigned",
            )

        if str(
            ticket.status or ""
        ).lower() in INACTIVE_STATUSES:

            raise HTTPException(
                409,
                "Ticket cannot be assigned",
            )

        if approval_state(
            db,
            ticket,
        ) != "Approved":

            raise HTTPException(
                409,
                "Manager approval is required",
            )

        agent = get_department_agent(
            db,
            user.department_id,
            data.agent_id,
        )

        payload = {
            "assigned_to": agent.id,
        }

        if ticket.status in {
            "New",
            "Reopened",
        }:

            payload["status"] = "Assigned"

        # Reuse the existing ticket API logic.
        # This preserves SAP module validation,
        # approval validation and ticket history.

        return update_ticket(

            ticket_id=ticket.id,

            data=TicketUpdate(**payload),

            user=user,

            db=db,

        )

    # ======================================
    # GET DEPARTMENT TASKS
    # ======================================

    @router.get("/tasks")
    def list_tasks(

        status: str = "All",

        search: str = Query(
            "",
            max_length=200,
        ),

        page: int = Query(
            1,
            ge=1,
        ),

        limit: int = Query(
            20,
            ge=1,
            le=100,
        ),

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        if (
            status != "All"
            and status not in TASK_STATUSES
        ):

            raise HTTPException(
                400,
                "Invalid task status",
            )

        scope = db.query(TeamTask).filter(

            TeamTask.department_id
            == user.department_id

        )

        today = datetime.now(IST).date()

        rows = (

            scope.with_entities(

                TeamTask.status,

                func.count(TeamTask.id),

            )

            .group_by(TeamTask.status)

            .all()

        )

        counts = dict(rows)

        summary = {

            "total": sum(counts.values()),

            "todo":
                counts.get("To Do", 0),

            "in_progress":
                counts.get("In Progress", 0),

            "completed":
                counts.get("Completed", 0),

            "overdue": scope.filter(

                TeamTask.status != "Completed",

                TeamTask.due_date < today,

            ).count(),

        }

        query = scope

        if status != "All":

            query = query.filter(
                TeamTask.status == status
            )

        if search.strip():

            pattern = f"%{search.strip()}%"

            query = query.filter(

                or_(

                    TeamTask.title.ilike(
                        pattern
                    ),

                    TeamTask.description.ilike(
                        pattern
                    ),

                )

            )

        total = query.count()

        tasks = (

            query.order_by(

                TeamTask.created_at.desc(),

                TeamTask.id.desc(),

            )

            .offset(
                (page - 1) * limit
            )

            .limit(limit)

            .all()

        )

        return {

            "summary": summary,

            "total": total,

            "page": page,

            "limit": limit,

            "items": [

                serialize_task(db, task)

                for task in tasks

            ],

        }

    # ======================================
    # CREATE INTERNAL TASK
    # ======================================

    @router.post(
        "/tasks",
        status_code=201,
    )
    def create_task(

        data: TeamTaskCreate,

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        title = data.title.strip()

        if not title:

            raise HTTPException(
                400,
                "Task title is required",
            )

        if data.priority not in PRIORITIES:

            raise HTTPException(
                400,
                "Invalid priority",
            )

        agent = get_department_agent(

            db,

            user.department_id,

            data.assigned_to,

        )

        task = TeamTask(

            title=title,

            description=(
                data.description.strip()
            ),

            department_id=user.department_id,

            assigned_to=agent.id,

            created_by=user.id,

            priority=data.priority,

            status="To Do",

            due_date=data.due_date,

        )

        db.add(task)

        db.flush()

        db.add(

            TeamTaskHistory(

                task_id=task.id,

                changed_by=user.id,

                old_status=None,

                new_status="To Do",

                remarks="Task created",

            )

        )

        db.commit()

        db.refresh(task)

        return serialize_task(
            db,
            task,
        )

    # ======================================
    # UPDATE TASK STATUS
    # ======================================

    @router.patch("/tasks/{task_id}")
    def update_task(

        task_id: int,

        data: TeamTaskUpdate,

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        if data.status not in TASK_STATUSES:

            raise HTTPException(
                400,
                "Invalid task status",
            )

        task = (

            db.query(TeamTask)

            .filter(

                TeamTask.id == task_id,

                TeamTask.department_id
                == user.department_id,

            )

            .with_for_update()

            .first()

        )

        if not task:

            raise HTTPException(
                404,
                "Task not found",
            )

        old_status = task.status

        remarks = data.remarks.strip()

        if (
            old_status == data.status
            and not remarks
        ):

            return serialize_task(
                db,
                task,
            )

        task.status = data.status

        task.updated_at = utc_now()

        if data.status == "Completed":

            if old_status != "Completed":

                task.completed_at = utc_now()

        else:

            task.completed_at = None

        db.add(

            TeamTaskHistory(

                task_id=task.id,

                changed_by=user.id,

                old_status=old_status,

                new_status=task.status,

                remarks=(
                    remarks
                    or "Task status updated"
                ),

            )

        )

        db.commit()

        db.refresh(task)

        return serialize_task(
            db,
            task,
        )

    # ======================================
    # GET TASK HISTORY
    # ======================================

    @router.get("/tasks/{task_id}/history")
    def task_history(

        task_id: int,

        user=Depends(require_manager),

        db: Session = Depends(get_db),

    ):

        task = (

            db.query(TeamTask)

            .filter(

                TeamTask.id == task_id,

                TeamTask.department_id
                == user.department_id,

            )

            .first()

        )

        if not task:

            raise HTTPException(
                404,
                "Task not found",
            )

        rows = (

            db.query(
                TeamTaskHistory,
                User.full_name,
            )

            .outerjoin(

                User,

                User.id
                == TeamTaskHistory.changed_by,

            )

            .filter(

                TeamTaskHistory.task_id
                == task.id

            )

            .order_by(

                TeamTaskHistory.created_at.desc(),

                TeamTaskHistory.id.desc(),

            )

            .all()

        )

        return [

            {

                "id": history.id,

                "old_status":
                    history.old_status,

                "new_status":
                    history.new_status,

                "remarks":
                    history.remarks,

                "changed_by":
                    actor_name,

                "created_at":
                    history.created_at,

            }

            for history, actor_name in rows

        ]

    return router