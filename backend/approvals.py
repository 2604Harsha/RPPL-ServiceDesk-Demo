from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from pydantic import BaseModel, Field

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    case,
    func,
    or_,
    select,
)

from sqlalchemy.orm import Session

from database import Base, get_db

from models import (
    Department,
    Ticket,
    TicketHistory,
    User,
)

from security import require_admin
from notification_service import notify_ticket_event


# ==========================================
# APPROVAL RULE MODEL
#
# Retained for existing database and
# administration compatibility.
# Rules are no longer required because
# approval is mandatory for all new tickets.
# ==========================================

class ApprovalRule(Base):

    __tablename__ = "approval_rules"

    __table_args__ = (
        UniqueConstraint(
            "department_id",
            "category",
        ),
    )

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

    category = Column(
        String(255),
        nullable=False,
    )

    enabled = Column(
        Boolean,
        nullable=False,
        default=True,
    )


# ==========================================
# TICKET APPROVAL MODEL
# ==========================================

class TicketApproval(Base):

    __tablename__ = "ticket_approvals"

    id = Column(
        Integer,
        primary_key=True,
    )

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
        nullable=False,
        unique=True,
        index=True,
    )

    status = Column(
        String(20),
        nullable=False,
    )

    category = Column(
        String(255),
        nullable=False,
    )

    decided_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    remarks = Column(
        Text,
        nullable=False,
        default="",
    )

    decided_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class RuleInput(BaseModel):

    department_id: int = Field(
        gt=0
    )

    category: str = Field(
        min_length=1,
        max_length=255,
    )

    enabled: bool = True


class DecisionInput(BaseModel):

    decision: str = Field(
        min_length=1,
        max_length=20,
    )

    remarks: str = Field(
        default="",
        max_length=2000,
    )


# ==========================================
# ACTIVE UNASSIGNED TICKETS
# ==========================================

def active_unassigned_expression():

    return (
        Ticket.assigned_to.is_(None)

        &

        func.lower(
            func.trim(
                func.coalesce(
                    Ticket.status,
                    "",
                )
            )
        ).notin_(
            (
                "resolved",
                "closed",
                "archived",
            )
        )
    )


# ==========================================
# LEGACY APPROVAL RULE CHECK
# ==========================================

def rule_exists_expression():

    return (
        select(ApprovalRule.id)

        .where(
            ApprovalRule.department_id
            == Ticket.department_id,

            ApprovalRule.category
            == Ticket.category,

            ApprovalRule.enabled.is_(True),
        )

        .correlate(Ticket)

        .exists()
    )


# ==========================================
# MANDATORY APPROVAL STATUS EXPRESSION
#
# Every active unassigned ticket without
# an approval decision becomes Pending.
#
# No approval rule configuration required.
# ==========================================

def approval_status_expression():

    decision = (
        select(TicketApproval.status)

        .where(
            TicketApproval.ticket_id
            == Ticket.id
        )

        .correlate(Ticket)

        .scalar_subquery()
    )

    return func.coalesce(

        decision,

        case(
            (
                active_unassigned_expression(),

                "Pending",
            ),

            else_="Not Required",
        ),
    )


# ==========================================
# GET INDIVIDUAL TICKET APPROVAL STATUS
# ==========================================

def approval_state(db, ticket):

    result = (
        db.query(
            approval_status_expression()
        )

        .filter(
            Ticket.id == ticket.id
        )

        .scalar()
    )

    return result or "Not Required"


# ==========================================
# ALL CATEGORIES REQUIRE APPROVAL
# ==========================================

def category_requires_approval(
    db,
    department_id,
    category,
):

    return True


# ==========================================
# APPROVAL STATISTICS
# ==========================================

def approval_summary(query):

    expression = (
        approval_status_expression()
    )

    rows = (
        query.with_entities(
            expression,
            func.count(Ticket.id),
        )

        .group_by(expression)

        .all()
    )

    counts = {
        "Pending": 0,
        "Approved": 0,
        "Rejected": 0,
    }

    for status, count in rows:

        if status in counts:

            counts[status] = count

    return {
        "total": sum(
            counts.values()
        ),

        "pending":
            counts["Pending"],

        "approved":
            counts["Approved"],

        "rejected":
            counts["Rejected"],
    }


# ==========================================
# APPROVED TICKETS READY FOR ASSIGNMENT
#
# ONLY APPROVED + ACTIVE + UNASSIGNED
# TICKETS WILL APPEAR IN UNASSIGNED TICKETS.
# ==========================================

def approval_ready_query(query):

    return query.filter(

        active_unassigned_expression(),

        approval_status_expression()
        == "Approved",
    )


# ==========================================
# PREVENT UNAUTHORIZED TICKET PROCESSING
# ==========================================

def guard_ticket_update(
    db,
    ticket,
    target_category,
    target_agent_id,
    target_status,
):

    state = approval_state(
        db,
        ticket,
    )

    # ======================================
    # BLOCK REJECTED TICKETS
    # ======================================

    if state == "Rejected":

        if (
            target_agent_id is not None

            or target_status != ticket.status
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "This ticket has been rejected "
                    "by the department manager. "
                    "Ticket assignment and processing "
                    "are not allowed."
                ),
            )

        return

    # ======================================
    # BLOCK PENDING APPROVAL ASSIGNMENT
    # ======================================

    if state == "Pending":

        if target_agent_id is not None:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Manager approval is required "
                    "before assigning this ticket "
                    "to an agent."
                ),
            )

        # ==================================
        # BLOCK PENDING STATUS CHANGES
        # ==================================

        if target_status != ticket.status:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Please approve this ticket "
                    "before changing its status."
                ),
            )

    # ======================================
    # MANDATORY APPROVAL BEFORE ASSIGNMENT
    # ======================================

    if (
        ticket.assigned_to is None

        and target_agent_id is not None

        and state != "Approved"
    ):

        raise HTTPException(
            status_code=409,

            detail=(
                "The ticket must be approved "
                "before agent assignment."
            ),
        )


# ==========================================
# APPROVAL ROUTER
# ==========================================

def make_approval_router(
    scoped_tickets,
    require_staff,
    serialize_ticket,
):

    router = APIRouter(
        prefix="/api",
        tags=["Approvals"],
    )

    # ======================================
    # MANAGER PERMISSIONS
    # ======================================

    def require_manager(
        user=Depends(require_staff),
    ):

        if (
            user.role != "manager"

            or not user.is_active
        ):

            raise HTTPException(
                status_code=403,

                detail=(
                    "Only department managers "
                    "can access approvals."
                ),
            )

        return user

    # ======================================
    # GET ALL MANAGER APPROVALS
    # ======================================

    @router.get("/manager/approvals")
    def list_approvals(

        status: str = "Pending",

        search: str = Query(
            "",
            max_length=200,
        ),

        priority: str = "",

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

        # ==================================
        # VALIDATE APPROVAL STATUS
        # ==================================

        if status not in {
            "All",
            "Pending",
            "Approved",
            "Rejected",
        }:

            raise HTTPException(
                status_code=400,

                detail="Invalid approval status",
            )

        # ==================================
        # VALIDATE PRIORITY
        # ==================================

        if priority not in {
            "",
            "Critical",
            "High",
            "Medium",
            "Low",
        }:

            raise HTTPException(
                status_code=400,

                detail="Invalid priority",
            )

        # ==================================
        # DEPARTMENT-BASED ACCESS
        # ==================================

        scope = scoped_tickets(
            db,
            user,
        )

        # ==================================
        # APPROVAL STATISTICS
        # ==================================

        summary = approval_summary(
            scope
        )

        expression = (
            approval_status_expression()
        )

        query = scope.filter(
            expression != "Not Required"
        )

        # ==================================
        # STATUS FILTER
        # ==================================

        if status != "All":

            query = query.filter(
                expression == status
            )

        # ==================================
        # PRIORITY FILTER
        # ==================================

        if priority:

            query = query.filter(
                Ticket.priority == priority
            )

        # ==================================
        # SEARCH FILTER
        # ==================================

        if search.strip():

            pattern = (
                f"%{search.strip()}%"
            )

            query = query.filter(

                or_(

                    Ticket.ticket_number.ilike(
                        pattern
                    ),

                    Ticket.subject.ilike(
                        pattern
                    ),

                    Ticket.requester_name.ilike(
                        pattern
                    ),

                    Ticket.requester_email.ilike(
                        pattern
                    ),

                )

            )

        # ==================================
        # TOTAL COUNT
        # ==================================

        total = query.count()

        # ==================================
        # PAGINATION
        # ==================================

        rows = (

            query.add_columns(
                expression.label(
                    "approval_status"
                )
            )

            .order_by(
                Ticket.created_at.desc(),

                Ticket.id.desc(),
            )

            .offset(
                (page - 1) * limit
            )

            .limit(limit)

            .all()

        )

        # ==================================
        # GET EXISTING APPROVAL DECISIONS
        # ==================================

        ticket_ids = [

            ticket.id

            for ticket, _ in rows

        ]

        decisions = {

            decision.ticket_id: decision

            for decision in

            db.query(TicketApproval)

            .filter(

                TicketApproval.ticket_id.in_(
                    ticket_ids
                )

            )

            .all()

        }

        # ==================================
        # SERIALIZE APPROVAL REQUESTS
        # ==================================

        items = []

        for ticket, state in rows:

            decision = decisions.get(
                ticket.id
            )

            actor = (

                db.get(
                    User,
                    decision.decided_by,
                )

                if decision

                else None

            )

            item = serialize_ticket(
                db,
                ticket,
            )

            item.update(

                approval_status=state,

                approval_remarks=(

                    decision.remarks

                    if decision

                    else ""

                ),

                approved_by=(

                    actor.full_name

                    if actor

                    else None

                ),

                decided_at=(

                    decision.decided_at

                    if decision

                    else None

                ),

            )

            items.append(item)

        # ==================================
        # RETURN APPROVALS
        # ==================================

        return {

            "summary": summary,

            "items": items,

            "total": total,

            "page": page,

            "limit": limit,

        }

    # ======================================
    # APPROVE OR REJECT TICKET
    # ======================================

    @router.post(
        "/manager/approvals/{ticket_id}/decision"
    )
    def decide(

        ticket_id: int,

        data: DecisionInput,

        user=Depends(require_manager),

        db: Session = Depends(get_db),
    ):

        # ==================================
        # NORMALIZE DECISION
        # ==================================

        decision = (

            data.decision

            .strip()

            .capitalize()

        )

        remarks = data.remarks.strip()

        # ==================================
        # VALIDATE DECISION
        # ==================================

        if decision not in {
            "Approved",
            "Rejected",
        }:

            raise HTTPException(
                status_code=400,

                detail="Invalid approval decision",
            )

        # ==================================
        # REJECTION REMARKS REQUIRED
        # ==================================

        if (

            decision == "Rejected"

            and not remarks

        ):

            raise HTTPException(
                status_code=400,

                detail=(
                    "Please enter a reason "
                    "for rejecting the request."
                ),
            )

        # ==================================
        # GET DEPARTMENT TICKET
        #
        # Row lock prevents duplicate
        # simultaneous approval decisions.
        # ==================================

        ticket = (

            scoped_tickets(
                db,
                user,
            )

            .filter(
                Ticket.id == ticket_id
            )

            .with_for_update()

            .first()

        )

        if not ticket:

            raise HTTPException(
                status_code=404,

                detail="Ticket not found",
            )

        # ==================================
        # CHECK CURRENT APPROVAL STATUS
        # ==================================

        current_approval = approval_state(
            db,
            ticket,
        )

        if current_approval != "Pending":

            raise HTTPException(
                status_code=409,

                detail=(
                    "This ticket is no longer "
                    "pending approval."
                ),
            )

        # ==================================
        # CHECK EXISTING ASSIGNMENT
        # ==================================

        if ticket.assigned_to is not None:

            raise HTTPException(
                status_code=409,

                detail=(
                    "This ticket has already "
                    "been assigned."
                ),
            )

        # ==================================
        # SAVE APPROVAL DECISION
        # ==================================

        approval = TicketApproval(

            ticket_id=ticket.id,

            category=(
                ticket.category
                or "Unclassified"
            ),

            status=decision,

            decided_by=user.id,

            remarks=remarks,

            decided_at=datetime.now(
                timezone.utc
            ),

        )

        db.add(approval)

        # ==================================
        # RECORD APPROVAL HISTORY
        #
        # Approval status is separate from
        # the normal ticket lifecycle status.
        # ==================================

        history = TicketHistory(

            ticket_id=ticket.id,

            changed_by=user.id,

            old_status=ticket.status,

            new_status=ticket.status,

            remarks=(

                f"Manager approval: {decision}"

                + (

                    f" — {remarks}"

                    if remarks

                    else ""

                )

            ),

        )

        db.add(history)

        # Create the requester's approval/rejection notification
        # in the same transaction as the decision and history.
        db.flush()

        notify_ticket_event(
            db=db,
            ticket=ticket,
            event=(
                "TICKET_APPROVED"
                if decision == "Approved"
                else "TICKET_REJECTED"
            ),
            actor_id=user.id,
            history_id=history.id,
        )

        # ==================================
        # SAVE DATABASE CHANGES
        # ==================================

        db.commit()

        db.refresh(approval)

        # ==================================
        # APPROVAL SUCCESS RESPONSE
        # ==================================

        if decision == "Approved":

            return {

                "message": (
                    "Ticket approved successfully. "
                    "Ticket is now available in "
                    "Unassigned Tickets."
                ),

                "ticket_id": ticket.id,

                "ticket_number":
                    ticket.ticket_number,

                "approval_status": "Approved",

                "ready_for_assignment": True,

            }

        # ==================================
        # REJECTION SUCCESS RESPONSE
        # ==================================

        return {

            "message": (
                "Ticket rejected successfully."
            ),

            "ticket_id": ticket.id,

            "ticket_number":
                ticket.ticket_number,

            "approval_status": "Rejected",

            "ready_for_assignment": False,

        }

    # ======================================
    # ADMIN - GET LEGACY APPROVAL RULES
    #
    # Retained for compatibility.
    # These rules no longer control whether
    # a new ticket requires approval.
    # ======================================

    @router.get("/admin/approval-rules")
    def list_rules(

        admin=Depends(require_admin),

        db: Session = Depends(get_db),
    ):

        rules = (

            db.query(ApprovalRule)

            .order_by(
                ApprovalRule.department_id,

                ApprovalRule.category,
            )

            .all()

        )

        return [

            {

                "id": rule.id,

                "department_id":
                    rule.department_id,

                "category":
                    rule.category,

                "enabled":
                    rule.enabled,

                "mandatory_approval": True,

            }

            for rule in rules

        ]

    # ======================================
    # ADMIN - SAVE LEGACY APPROVAL RULE
    # ======================================

    @router.put("/admin/approval-rules")
    def save_rule(

        data: RuleInput,

        admin=Depends(require_admin),

        db: Session = Depends(get_db),
    ):

        department = (

            db.query(Department)

            .filter(
                Department.id
                == data.department_id
            )

            .with_for_update()

            .first()

        )

        if (

            not department

            or not department.is_active

        ):

            raise HTTPException(
                status_code=400,

                detail="Invalid department",
            )

        category = data.category.strip()

        if (

            not category

            or category.lower() == "unclassified"

        ):

            raise HTTPException(
                status_code=400,

                detail="Select a valid service",
            )

        rule = (

            db.query(ApprovalRule)

            .filter_by(

                department_id=department.id,

                category=category,

            )

            .first()

        )

        if not rule:

            if not data.enabled:

                raise HTTPException(
                    status_code=404,

                    detail="Approval rule not found",
                )

            rule = ApprovalRule(

                department_id=department.id,

                category=category,

                enabled=True,

            )

            db.add(rule)

        rule.enabled = data.enabled

        db.commit()

        db.refresh(rule)

        return {

            "id": rule.id,

            "department_id":
                rule.department_id,

            "category": rule.category,

            "enabled": rule.enabled,

            "mandatory_approval": True,

            "message": (
                "Rule saved. Manager approval "
                "remains mandatory for all tickets."
            ),

        }

    return router
