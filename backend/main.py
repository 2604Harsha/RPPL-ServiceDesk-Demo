import os
import uuid

from fastapi import (
    Body,
    Depends,
    FastAPI,
    HTTPException,
    Query,
    Request,
)

from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware

from urllib.parse import quote

from sqlalchemy import Column, Integer, func, or_, and_, case, inspect, MetaData, Table, select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from collections import Counter
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field

from it_assets import router as it_assets_router

from agent_performance import (
    router as agent_performance_router,
)

from organization_management import (
    router as organization_management_router,
    serialize_department,
    seed_organization_defaults,
)

from database import Base, engine, get_db

from email_service import (
    calculate_priority,
    create_ticket_from_email,
    now,
    queue_password_link,
    queue_resolution_email,
)

from models import (
    Department,
    SubDepartment,
    EmailOutbox,
    EmailMessage,
    TicketAttachment,
    Feedback,
    FeedbackToken,
    PasswordToken,
    Ticket,
    TicketHistory,
    User,
    Site,
    ServiceCatalog,
    EscalationDelivery,
    Notification,
    KnowledgeArticle,
    Announcement,
)

from ticket_options import (
    build_ticket_options,
    validate_ticket_selection,
)

from reporting import make_reporting_router

from schemas import (
    DemoEmailRequest,
    FeedbackRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    TicketCreate,
    TicketUpdate,
    TicketAttachmentResponse,
    UserCreate,
    UserUpdate,
)

from ticket_attachments import (
    MAX_ATTACHMENT_BYTES,
    add_ticket_attachment,
)

from security import (
    create_access_token,
    get_current_user,
    hash_password,
    hash_token,
    require_admin,
    verify_password,
)

from notification_service import (
    notify_ticket_event,
    notify_status_change,
    clear_user_notifications,
)

from notification_routes import (
    make_notification_router,
)

from approvals import (
    make_approval_router,
    approval_summary,
    approval_ready_query,
    guard_ticket_update,
    approval_state,
)

from service_management import (
    router as service_management_router,
)

from service_management_runtime import (
    get_manager_escalation_data,
    get_manager_escalation_rules,
    get_ticket_escalation,
    get_catalog_services,
    get_department_catalog,
    get_all_catalog_services,
    resolve_department_code,
    resolve_module_code,
    canonical_category,
    calculate_catalog_deadline,
    restart_ticket_sla,
    calculate_ticket_sla_progress,
    TERMINAL_TICKET_STATUSES,
)

from team_management import (
    make_team_management_router,
)

from employee_services import (
    router as employee_services_router,
)

# Import before Base.metadata.create_all to register the new template table.
from agent_resources import make_agent_resources_router


# ============================================================
# ADDITIONAL SCHEMAS
# ============================================================

class TicketStatusUpdate(BaseModel):

    status: str = Field(
        min_length=1,
        max_length=40,
    )
    resolution_notes: str | None = Field(default=None, max_length=20000)


class EmployeeNotificationState(Base):

    __tablename__ = "employee_notification_states"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    user_id = Column(
        Integer,
        nullable=False,
        unique=True,
        index=True,
    )

    last_cleared_event_id = Column(
        Integer,
        nullable=False,
        default=0,
    )


# ============================================================
# DATABASE INITIALIZATION
# ============================================================

Base.metadata.create_all(bind=engine)

with Session(bind=engine) as db:

    seed_organization_defaults(db)


# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="RPPL Service Desk API",
    version="1.0.0",
)


# ============================================================
# CORS CONFIGURATION
# ============================================================

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

frontend_url = (
    os.getenv("FRONTEND_URL", "")
    .strip()
    .rstrip("/")
)

if frontend_url and frontend_url not in allowed_origins:

    allowed_origins.append(frontend_url)


# ============================================================
# DEPARTMENT AND SAP MODULE HELPERS
# ============================================================

def ticket_department_code(department):

    return resolve_department_code(
        department
    )


def module_code(module):

    return resolve_module_code(module) or None


def active_module(
    db,
    department_id,
    module_id,
):

    module = (
        db.get(SubDepartment, module_id)
        if module_id
        else None
    )

    if (
        module
        and module.is_active
        and module.department_id == department_id
        and module_code(module)
    ):
        return module

    return None


# ============================================================
# GET DEPARTMENT TICKET CATEGORIES
# ============================================================

def ticket_categories(
    db,
    department,
    module_id=None,
):

    if (
        not department
        or not department.is_active
    ):
        return []

    return get_catalog_services(
        db=db,
        department_id=department.id,
        sub_department_id=module_id,
    )


# ============================================================
# GET TICKET PROCESSING OPTIONS
# ============================================================

def ticket_processing_options(
    db,
    ticket,
    user,
):

    department = (
        db.get(
            Department,
            ticket.department_id,
        )
        if ticket.department_id
        else None
    )

    code = ticket_department_code(
        department
    )

    modules = []

    if (
        department
        and department.is_active
        and code == "SAP"
    ):

        query = (
            db.query(SubDepartment)
            .filter_by(
                department_id=department.id,
                is_active=True,
            )
        )

        if user.role == "agent":

            query = query.filter(
                SubDepartment.id
                == user.sub_department_id
            )

        for module in query.order_by(
            SubDepartment.name.asc()
        ).all():

            if module_code(module):

                modules.append({
                    "id": module.id,
                    "name": module.name,
                    "code": module_code(module),
                    "categories": ticket_categories(
                        db,
                        department,
                        module.id,
                    ),
                })

    return {
        "department_code": code,
        "categories": (
            ticket_categories(
                db,
                department,
                ticket.sub_department_id,
            )
            if code != "SAP"
            else []
        ),
        "sub_departments": modules,
    }


# ============================================================
# RESOLVE TICKET SAP MODULE
# ============================================================

def resolve_ticket_module(
    db,
    department,
    category,
    module_id=None,
):

    code = ticket_department_code(
        department
    )

    if code != "SAP":

        if module_id is not None:

            raise HTTPException(
                400,
                "SAP module is not applicable",
            )

        return None

    if not active_module(
        db,
        department.id,
        module_id,
    ):

        raise HTTPException(
            400,
            "Select an active SAP module",
        )

    return module_id


# ============================================================
# GET USER WORKSPACE
# ============================================================

def get_user_workspace(
    db,
    user,
):

    department = (
        db.get(
            Department,
            user.department_id,
        )
        if user.department_id
        else None
    )

    module = active_module(
        db,
        user.department_id,
        user.sub_department_id,
    )

    code = ticket_department_code(
        department
    )

    selected_module_code = module_code(
        module
    )

    services = []

    if department and department.is_active:

        if (
            code == "SAP"
            and user.role == "manager"
        ):

            services = get_department_catalog(
                db,
                department.id,
            )

        else:

            services = ticket_categories(
                db,
                department,
                module.id
                if code == "SAP" and module
                else None,
            )

    return {
        "department_id": user.department_id,

        "department": (
            department.name
            if department
            else None
        ),

        "department_code": code,

        "department_active": bool(
            department and department.is_active
        ),

        "sub_department_id": (
            module.id if module else None
        ),

        "sub_department": (
            module.name if module else None
        ),

        "sub_department_code":
            selected_module_code,

        "services": services,
    }


# ============================================================
# VALIDATE LOGIN WORKSPACE
# ============================================================

def validate_login_workspace(
    db: Session,
    user: User,
    data: LoginRequest,
):

    selected_workspace = data.workspace
    selected_module = data.sap_module

    role = str(
        user.role or ""
    ).strip().lower()

    if selected_workspace not in {
        "IT",
        "SAP",
        "ADMIN",
    }:

        raise HTTPException(
            400,
            "Invalid workspace selected.",
        )

    if selected_workspace == "SAP":

        if selected_module not in {
            "PS",
            "MM",
            "FI",
            "PM",
        }:

            raise HTTPException(
                status_code=400,
                detail="Please select a valid SAP module.",
            )

    elif selected_module is not None:

        raise HTTPException(
            status_code=400,
            detail=(
                "SAP module is not applicable "
                "to IT or Admin workspace."
            ),
        )

    # Admin workspace restriction.

    if selected_workspace == "ADMIN":

        if role != "admin":

            raise HTTPException(
                status_code=403,
                detail=(
                    "Access denied. Only administrators "
                    "are authorized to use Admin Login."
                ),
            )

        return

    if role == "admin":

        raise HTTPException(
            status_code=403,
            detail="Please sign in through Admin Login.",
        )

    if role == "employee" and selected_workspace == "IT":
        return

    if role not in {
        "employee",
        "agent",
        "manager",
    }:

        raise HTTPException(
            status_code=403,
            detail="Unauthorized account role.",
        )

    workspace = get_user_workspace(
        db,
        user,
    )

    department_code = workspace.get(
        "department_code"
    )

    department_active = workspace.get(
        "department_active"
    )

    assigned_module = workspace.get(
        "sub_department_code"
    )

    if not department_active:

        raise HTTPException(
            status_code=403,
            detail="Your assigned department is unavailable.",
        )

    # IT workspace restriction.

    if selected_workspace == "IT":

        if department_code != "IT":

            raise HTTPException(
                status_code=403,
                detail=(
                    "Access denied. Your account is not "
                    "authorized to access IT Tickets."
                ),
            )

        return

    # SAP workspace restriction.

    if selected_workspace == "SAP":

        if department_code != "SAP":

            raise HTTPException(
                status_code=403,
                detail=(
                    "Access denied. Your account is not "
                    "authorized to access SAP Tickets."
                ),
            )

        # Existing SAP department-wide manager behaviour.

        if role == "manager":
            return

        if not assigned_module:

            raise HTTPException(
                status_code=403,
                detail=(
                    "No SAP module is assigned to your account. "
                    "Please contact the administrator."
                ),
            )

        if assigned_module != selected_module:

            raise HTTPException(
                status_code=403,
                detail=(
                    f"Access denied. Your account is assigned "
                    f"to SAP {assigned_module}. Please select "
                    f"SAP {assigned_module} to sign in."
                ),
            )

        return

    raise HTTPException(
        status_code=403,
        detail="Workspace access denied.",
    )


# ============================================================
# LOGIN
# ============================================================

@app.post("/api/auth/login")
def login(
    data: LoginRequest,
    db: Session = Depends(get_db),
):

    username = data.username.strip().lower()

    user = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == username,
                func.lower(User.employee_id) == username,
            )
        )
        .first()
    )

    if (
        not user
        or not user.is_active
        or not user.password_hash
        or not verify_password(
            data.password,
            user.password_hash,
        )
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
        )

    validate_login_workspace(
        db=db,
        user=user,
        data=data,
    )

    access_token = create_access_token(
        user,
        workspace=data.workspace,
        sap_module=data.sap_module,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_user(db, user),
        "workspace": data.workspace,
        "sap_module": data.sap_module,
    }


# ============================================================
# SERIALIZE USER
# ============================================================

def serialize_user(
    db,
    user,
):

    workspace = get_user_workspace(
        db,
        user,
    )

    return {
        "id": user.id,
        "employee_id": user.employee_id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "designation": user.designation,
        **workspace,
        "is_active": user.is_active,
    }


# ============================================================
# SERIALIZE TICKET
# ============================================================

def serialize_ticket(
    db,
    ticket,
):

    data = {
        column.name: getattr(
            ticket,
            column.name,
        )
        for column in Ticket.__table__.columns
    }

    department = (
        db.get(
            Department,
            ticket.department_id,
        )
        if ticket.department_id
        else None
    )

    agent = (
        db.get(
            User,
            ticket.assigned_to,
        )
        if ticket.assigned_to
        else None
    )

    data["department"] = (
        department.name
        if department
        else "Manual Triage"
    )

    module = (
        db.get(
            SubDepartment,
            ticket.sub_department_id,
        )
        if ticket.sub_department_id
        else None
    )

    data["sub_department"] = (
        module.name if module else None
    )

    data["sub_department_code"] = (
        module_code(module)
    )

    data["department_code"] = (
        ticket_department_code(department)
    )

    data["agent_name"] = (
        agent.full_name
        if agent
        else "Unassigned"
    )

    for key in list(data):
        if key.startswith("sla_clock"):
            data.pop(key)
    progress = calculate_ticket_sla_progress(ticket)
    if progress:
        data.update({k: v for k, v in progress.items() if not k.startswith("sla_clock") and k != "created_at"})
    else:
        terminal = str(ticket.status or "").strip().lower() in TERMINAL_TICKET_STATUSES
        data.update({"sla_breached": False, "sla_percentage": None,
                     "sla_deadline": ticket.sla_deadline if terminal else None,
                     "sla_status": "Historical" if terminal else "Not Started"})

    return data


# ============================================================
# UNASSIGNED TICKETS
# ============================================================

INACTIVE_ASSIGNMENT_STATUSES = (
    "resolved",
    "closed",
    "archived",
)


def is_unassigned_ticket(ticket):

    return (
        ticket.assigned_to is None

        and str(
            ticket.status or ""
        ).strip().lower()

        not in INACTIVE_ASSIGNMENT_STATUSES
    )


def filter_unassigned_tickets(query):

    return query.filter(

        Ticket.assigned_to.is_(None),

        func.lower(
            func.trim(
                func.coalesce(
                    Ticket.status,
                    "",
                )
            )
        ).notin_(
            INACTIVE_ASSIGNMENT_STATUSES
        ),
    )


# ============================================================
# ROLE-BASED TICKET SCOPING
# ============================================================

def scoped_tickets(
    db,
    user,
):

    query = db.query(Ticket)

    if not user.is_active:

        return query.filter(
            Ticket.id.is_(None)
        )

    if user.role == "admin":
        return query

    if user.role == "employee":

        return query.filter(
            Ticket.requester_id == user.id
        )

    workspace = get_user_workspace(
        db,
        user,
    )

    if not workspace["department_active"]:

        return query.filter(
            Ticket.id.is_(None)
        )

    query = query.filter(
        Ticket.department_id
        == user.department_id
    )

    if user.role == "manager":
        return query

    if user.role == "agent":

        query = query.filter(
            Ticket.assigned_to == user.id
        )

        if workspace["department_code"] == "SAP":

            if not workspace["sub_department_id"]:

                return query.filter(
                    Ticket.id.is_(None)
                )

            query = query.filter(
                Ticket.sub_department_id
                == workspace["sub_department_id"]
            )

        return query

    return query.filter(
        Ticket.id.is_(None)
    )


# ============================================================
# GET AUTHORIZED TICKET
# ============================================================

def get_ticket(
    db,
    user,
    ticket_id,
):

    ticket = (
        scoped_tickets(db, user)
        .filter(Ticket.id == ticket_id)
        .first()
    )

    if not ticket:

        raise HTTPException(
            404,
            "Ticket not found",
        )

    return ticket


# ============================================================
# ROLE DEPENDENCIES
# ============================================================

def require_staff(
    user=Depends(get_current_user),
):

    if (
        not user.is_active
        or user.role not in {
            "admin",
            "agent",
            "manager",
        }
    ):

        raise HTTPException(
            403,
            "Support staff access required",
        )

    return user


def require_sla_manager(user=Depends(get_current_user)):
    if not user.is_active or user.role not in {"admin", "manager"}:
        raise HTTPException(403, "Admin or department manager access required")
    return user


def require_employee(
    user=Depends(get_current_user),
):

    if (
        not user.is_active
        or user.role != "employee"
    ):

        raise HTTPException(
            403,
            "Employee access required",
        )

    return user


def visible_tickets(
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    return scoped_tickets(
        db,
        user,
    )


# ============================================================
# REPORTING AND APPROVAL ROUTERS
# ============================================================

app.include_router(
    make_reporting_router(visible_tickets),
    prefix="/api",
)

app.include_router(
    make_approval_router(
        scoped_tickets,
        require_staff,
        serialize_ticket,
    )
)


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/")
def home():

    return {
        "message": "RPPL Service Desk API is running"
    }


# ============================================================
# CURRENT USER
# ============================================================

@app.get("/api/auth/me")
def current_user(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    return serialize_user(
        db,
        user,
    )


# ============================================================
# LOGOUT
# ============================================================

@app.post("/api/auth/logout")
def logout(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    user.token_version += 1

    db.commit()

    return {
        "message": "Logged out successfully"
    }


# ============================================================
# FORGOT PASSWORD
# ============================================================

@app.post("/api/auth/forgot-password")
def forgot_password(
    data: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):

    username = data.username.strip().lower()

    user = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == username,

                func.lower(User.employee_id) == username,
            ),
            User.is_active.is_(True),
        )
        .with_for_update()
        .populate_existing()
        .first()
    )

    if user:

        queue_password_link(
            db,
            user,
            "reset",
        )

        db.commit()

    return {
        "message": (
            "If your account is registered, "
            "a password reset link will be sent."
        )
    }


# ============================================================
# RESET PASSWORD
# ============================================================

@app.post("/api/auth/reset-password")
def reset_password(
    data: ResetPasswordRequest,
    db: Session = Depends(get_db),
):

    token_hash = hash_token(data.token)

    token_owner = (
        db.query(PasswordToken.user_id)
        .filter_by(token_hash=token_hash, used=False)
        .first()
    )

    if not token_owner:
        raise HTTPException(400, "Invalid or expired password link")

    # Use the same lock order as employee updates and password changes.
    user = (
        db.query(User)
        .filter(User.id == token_owner[0])
        .with_for_update()
        .populate_existing()
        .first()
    )

    if not user:
        raise HTTPException(400, "Invalid account")

    record = (
        db.query(PasswordToken)
        .filter_by(token_hash=token_hash, user_id=user.id, used=False)
        .with_for_update()
        .populate_existing()
        .first()
    )

    if not record or record.expires_at <= now():
        raise HTTPException(400, "Invalid or expired password link")

    if (
        record.purpose == "reset"
        and not user.is_active
    ):

        raise HTTPException(
            400,
            "Account unavailable",
        )

    user.password_hash = hash_password(
        data.password
    )

    if record.purpose == "activation":

        user.is_active = True

    user.token_version += 1

    (
        db.query(PasswordToken)
        .filter_by(
            user_id=user.id,
            used=False,
        )
        .update({
            "used": True,
        })
    )

    db.commit()

    return {
        "message": "Password updated successfully"
    }


# ============================================================
# GET DEPARTMENTS
# ============================================================

@app.get("/api/departments")
def departments(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    return (
        db.query(Department)
        .filter_by(is_active=True)
        .all()
    )


# ============================================================
# ADMIN DEPARTMENTS
# ============================================================

@app.get("/api/admin/departments")
def list_admin_departments(
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    records = (
        db.query(Department)
        .order_by(
            Department.name.asc(),
            Department.id.asc(),
        )
        .all()
    )

    return [
        serialize_department(db, department)
        for department in records
    ]


# ============================================================
# ADMIN USERS
# ============================================================

EMPLOYEE_PROFILE_FIELDS = (
    "mobile_number",
    "project_name",
    "site_location",
    "reporting_manager",
    "employment_type",
)


def employee_profile_values(data):
    """Convert blank optional values to NULL before saving."""
    return {
        key: (getattr(data, key, "") or "").strip() or None
        for key in EMPLOYEE_PROFILE_FIELDS
    }


def serialize_admin_employee(db, user):
    """Include profile information only in administrator account APIs."""
    return {
        **serialize_user(db, user),
        **{key: getattr(user, key, None) for key in EMPLOYEE_PROFILE_FIELDS},
        "created_at": user.created_at,
    }


@app.get("/api/admin/employee-profile-options")
def employee_profile_options(
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):
    # Site Management is the source of active site locations.
    site_rows = (
        db.query(Site.location)
        .filter(Site.is_active.is_(True), Site.location.isnot(None))
        .distinct()
        .all()
    )
    # Project Name is sourced from the same active Organization Sites master.
    project_rows = (
        db.query(Site.name)
        .filter(Site.is_active.is_(True), Site.name.isnot(None))
        .distinct()
        .all()
    )

    def clean_options(rows):
        # The existing employee profile columns are limited to 150 characters.
        # Do not silently truncate a source value into a different name.
        values = {
            row[0].strip() for row in rows
            if isinstance(row[0], str) and 0 < len(row[0].strip()) <= 150
        }
        return sorted(values, key=str.casefold)

    return {
        "project_names": clean_options(project_rows),
        "site_locations": clean_options(site_rows),
    }


@app.get("/api/admin/users")
def list_users(
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    return [
        serialize_admin_employee(db, user)
        for user in db.query(User).all()
    ]


# ============================================================
# CREATE USER
# ============================================================

@app.post("/api/admin/users")
def create_user(
    data: UserCreate,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    email = str(data.email).lower()

    domain = os.getenv(
        "ALLOWED_EMAIL_DOMAIN",
        "rithwikprojects.com",
    )

    if not email.endswith(
        "@" + domain.lower()
    ):

        raise HTTPException(
            400,
            "Official company email required",
        )

    department = db.get(
        Department,
        data.department_id,
    )

    if not department or not department.is_active:

        raise HTTPException(
            400,
            "Invalid department",
        )

    module_id = data.sub_department_id

    is_sap = (
        ticket_department_code(department)
        == "SAP"
    )

    if module_id is not None and (
        not is_sap
        or data.role == "manager"
        or not active_module(
            db,
            department.id,
            module_id,
        )
    ):

        raise HTTPException(
            400,
            "Invalid SAP module for this account",
        )

    if (
        is_sap
        and data.role in {"agent", "employee"}
        and module_id is None
    ):

        raise HTTPException(
            400,
            "SAP module is required for employees and agents",
        )

    existing = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == email,
                func.lower(User.employee_id)
                == data.employee_id.lower(),
            )
        )
        .first()
    )

    if existing:

        raise HTTPException(
            409,
            "Employee ID or email already exists",
        )

    user = User(
        employee_id=data.employee_id,
        full_name=data.full_name,
        email=email,
        department_id=data.department_id,
        sub_department_id=module_id,
        designation=data.designation,
        role=data.role,
        is_active=False,
        **employee_profile_values(data),
    )

    db.add(user)
    db.flush()

    queue_password_link(
        db,
        user,
        "activation",
    )

    db.commit()

    return {
        "message": "Account created. Activation email queued."
    }

# ============================================================
# ADMIN USER ACTIONS
# ============================================================

def get_admin_managed_user(
    db: Session,
    user_id: int,
    *,
    lock: bool = False,
):
    query = db.query(User).filter(User.id == user_id)
    if lock:
        query = query.with_for_update().populate_existing()

    user = query.first()

    if not user:
        raise HTTPException(404, "Employee account not found")

    return user


def ensure_managed_account(user, admin):
    if user.id == admin.id or str(user.role or "").strip().lower() == "admin":
        raise HTTPException(
            403,
            "Administrator accounts cannot be modified or deleted",
        )


@app.get("/api/admin/users/{user_id}")
def view_user(
    user_id: int,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = get_admin_managed_user(db, user_id)
    return serialize_admin_employee(db, user)


@app.put("/api/admin/users/{user_id}")
def update_user(
    user_id: int,
    data: UserUpdate,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = get_admin_managed_user(db, user_id, lock=True)
    ensure_managed_account(user, admin)

    employee_id = data.employee_id.strip()
    full_name = data.full_name.strip()
    designation = data.designation.strip()
    email = str(data.email).strip().lower()

    domain = os.getenv(
        "ALLOWED_EMAIL_DOMAIN",
        "rithwikprojects.com",
    ).strip().lower()

    if not email.endswith("@" + domain):
        raise HTTPException(400, "Official company email required")

    if len(email) > 255:
        raise HTTPException(400, "Email must not exceed 255 characters")

    department = db.get(Department, data.department_id)

    if not department or not department.is_active:
        raise HTTPException(400, "Invalid or inactive department")

    module_id = data.sub_department_id
    is_sap = ticket_department_code(department) == "SAP"

    if module_id is not None and (
        not is_sap
        or data.role == "manager"
        or not active_module(db, department.id, module_id)
    ):
        raise HTTPException(400, "Invalid SAP module for this account")

    if is_sap and data.role in {"agent", "employee"} and module_id is None:
        raise HTTPException(
            400,
            "SAP module is required for employees and agents",
        )

    # Login accepts either email or employee ID; reject ambiguous identifiers.
    identifiers = [employee_id.lower(), email]
    duplicate = (
        db.query(User.id)
        .filter(
            User.id != user_id,
            or_(
                func.lower(User.employee_id).in_(identifiers),
                func.lower(User.email).in_(identifiers),
            ),
        )
        .first()
    )

    if duplicate:
        raise HTTPException(409, "Employee ID or email already exists")

    email_changed = str(user.email).lower() != email
    access_changed = (
        user.role != data.role
        or user.department_id != department.id
        or user.sub_department_id != module_id
    )

    # Keep active work accessible after a change of role or workspace.
    if access_changed or email_changed:
        active_ticket = (
            db.query(Ticket.id)
            .filter(
                Ticket.assigned_to == user.id,
                func.lower(
                    func.trim(func.coalesce(Ticket.status, ""))
                ).notin_(INACTIVE_ASSIGNMENT_STATUSES),
            )
            .first()
        )
        if active_ticket:
            raise HTTPException(
                409,
                "Reassign active tickets before changing the email, department, module or role.",
            )

    if access_changed:
        default_service = (
            db.query(ServiceCatalog.id)
            .filter(ServiceCatalog.default_agent_id == user.id)
            .first()
        )
        if default_service:
            raise HTTPException(
                409,
                "Remove this employee as a default service agent before changing access.",
            )

    try:
        user.employee_id = employee_id
        user.full_name = full_name
        user.email = email
        user.designation = designation
        user.department_id = department.id
        user.sub_department_id = module_id
        user.role = data.role

        # Preserve existing values when older clients omit optional fields.
        # Explicit null or blank input clears the corresponding field.
        for key, value in employee_profile_values(data).items():
            if key in data.model_fields_set:
                setattr(user, key, value)

        # Revoke existing JWT sessions when their authorization changes.
        if access_changed or email_changed:
            user.token_version = (user.token_version or 0) + 1

        if email_changed:
            # The new email address must be verified before sign-in.
            user.is_active = False
            user.password_hash = None

            db.query(PasswordToken).filter(
                PasswordToken.user_id == user.id,
                PasswordToken.used.is_(False),
            ).update({"used": True}, synchronize_session=False)

            db.flush()
            queue_password_link(db, user, "activation")

        db.commit()

    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            409, "Employee ID or email conflicts with an existing account"
        ) from exc
    except Exception:
        db.rollback()
        raise

    db.refresh(user)

    return {
        "message": (
            "Employee updated. New activation email queued."
            if email_changed
            else "Employee account updated successfully."
        ),
        "user": serialize_admin_employee(db, user),
    }


# ============================================================
# PERMANENT USER DELETE - PRESERVE SUPPORT RECORDS
# ============================================================

def detach_additional_user_dependencies(db: Session, user):
    """Preserve rows in additional modules rather than cascade-delete them.

    The supplied models are handled explicitly below. For other actual
    database tables, only an optional, single-column account reference can
    be cleared automatically. Required or composite references are blocked
    until their business-specific reassignment is handled.
    """
    handled = {
        (Ticket.__tablename__, "requester_id"),
        (Ticket.__tablename__, "assigned_to"),
        (TicketHistory.__tablename__, "changed_by"),
        (TicketAttachment.__tablename__, "uploaded_by"),
        (ServiceCatalog.__tablename__, "default_agent_id"),
        (KnowledgeArticle.__tablename__, "created_by"),
        (Announcement.__tablename__, "created_by"),
        (Notification.__tablename__, "user_id"),
        (Notification.__tablename__, "actor_id"),
        (EscalationDelivery.__tablename__, "user_id"),
        (PasswordToken.__tablename__, "user_id"),
        (EmployeeNotificationState.__tablename__, "user_id"),
    }

    connection = db.connection()
    inspector = inspect(connection)
    metadata = MetaData()
    detached_count = 0

    for table_name in inspector.get_table_names():
        for fk in inspector.get_foreign_keys(table_name):
            if fk.get("referred_table") != User.__tablename__:
                continue

            referred_schema = fk.get("referred_schema")
            if referred_schema not in (None, inspector.default_schema_name):
                continue

            referred = fk.get("referred_columns") or []
            constrained = fk.get("constrained_columns") or []

            if not referred or len(referred) != len(constrained):
                continue

            if (
                list(referred) == ["id"]
                and len(constrained) == 1
                and (table_name, constrained[0]) in handled
            ):
                continue

            table = Table(
                table_name,
                metadata,
                autoload_with=connection,
                resolve_fks=False,
            )

            values = [getattr(user, parent_column) for parent_column in referred]
            if any(value is None for value in values):
                continue

            conditions = [
                table.c[child_column] == value
                for child_column, value in zip(constrained, values)
            ]

            linked = connection.execute(
                select(table.c[constrained[0]])
                .where(*conditions)
                .limit(1)
            ).first()

            if linked is None:
                continue

            if (
                list(referred) == ["id"]
                and len(constrained) == 1
                and table.c[constrained[0]].nullable
            ):
                result = connection.execute(
                    table.update()
                    .where(*conditions)
                    .values({table.c[constrained[0]]: None})
                )
                detached_count += max(result.rowcount, 0)
                continue

            column_names = ", ".join(constrained)
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Additional module records require this employee reference "
                    f"({table_name}.{column_names}). Reassign those records "
                    "before permanent deletion."
                ),
            )

    return detached_count


@app.delete("/api/admin/users/{user_id}")
def delete_user(
    user_id: int,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = get_admin_managed_user(db, user_id, lock=True)
    ensure_managed_account(user, admin)

    former_employee = f"{user.full_name} ({user.employee_id})"

    try:
        additional_references_detached = detach_additional_user_dependencies(db, user)

        # Historical requester_name, requester_email and employee_id are
        # snapshots on tickets. Keep them, and clear only the account FK.
        # Explicitly retain the ticket's updated_at and all SLA timestamps.
        requester_tickets = db.query(Ticket).filter(
            Ticket.requester_id == user.id
        ).update(
            {
                Ticket.requester_id: None,
                Ticket.updated_at: Ticket.updated_at,
            },
            synchronize_session=False,
        )

        # Existing assigned tickets become unassigned; statuses, SLA,
        # descriptions, attachments, feedback and history remain intact.
        assigned_rows = (
            db.query(Ticket.id, Ticket.status)
            .filter(Ticket.assigned_to == user.id)
            .with_for_update()
            .all()
        )

        assigned_tickets = db.query(Ticket).filter(
            Ticket.assigned_to == user.id
        ).update(
            {
                Ticket.assigned_to: None,
                Ticket.updated_at: Ticket.updated_at,
            },
            synchronize_session=False,
        )

        # Preserve former employee attribution in the history remarks
        # before releasing the deleted user's foreign-key references.
        history_records = db.query(TicketHistory).filter(
            TicketHistory.changed_by == user.id
        ).update(
            {
                TicketHistory.changed_by: None,
                TicketHistory.remarks: (
                    func.coalesce(TicketHistory.remarks, "")
                    + f"\nFormer employee: {former_employee}"
                ),
            },
            synchronize_session=False,
        )

        # Record the assignment removal without changing ticket status.
        for ticket_id, status in assigned_rows:
            db.add(TicketHistory(
                ticket_id=ticket_id,
                changed_by=admin.id,
                old_status=status,
                new_status=status,
                remarks=(
                    f"Assignment cleared because employee "
                    f"{former_employee} was permanently deleted."
                ),
            ))

        # Keep attachment binaries and notification history for other
        # recipients, clearing references to the deleted account.
        attachment_records = db.query(TicketAttachment).filter(
            TicketAttachment.uploaded_by == user.id
        ).update(
            {TicketAttachment.uploaded_by: None},
            synchronize_session=False,
        )

        db.query(Notification).filter(
            Notification.actor_id == user.id
        ).update(
            {Notification.actor_id: None},
            synchronize_session=False,
        )

        service_assignments = db.query(ServiceCatalog).filter(
            ServiceCatalog.default_agent_id == user.id
        ).update(
            {ServiceCatalog.default_agent_id: None},
            synchronize_session=False,
        )

        # These two existing created_by columns are NOT NULL. Retain
        # their content by transferring the reference to the acting admin.
        articles_transferred = db.query(KnowledgeArticle).filter(
            KnowledgeArticle.created_by == user.id
        ).update(
            {KnowledgeArticle.created_by: admin.id},
            synchronize_session=False,
        )

        announcements_transferred = db.query(Announcement).filter(
            Announcement.created_by == user.id
        ).update(
            {Announcement.created_by: admin.id},
            synchronize_session=False,
        )

        # Remove account-specific credentials and delivery state.
        # Escalation delivery records are recipient-specific; the ticket,
        # escalation rules, and other recipients' deliveries are retained.
        db.query(PasswordToken).filter(
            PasswordToken.user_id == user.id
        ).delete(synchronize_session=False)

        db.query(EmployeeNotificationState).filter(
            EmployeeNotificationState.user_id == user.id
        ).delete(synchronize_session=False)

        db.query(Notification).filter(
            Notification.user_id == user.id
        ).delete(synchronize_session=False)

        escalation_deliveries_removed = db.query(EscalationDelivery).filter(
            EscalationDelivery.user_id == user.id
        ).delete(synchronize_session=False)

        # Remove the actual users row, rather than just deactivating it.
        db.delete(user)
        db.commit()

    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            409,
            "Permanent deletion was rolled back because additional database "
            "records still reference this employee. No partial deletion was saved.",
        ) from exc
    except Exception:
        db.rollback()
        raise

    return {
        "message": (
            "Employee account permanently deleted. "
            "Existing tickets have been retained."
        ),
        "deleted_user_id": user_id,
        "requester_tickets_detached": requester_tickets,
        "assigned_tickets_unassigned": assigned_tickets,
        "history_records_detached": history_records,
        "attachments_detached": attachment_records,
        "default_service_assignments_cleared": service_assignments,
        "knowledge_articles_transferred": articles_transferred,
        "announcements_transferred": announcements_transferred,
        "escalation_deliveries_removed": escalation_deliveries_removed,
        "additional_references_detached": additional_references_detached,
    }


# ============================================================
# AGENT ESCALATED TICKETS (READ ONLY)
# ============================================================

def require_escalation_agent(user=Depends(get_current_user)):
    if not user.is_active or user.role != "agent":
        raise HTTPException(403, "Active agent access required")
    return user


@app.get("/api/agent/escalated-tickets")
def agent_escalated_tickets(
    user=Depends(require_escalation_agent),
    db: Session = Depends(get_db),
):
    # Reuse the existing assignment/department/active-SAP-module scope
    # and the approval gate. Do not accept user IDs from the client.
    tickets = (
        approval_ready_query(scoped_tickets(db, user))
        .filter(Ticket.assigned_to == user.id)
        .all()
    )

    current_time = datetime.now(ZoneInfo("UTC"))
    summary = {"total": 0, "level_1": 0, "level_2": 0, "level_3": 0}
    rows = []

    if tickets:
        rules = get_manager_escalation_rules(db, user.department_id)
        seen = set()
        for ticket in tickets:
            if ticket.id in seen:
                continue
            # Additional defense in depth. scoped_tickets also checks
            # department activity and the SAP module.
            if (
                ticket.assigned_to != user.id
                or ticket.department_id != user.department_id
            ):
                continue

            # No recipient filter: the agent can see the current highest
            # escalation level of their own ticket. This does NOT send
            # notifications or expose escalation policy configuration.
            escalation = get_ticket_escalation(ticket, rules, current_time)
            if escalation is None:
                continue

            level = str(escalation.get("escalation_level", "")).upper()
            if level not in {"L1", "L2", "L3"}:
                continue

            seen.add(ticket.id)
            summary[f"level_{level[-1]}"] += 1
            rows.append({
                "id": ticket.id,
                "ticket_number": ticket.ticket_number,
                "subject": ticket.subject,
                "category": ticket.category,
                "requester_name": ticket.requester_name,
                "priority": ticket.priority,
                "status": ticket.status,
                "escalation_level": level,
                "escalation_reason": escalation.get("escalation_reason"),
                "escalated_at": escalation.get("escalated_at"),
                "escalate_to_role": escalation.get("escalate_to_role"),
            })

    priority_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    rows.sort(key=lambda row: (
        -int(row["escalation_level"][-1]),
        priority_order.get(str(row["priority"] or "").strip().lower(), 4),
        row["id"],
    ))
    summary["total"] = len(rows)
    return {
        "generated_at": current_time,
        "escalated": len(rows),
        "escalated_tickets": rows,
        "escalation_summary": summary,
    }


# ============================================================
# AGENT PERFORMANCE — PERSONAL SLA ALERTS AND TICKET HISTORY
# ============================================================

@app.get("/api/agent/sla-alerts")
def agent_sla_alerts(
    user=Depends(require_escalation_agent),
    db: Session = Depends(get_db),
):
    # Existing agent scope enforces active department, assignment and SAP module.
    tickets = (
        approval_ready_query(scoped_tickets(db, user))
        .filter(Ticket.assigned_to == user.id)
        .all()
    )
    current_time = datetime.now(ZoneInfo("UTC"))
    rows = []
    summary = {
        "total": 0,
        "within_sla": 0,
        "due_soon": 0,
        "breached": 0,
        "paused": 0,
        "not_started": 0,
    }
    seen = set()
    for ticket in tickets:
        if ticket.id in seen or (
            ticket.assigned_to != user.id
            or ticket.department_id != user.department_id
        ):
            continue
        seen.add(ticket.id)
        if str(ticket.status or "").strip().lower() in TERMINAL_TICKET_STATUSES:
            continue

        progress = calculate_ticket_sla_progress(ticket, current_time)
        if progress is None:
            # A ticket without an initialized SLA clock cannot be classified.
            summary["not_started"] += 1
            continue

        percentage = progress.get("sla_percentage")
        policy = progress.get("sla_clock_policy") or {}
        target = policy.get("resolution_minutes")
        elapsed = progress.get("sla_elapsed_minutes")
        remaining = (
            max(0.0, float(target) - float(elapsed))
            if target is not None and elapsed is not None
            else None
        )

        # Match sla_clock.progress(): a breached ticket stays breached even
        # when its clock is subsequently paused. At Risk starts at 75%.
        if progress.get("sla_breached"):
            sla_status, counter = "Breached", "breached"
        elif progress.get("sla_paused"):
            sla_status, counter = "Paused", "paused"
        elif (
            progress.get("sla_status") == "At Risk"
            or (percentage is not None and percentage >= 75)
        ):
            sla_status, counter = "Due Soon", "due_soon"
        else:
            sla_status, counter = "Within SLA", "within_sla"

        summary[counter] += 1
        rows.append({
            "id": ticket.id,
            "ticket_number": ticket.ticket_number,
            "subject": ticket.subject,
            "priority": ticket.priority,
            "status": ticket.status,
            "sla_status": sla_status,
            "sla_percentage": percentage,
            "sla_deadline": progress.get("sla_deadline"),
            "sla_paused": bool(progress.get("sla_paused")),
            "remaining_minutes": remaining,
            "overdue_minutes": progress.get("overdue_minutes"),
        })

    rank = {"Breached": 0, "Due Soon": 1, "Paused": 2, "Within SLA": 3}
    rows.sort(key=lambda row: (
        rank[row["sla_status"]],
        -(row["sla_percentage"] or 0),
        row["id"],
    ))
    summary["total"] = len(rows)
    return {"items": rows, "summary": summary, "generated_at": current_time}


AGENT_ACTIVITY_TYPES = (
    "Ticket Resolved",
    "Ticket Reopened",
    "Ticket Assigned",
    "Status Updated",
    "Work Note Added",
    "Attachment Added",
    "Ticket Updated",
)


def agent_activity_type_expression():
    # TicketHistory is not a structured event log. Classify status
    # transitions reliably and explicit note/attachment markers when present.
    # Generic historical updates remain Ticket Updated.
    old = func.lower(func.trim(func.coalesce(TicketHistory.old_status, "")))
    new = func.lower(func.trim(func.coalesce(TicketHistory.new_status, "")))
    remarks = func.lower(func.trim(func.coalesce(TicketHistory.remarks, "")))
    changed = and_(new != "", old != new)

    return case(
        (and_(changed, new == "resolved"), "Ticket Resolved"),
        (and_(changed, new == "reopened"), "Ticket Reopened"),
        (and_(changed, new == "assigned"), "Ticket Assigned"),
        (changed, "Status Updated"),
        (or_(remarks == "work note added", remarks.like("work note added:%")), "Work Note Added"),
        (or_(remarks == "attachment added", remarks.like("attachment added:%")), "Attachment Added"),
        else_="Ticket Updated",
    )


@app.get("/api/agent/activity-history")
def agent_activity_history(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: str = Query("", max_length=100),
    activity_type: str = Query("", max_length=50),
    actor: str = Query("all", max_length=10),
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    user=Depends(require_escalation_agent),
    db: Session = Depends(get_db),
):
    if activity_type and activity_type not in AGENT_ACTIVITY_TYPES:
        raise HTTPException(400, "Invalid activity type")
    if actor not in {"all", "mine", "others"}:
        raise HTTPException(400, "Invalid actor filter")
    if from_date and to_date and from_date > to_date:
        raise HTTPException(400, "From date must not be later than to date")

    # History is limited to currently visible assigned tickets, including
    # resolved/closed ones. Do not expose former assignments or global audits.
    visible_ids = (
        scoped_tickets(db, user)
        .filter(Ticket.assigned_to == user.id)
        .with_entities(Ticket.id)
        .statement
    )
    action = agent_activity_type_expression()
    query = (
        db.query(TicketHistory, Ticket.ticket_number, Ticket.subject, action.label("activity_type"))
        .join(Ticket, Ticket.id == TicketHistory.ticket_id)
        .filter(TicketHistory.ticket_id.in_(visible_ids))
    )
    # Interpret selected dates as whole local days, using an exclusive end.
    local_zone = ZoneInfo("Asia/Kolkata")
    if from_date:
        query = query.filter(
            TicketHistory.created_at >= datetime.combine(from_date, datetime.min.time(), tzinfo=local_zone)
        )
    if to_date and to_date < date.max:
        query = query.filter(
            TicketHistory.created_at < datetime.combine(to_date + timedelta(days=1), datetime.min.time(), tzinfo=local_zone)
        )

    if search.strip():
        # Escape LIKE wildcard characters so search remains literal.
        escaped = search.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_")
        pattern = f"%{escaped}%"
        query = query.filter(or_(
            Ticket.ticket_number.ilike(pattern, escape="!"),
            Ticket.subject.ilike(pattern, escape="!"),
            TicketHistory.remarks.ilike(pattern, escape="!"),
        ))

    if actor == "mine":
        query = query.filter(TicketHistory.changed_by == user.id)
    elif actor == "others":
        query = query.filter(or_(
            TicketHistory.changed_by.is_(None),
            TicketHistory.changed_by != user.id,
        ))

    # Counts respect date, text and actor filters; activity-type cards can
    # filter the timeline without changing their own comparison counts.
    counts = dict(
        query.with_entities(action, func.count(TicketHistory.id))
        .group_by(action).all()
    )
    summary = {kind: int(counts.get(kind, 0)) for kind in AGENT_ACTIVITY_TYPES}
    summary["total"] = sum(summary.values())

    if activity_type:
        query = query.filter(action == activity_type)
    total = query.count()
    page_count = max(1, (total + limit - 1) // limit)
    page = min(page, page_count)
    result = (
        query.order_by(TicketHistory.created_at.desc().nullslast(), TicketHistory.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "items": [
            {
                "id": history.id,
                "ticket_id": history.ticket_id,
                "ticket_number": ticket_number,
                "subject": subject,
                "activity_type": kind,
                "old_status": history.old_status,
                "new_status": history.new_status,
                "remarks": history.remarks,
                "created_at": history.created_at,
                "actor": (
                    "You" if history.changed_by == user.id
                    else "System / unknown" if history.changed_by is None
                    else "Other user"
                ),
            }
            for history, ticket_number, subject, kind in result
        ],
        "summary": summary,
        "page": page,
        "limit": limit,
        "total": total,
        "generated_at": datetime.now(ZoneInfo("UTC")),
    }


# ============================================================
# STAFF DASHBOARD
# ============================================================

@app.get("/api/dashboard")
def dashboard(
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    tickets = scoped_tickets(
        db,
        user,
    ).all()

    role = str(
        user.role or ""
    ).strip().lower()

    is_manager = (
        role == "manager"
        and user.is_active
    )

    status_counts = {}
    category_counts = {}
    priority_counts = {}
    monthly_counts = {}

    for ticket in tickets:

        status_counts[ticket.status] = (
            status_counts.get(ticket.status, 0) + 1
        )

        category_counts[ticket.category] = (
            category_counts.get(ticket.category, 0) + 1
        )

        priority_counts[ticket.priority] = (
            priority_counts.get(ticket.priority, 0) + 1
        )

        if ticket.created_at:

            month = ticket.created_at.strftime(
                "%Y-%m"
            )

            monthly_counts[month] = (
                monthly_counts.get(month, 0) + 1
            )

    current_time = datetime.now(
        ZoneInfo("UTC")
    )

    def normalize_datetime(value):

        if value is None:
            return None

        if value.tzinfo is None:
            return value.replace(
                tzinfo=ZoneInfo("UTC")
            )

        return value.astimezone(
            ZoneInfo("UTC")
        )

    # ========================================================
    # CALCULATE SLA BREACHED TICKETS
    # ========================================================

    is_sla_manager = user.is_active and role in {"admin", "manager"}
    ready_tickets = []
    if is_sla_manager:
        sla_query = approval_ready_query(scoped_tickets(db, user))
        if role == "manager" and user.sub_department_id is not None:
            sla_query = sla_query.filter(Ticket.sub_department_id == user.sub_department_id)
        ready_tickets = sla_query.all()
    breached = 0
    response_breached = 0
    for ticket in ready_tickets:
        if str(ticket.status or "").strip().lower() in TERMINAL_TICKET_STATUSES:
            continue
        progress = calculate_ticket_sla_progress(ticket, current_time)
        if progress:
            breached += int(progress["sla_breached"] and not progress["sla_paused"])
            response_breached += int(progress["response_sla_breached"])

    feedback = feedback_results(
        db,
        user,
        limit=5,
    )

    # ========================================================
    # DASHBOARD RESPONSE
    # ========================================================

    response = {

        "total": len(tickets),

        "unassigned": (
            approval_ready_query(
                filter_unassigned_tickets(
                    scoped_tickets(db, user)
                )
            ).count()
            if is_manager
            else 0
        ),

        "approvals_pending": (
            approval_summary(
                scoped_tickets(db, user)
            )["pending"]
            if is_manager
            else 0
        ),

        "new": status_counts.get("New", 0),

        "assigned": status_counts.get(
            "Assigned",
            0,
        ),

        "in_progress": status_counts.get(
            "In Progress",
            0,
        ),

        "pending_user": status_counts.get(
            "Pending User",
            0,
        ),

        "on_hold": status_counts.get(
            "On Hold",
            0,
        ),

        "resolved": status_counts.get(
            "Resolved",
            0,
        ),

        "closed": status_counts.get(
            "Closed",
            0,
        ),

        "reopened": status_counts.get(
            "Reopened",
            0,
        ),

        "sla_breached": breached,
        "response_sla_breached": response_breached,

        "average_rating":
            feedback["average_rating"],

        "feedback_total":
            feedback["total"],

        "recent_feedback":
            feedback["items"],

        "status_chart": [
            {
                "name": name,
                "value": value,
            }
            for name, value in status_counts.items()
        ],

        "category_chart": [
            {
                "name": name,
                "value": value,
            }
            for name, value in category_counts.items()
        ],

        "priority_chart": [
            {
                "name": name,
                "value": value,
            }
            for name, value in priority_counts.items()
        ],

        "monthly_chart": [
            {
                "month": month,
                "tickets": count,
            }
            for month, count in sorted(
                monthly_counts.items()
            )
        ],

        "recent_tickets": [
            serialize_ticket(db, ticket)

            for ticket in sorted(
                tickets,

                key=lambda item: (
                    normalize_datetime(item.created_at)

                    or datetime.min.replace(
                        tzinfo=ZoneInfo("UTC")
                    )
                ),

                reverse=True,
            )[:10]
        ],
    }

    # ========================================================
    # MANAGER ESCALATED TICKETS
    #
    # L2 - Manager
    # L3 - Admin + Manager
    # ========================================================

    if is_sla_manager:

        response.update(
            get_manager_escalation_data(
                db,
                user,
                ready_tickets,
                serialize_ticket,
            )
        )
    elif role == "agent" and user.is_active:
        # Reuse the agent-scoped escalation view for the dashboard count.
        # Do not expose manager/admin SLA-operation data to the agent homepage.
        agent_escalations = agent_escalated_tickets(user=user, db=db)
        response["escalated"] = agent_escalations["escalated"]
        response["escalation_summary"] = agent_escalations["escalation_summary"]

    return response


# ============================================================
# ADMIN TICKET CHARTS
# ============================================================

@app.get("/api/admin/ticket-charts")
def admin_ticket_charts(
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    timezone_name = "Asia/Kolkata"

    today = datetime.now(
        ZoneInfo(timezone_name)
    ).date()

    created_column = Ticket.__table__.c.created_at
    created_instant = created_column

    if not getattr(
        created_column.type,
        "timezone",
        False,
    ):

        created_instant = func.timezone(
            "UTC",
            created_column,
        )

    local_day = func.date(
        func.timezone(
            timezone_name,
            created_instant,
        )
    )

    departments = (
        db.query(
            Department.id,
            Department.name,
        )
        .order_by(
            Department.name.asc(),
            Department.id.asc(),
        )
        .all()
    )

    department_counts = dict(
        db.query(
            Ticket.department_id,
            func.count(Ticket.id),
        )
        .group_by(Ticket.department_id)
        .all()
    )

    department_tickets = [
        {
            "id": department_id,
            "name": department_name,
            "count": department_counts.get(
                department_id,
                0,
            ),
        }
        for department_id, department_name
        in departments
    ]

    if department_counts.get(None, 0):

        department_tickets.append({
            "id": None,
            "name": "Manual Triage",
            "count": department_counts[None],
        })

    priority_counts = Counter()

    for priority, count in (
        db.query(
            Ticket.priority,
            func.count(Ticket.id),
        )
        .group_by(Ticket.priority)
        .all()
    ):

        label = (
            (priority or "").strip()
            or "Unspecified"
        )

        priority_counts[label] += count

    priority_tickets = [
        {
            "name": name,
            "count": count,
        }
        for name, count in sorted(
            priority_counts.items(),
            key=lambda item: (
                -item[1],
                item[0],
            ),
        )
    ]

    daily_counts = Counter()
    weekly_counts = Counter()
    monthly_counts = Counter()
    yearly_counts = Counter()

    date_rows = (
        db.query(
            local_day.label("day"),
            func.count(Ticket.id),
        )
        .filter(
            Ticket.created_at.isnot(None)
        )
        .group_by(local_day)
        .all()
    )

    for day, count in date_rows:

        week_start = day - timedelta(
            days=day.weekday()
        )

        daily_counts[day] += count

        weekly_counts[week_start] += count

        monthly_counts[
            day.year,
            day.month,
        ] += count

        yearly_counts[day.year] += count

    daily = []

    for offset in range(6, -1, -1):

        day = today - timedelta(
            days=offset
        )

        daily.append({
            "name": day.strftime("%d %b"),
            "count": daily_counts[day],
        })

    weekly = []

    current_monday = today - timedelta(
        days=today.weekday()
    )

    for offset in range(7, -1, -1):

        monday = current_monday - timedelta(
            weeks=offset
        )

        weekly.append({
            "name": monday.strftime("%d %b"),
            "count": weekly_counts[monday],
        })

    monthly = []

    current_month_index = (
        today.year * 12
        + today.month
        - 1
    )

    for offset in range(11, -1, -1):

        year, month_index = divmod(
            current_month_index - offset,
            12,
        )

        month = month_index + 1

        monthly.append({
            "name": date(
                year,
                month,
                1,
            ).strftime("%b %Y"),

            "count": monthly_counts[
                year,
                month,
            ],
        })

    first_year = min([
        today.year,
        *yearly_counts.keys(),
    ])

    yearly = [
        {
            "name": str(year),
            "count": yearly_counts[year],
        }
        for year in range(
            first_year,
            today.year + 1,
        )
    ]

    return {
        "department_tickets":
            department_tickets,

        "priority_tickets":
            priority_tickets,

        "trends": {
            "daily": daily,
            "weekly": weekly,
            "monthly": monthly,
            "yearly": yearly,
        },
    }


# ============================================================
# DEPARTMENT SERVICES
# ============================================================

@app.get("/api/department-services")
def department_services(
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    if user.role == "admin":

        return {
            "role": user.role,
            "services": get_all_catalog_services(db),
        }

    workspace = get_user_workspace(
        db,
        user,
    )

    if not workspace["department_active"]:

        raise HTTPException(
            403,
            "Department unavailable",
        )

    if (
        user.role == "agent"
        and workspace["department_code"] == "SAP"
        and not workspace["sub_department_code"]
    ):

        raise HTTPException(
            403,
            "No SAP module assigned",
        )

    return {
        "role": user.role,
        **workspace,
    }


# ============================================================
# EMPLOYEE TICKET OPTIONS
# ============================================================

@app.get("/api/ticket-options")
def ticket_options(
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    return build_ticket_options(
        db=db,
        user=user,
    )


# ============================================================
# EMPLOYEE CREATE TICKET
# ============================================================

@app.post(
    "/api/tickets",
    status_code=201,
)
def create_ticket(
    data: TicketCreate,
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    validated = validate_ticket_selection(
        db=db,
        user=user,
        department_id=data.department_id,
        sub_department_id=data.sub_department_id,
        category=data.category,
    )

    department = db.get(
        Department,
        validated["department_id"],
    )

    if not department or not department.is_active:

        raise HTTPException(
            status_code=400,
            detail="Select an active department.",
        )

    department_code = ticket_department_code(
        department
    )

    subject = data.subject.strip()
    description = data.description.strip()

    if not subject or not description:

        raise HTTPException(
            status_code=400,
            detail="Enter a subject and description.",
        )

    home_department = (
        db.get(
            Department,
            user.department_id,
        )
        if user.department_id
        else None
    )

    # ========================================================
    # CALCULATE TICKET PRIORITY
    # ========================================================

    priority = calculate_priority(
        data.impact,
        data.urgency,
    )

    # ========================================================
    # CALCULATE SLA DEADLINE FROM ADMIN POLICY
    # ========================================================

    ticket_start = now()

    # ========================================================
    # CREATE TICKET
    # ========================================================

    ticket = Ticket(

        ticket_number=(
            f"RPPL-{department.code}-"
            f"{uuid.uuid4().hex[:12].upper()}"
        ),

        requester_id=user.id,

        requester_name=user.full_name,

        requester_email=user.email,

        employee_id=user.employee_id,

        employee_department=(
            home_department.name
            if home_department
            else None
        ),

        department_id=validated["department_id"],

        sub_department_id=validated["sub_department_id"],

        category=validated["category"],

        subject=subject,

        description=description,

        ticket_type="Service Request",

        source="Portal",

        confidential=(
            department_code == "HR"
        ),

        status="New",

        impact=data.impact,

        urgency=data.urgency,

        priority=priority,

        created_at=ticket_start,

        # SLA starts only once approval_ready_query permits the ticket.
        sla_started_at=None,
        sla_deadline=None,
    )

    try:

        db.add(ticket)
        db.flush()

        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                changed_by=user.id,
                new_status="New",
                remarks=(
                    "Ticket submitted through "
                    "the employee portal"
                ),
            )
        )

        notify_ticket_event(
            db=db,
            ticket=ticket,
            event="APPROVAL_REQUIRED",
            actor_id=user.id,
        )

        db.commit()

        db.refresh(ticket)

    except Exception:

        db.rollback()

        raise

    return serialize_ticket(
        db,
        ticket,
    )


# ============================================================
# GET ALL TICKETS
# ============================================================

@app.get("/api/tickets")
def list_tickets(

    status: str = "",

    assignment: str = "",

    category: str = "",

    search: str = "",

    priority: str = "",

    department_id: int | None = Query(
        default=None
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

    user=Depends(require_staff),

    db: Session = Depends(get_db),

):

    query = scoped_tickets(
        db,
        user,
    )

    if assignment not in {
        "",
        "unassigned",
    }:

        raise HTTPException(
            status_code=400,
            detail="Invalid assignment filter",
        )

    if assignment == "unassigned":

        if user.role != "manager":

            raise HTTPException(
                status_code=403,
                detail="Department manager access required",
            )

        query = filter_unassigned_tickets(
            query
        )

        query = approval_ready_query(
            query
        )

    if department_id is not None:

        query = query.filter(
            Ticket.department_id == department_id
        )

    if status:

        query = query.filter(
            Ticket.status == status
        )

    if category:

        query = query.filter(
            Ticket.category == category
        )

    priority_text = priority.strip()

    if priority_text:

        query = query.filter(
            Ticket.priority.ilike(priority_text)
        )

    search_text = search.strip()

    if search_text:

        pattern = f"%{search_text}%"

        query = query.filter(
            or_(
                Ticket.subject.ilike(pattern),
                Ticket.ticket_number.ilike(pattern),
                Ticket.requester_email.ilike(pattern),
            )
        )

    total = query.count()

    tickets = (
        query
        .order_by(
            Ticket.created_at.desc(),
            Ticket.id.desc(),
        )
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "assignment": assignment,
        "items": [
            serialize_ticket(db, ticket)
            for ticket in tickets
        ],
    }


# ============================================================
# TICKET DETAILS
# ============================================================

@app.get("/api/tickets/{ticket_id}")
def ticket_details(
    ticket_id: int,
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    ticket = get_ticket(
        db,
        user,
        ticket_id,
    )

    history = (
        db.query(TicketHistory)
        .filter_by(ticket_id=ticket.id)
        .order_by(
            TicketHistory.created_at.desc()
        )
        .all()
    )

    feedback = (
        db.query(Feedback)
        .filter_by(ticket_id=ticket.id)
        .all()
    )

    original_email = None

    if str(
        ticket.source or ""
    ).strip().lower() == "email":

        email = (
            db.query(EmailMessage)
            .filter_by(ticket_id=ticket.id)
            .order_by(
                EmailMessage.received_at.asc(),
                EmailMessage.id.asc(),
            )
            .first()
        )

        original_email = {

            "sender": (
                email.sender
                if email
                else ticket.requester_email
            ),

            "subject": (
                email.subject
                if email
                else ticket.subject
            ),

            "body": (
                email.body
                if email and email.body is not None
                else ticket.description
            ),

            "received_at": (
                email.received_at
                if email
                else None
            ),
        }

    attachment_rows = []

    department = (
        db.get(
            Department,
            ticket.department_id,
        )
        if ticket.department_id
        else None
    )

    if ticket_department_code(department) == "SAP":

        attachment_rows = list_attachment_metadata(
            db,
            ticket.id,
        )

    return {

        **serialize_ticket(db, ticket),

        "history": history,

        "feedback": feedback,

        "approval_status": approval_state(
            db,
            ticket,
        ),

        "processing_options": ticket_processing_options(
            db,
            ticket,
            user,
        ),

        "original_email": original_email,

        "attachments": attachment_rows,
    }


# ============================================================
# LIST ATTACHMENT METADATA
# ============================================================

def list_attachment_metadata(
    db,
    ticket_id,
):

    rows = (
        db.query(
            TicketAttachment.id,
            TicketAttachment.filename,
            TicketAttachment.content_type,
            TicketAttachment.size_bytes,
            TicketAttachment.source,
            TicketAttachment.created_at,
        )
        .filter(
            TicketAttachment.ticket_id == ticket_id
        )
        .order_by(
            TicketAttachment.id.asc()
        )
        .all()
    )

    return [
        TicketAttachmentResponse(
            **row._asdict()
        ).model_dump()
        for row in rows
    ]


# ============================================================
# VALIDATE SAP ATTACHMENT ACCESS
# ============================================================

def get_sap_attachment_ticket(
    db,
    user,
    ticket_id,
    lock=False,
):

    if (
        not user.is_active
        or user.role not in {
            "admin",
            "manager",
            "agent",
            "employee",
        }
    ):

        raise HTTPException(
            403,
            "Access denied",
        )

    query = scoped_tickets(
        db,
        user,
    ).filter(
        Ticket.id == ticket_id
    )

    if lock:

        query = query.with_for_update()

    ticket = query.first()

    if not ticket:

        raise HTTPException(
            404,
            "Ticket not found",
        )

    department = (
        db.get(
            Department,
            ticket.department_id,
        )
        if ticket.department_id
        else None
    )

    if ticket_department_code(department) != "SAP":

        raise HTTPException(
            404,
            "SAP attachment ticket not found",
        )

    return ticket


# ============================================================
# GET TICKET ATTACHMENTS
# ============================================================

@app.get("/api/tickets/{ticket_id}/attachments")
def ticket_attachments(
    ticket_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    ticket = get_sap_attachment_ticket(
        db,
        user,
        ticket_id,
    )

    return list_attachment_metadata(
        db,
        ticket.id,
    )


# ============================================================
# UPLOAD TICKET ATTACHMENT
# ============================================================

@app.post(
    "/api/tickets/{ticket_id}/attachments",
    status_code=201,
)
async def upload_ticket_attachment(
    ticket_id: int,
    request: Request,
    filename: str = Query(
        min_length=1,
        max_length=255,
    ),
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    ticket = get_sap_attachment_ticket(
        db,
        user,
        ticket_id,
    )

    if user.role not in {
        "admin",
        "manager",
        "employee",
    }:

        raise HTTPException(
            403,
            "You have read-only attachment access",
        )

    if str(
        ticket.status or ""
    ).lower() in {
        "resolved",
        "closed",
        "archived",
    }:

        raise HTTPException(
            400,
            "Attachments cannot be added to a completed ticket",
        )

    content = bytearray()

    async for chunk in request.stream():

        if (
            len(content) + len(chunk)
            > MAX_ATTACHMENT_BYTES
        ):

            raise HTTPException(
                413,
                "Attachment exceeds the 10 MB limit",
            )

        content.extend(chunk)

    db.expire_all()

    ticket = get_sap_attachment_ticket(
        db,
        user,
        ticket_id,
        lock=True,
    )

    if str(
        ticket.status or ""
    ).lower() in {
        "resolved",
        "closed",
        "archived",
    }:

        raise HTTPException(
            400,
            "Attachments cannot be added to a completed ticket",
        )

    attachment = add_ticket_attachment(
        db,
        ticket.id,
        filename,
        bytes(content),

        content_type=request.headers.get(
            "content-type"
        ),

        source=(
            "Portal"
            if user.role == "employee"
            else "Staff"
        ),

        uploaded_by=user.id,
    )

    db.commit()
    db.refresh(attachment)

    return TicketAttachmentResponse(

        id=attachment.id,

        filename=attachment.filename,

        content_type=attachment.content_type,

        size_bytes=attachment.size_bytes,

        source=attachment.source,

        created_at=attachment.created_at,
    )


# ============================================================
# DOWNLOAD TICKET ATTACHMENT
# ============================================================

@app.get(
    "/api/tickets/{ticket_id}/attachments/{attachment_id}/download"
)
def download_ticket_attachment(
    ticket_id: int,
    attachment_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    ticket = get_sap_attachment_ticket(
        db,
        user,
        ticket_id,
    )

    attachment = (
        db.query(TicketAttachment)
        .filter_by(
            id=attachment_id,
            ticket_id=ticket.id,
        )
        .first()
    )

    if not attachment:

        raise HTTPException(
            404,
            "Attachment not found",
        )

    return Response(

        content=attachment.content,

        media_type="application/octet-stream",

        headers={

            "Content-Disposition": (
                "attachment; filename*=UTF-8''"

                + quote(
                    attachment.filename,
                    safe="",
                )
            ),

            "X-Content-Type-Options": "nosniff",

            "Cache-Control": "private, no-store",
        },
    )


# ============================================================
# GET AGENTS
# ============================================================

@app.get("/api/agents")
def agents(
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    query = (
        db.query(User)
        .filter(
            User.is_active.is_(True),
            User.role.in_(["agent"]),
        )
    )

    if user.role != "admin":

        query = query.filter(
            User.department_id
            == user.department_id
        )

    return [
        {
            "id": agent.id,
            "full_name": agent.full_name,
            "department_id": agent.department_id,
            "sub_department_id": agent.sub_department_id,
        }
        for agent in query.all()
    ]


# ============================================================
# ROUTE UNCLASSIFIED TICKET
# ============================================================

@app.patch("/api/tickets/{ticket_id}/route")
def route_ticket(
    ticket_id: int,
    department_id: int,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    ticket = (
        db.query(Ticket)
        .filter(Ticket.id == ticket_id)
        .with_for_update()
        .first()
    )

    department = db.get(
        Department,
        department_id,
    )

    if not ticket or not department:

        raise HTTPException(
            404,
            "Ticket or department not found",
        )

    if ticket.department_id is not None:

        raise HTTPException(
            400,
            "Only unclassified tickets can be routed here",
        )

    ticket.department_id = department.id

    ticket.confidential = (
        department.code == "HR"
    )

    ticket.category = "Unclassified"

    # Recalculate applicable SLA after department routing.
    # The original SLA cycle start is preserved.

    ticket.sla_deadline = calculate_catalog_deadline(

        db=db,

        priority=ticket.priority,

        department_id=ticket.department_id,

        sub_department_id=ticket.sub_department_id,

        category=ticket.category,

        start=(
            ticket.sla_started_at
            or ticket.created_at
        ),
    )

    db.commit()

    return {
        "message": "Ticket routed successfully"
    }


# ============================================================
# TICKET STATUS TRANSITIONS
# ============================================================

TRANSITIONS = {

    "New": [
        "Assigned",
        "In Progress",
    ],

    "Assigned": [
        "In Progress",
        "Pending User",
        "On Hold",
    ],

    "In Progress": [
        "Pending User",
        "On Hold",
        "Resolved",
    ],

    "Pending User": [
        "In Progress",
    ],

    "On Hold": [
        "In Progress",
    ],

    "Reopened": [
        "Assigned",
        "In Progress",
    ],

    "Resolved": [
        "Reopened",
    ],

    "Closed": [],
}
# ============================================================
# UPDATE TICKET STATUS
# ============================================================

@app.patch("/api/tickets/{ticket_id}/status")
def update_ticket_status(
    ticket_id: int,
    data: TicketStatusUpdate,
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    ticket = (
        scoped_tickets(db, user)
        .filter(Ticket.id == ticket_id)
        .with_for_update()
        .first()
    )

    if not ticket:

        raise HTTPException(
            status_code=404,
            detail="Ticket not found",
        )

    if user.role not in {
        "agent",
        "admin",
        "manager",
    }:

        raise HTTPException(
            status_code=403,
            detail="Support staff access required",
        )

    if ticket.status == "Closed":

        raise HTTPException(
            status_code=400,
            detail="Closed tickets cannot be modified",
        )

    old_status = ticket.status

    new_status = data.status.strip()

    if new_status == old_status:

        return {
            "message": "Ticket status is unchanged",
            "ticket": serialize_ticket(db, ticket),
        }

    if new_status not in TRANSITIONS.get(
        old_status,
        [],
    ):

        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot change {old_status} "
                f"to {new_status}"
            ),
        )

    if (
        new_status == "Resolved"
        and ticket.category == "Unclassified"
    ):

        raise HTTPException(
            400,
            "This ticket cannot be resolved until a "
            "category is selected by an authorized user",
        )

    if (
        new_status in [
            "Assigned",
            "In Progress",
            "Resolved",
        ]
        and not ticket.assigned_to
    ):

        raise HTTPException(
            400,
            "Assign an agent first",
        )

    # Validate ticket approval requirements.

    guard_ticket_update(
        db=db,
        ticket=ticket,
        target_category=ticket.category,
        target_agent_id=ticket.assigned_to,
        target_status=new_status,
    )

    # Optional resolution notes are accepted only on the existing authorized
    # resolution transition. Older status-only clients remain compatible.
    if data.resolution_notes is not None:
        if new_status != "Resolved":
            raise HTTPException(400, "Resolution notes require a Resolved transition")
        notes = data.resolution_notes.strip()
        if not notes:
            raise HTTPException(400, "Enter resolution notes")
        ticket.resolution_notes = notes

    ticket.status = new_status

    # ========================================================
    # RESOLVE TICKET - STOP FUTURE SLA ESCALATIONS
    # ========================================================

    if new_status == "Resolved":

        ticket.resolved_at = now()

        queue_resolution_email(
            db,
            ticket,
        )

    # ========================================================
    # REOPEN TICKET - START NEW SLA CYCLE
    # ========================================================

    if new_status == "Reopened":

        restart_ticket_sla(
            db,
            ticket,
        )

        ticket.resolved_at = None

        (
            db.query(FeedbackToken)

            .filter_by(
                ticket_id=ticket.id,
                used=False,
            )

            .update({
                "used": True,
            })
        )

    # ========================================================
    # SAVE TICKET HISTORY
    # ========================================================

    db.add(
        TicketHistory(
            ticket_id=ticket.id,
            changed_by=user.id,
            old_status=old_status,
            new_status=new_status,
            remarks="Ticket status updated",
        )
    )

    notify_status_change(
        db=db,
        ticket=ticket,
        old_status=old_status,
        actor_id=user.id,
    )

    db.commit()

    db.refresh(ticket)

    return {
        "message": "Ticket status updated successfully",
        "ticket": serialize_ticket(db, ticket),
    }


# ============================================================
# UPDATE TICKET
# ============================================================

@app.patch("/api/tickets/{ticket_id}")
def update_ticket(
    ticket_id: int,
    data: TicketUpdate,
    user=Depends(require_staff),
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
            status_code=404,
            detail="Ticket not found",
        )

    if user.role == "agent":

        raise HTTPException(
            status_code=403,
            detail=(
                "Agents can update ticket status "
                "only using the status endpoint"
            ),
        )

    if ticket.status == "Closed":

        raise HTTPException(
            status_code=400,
            detail="Closed tickets cannot be modified",
        )

    if not ticket.department_id:

        raise HTTPException(
            status_code=400,
            detail="Assign a department before processing",
        )

    # ========================================================
    # STORE PREVIOUS TICKET VALUES
    # ========================================================

    old_status = ticket.status

    old_agent_id = ticket.assigned_to

    old_category = ticket.category

    old_module_id = ticket.sub_department_id

    changes = data.model_dump(
        exclude_unset=True
    )

    new_status = changes.get(
        "status",
        old_status,
    )

    if new_status is None:

        raise HTTPException(
            status_code=400,
            detail="Status is required",
        )

    if (
        new_status != old_status

        and new_status not in TRANSITIONS.get(
            old_status,
            [],
        )
    ):

        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot change {old_status} "
                f"to {new_status}"
            ),
        )

    # ========================================================
    # VALIDATE DEPARTMENT
    # ========================================================

    department = db.get(
        Department,
        ticket.department_id,
    )

    if (
        not department
        or not department.is_active
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid department",
        )

    category = str(
        changes.get(
            "category",
            ticket.category,
        )
        or ""
    ).strip()

    module_id = changes.get(
        "sub_department_id",
        ticket.sub_department_id,
    )

    if ticket_department_code(department) != "SAP":

        module_id = None

    # ========================================================
    # VALIDATE SAP MODULE
    # ========================================================

    if ticket_department_code(department) == "SAP":

        existing_module = active_module(
            db,
            department.id,
            ticket.sub_department_id,
        )

        if (
            existing_module
            and module_id != existing_module.id
        ):

            raise HTTPException(
                400,
                "Category must belong to the ticket's SAP module",
            )

    module_id = resolve_ticket_module(
        db,
        department,
        category,
        module_id,
    )

    allowed_categories = ticket_categories(
        db,
        department,
        module_id,
    )

    category = canonical_category(
        allowed_categories,
        category,
    )

    if category is None:

        raise HTTPException(
            400,
            "Select an active category for this department and module",
        )

    changes["category"] = category

    # ========================================================
    # VALIDATE DEPARTMENT-SPECIFIC FIELDS
    # ========================================================

    dept_code = ticket_department_code(
        department
    )

    it_fields = {
        "project_name",
        "site_location",
        "asset_id",
        "device_type",
        "operating_system",
    }

    hr_fields = {
        "payroll_month",
        "from_date",
        "to_date",
    }

    forbidden_fields = (

        (
            it_fields
            if dept_code != "IT"
            else set()
        )

        |

        (
            hr_fields
            if dept_code != "HR"
            else set()
        )
    )

    for field in forbidden_fields:

        if changes.get(field) not in (
            None,
            "",
        ):

            raise HTTPException(
                400,
                f"{field} is not applicable to this department",
            )

        changes.pop(
            field,
            None,
        )

    # ========================================================
    # APPROVAL VALIDATION
    # ========================================================

    agent_id = changes.get(
        "assigned_to",
        ticket.assigned_to,
    )

    guard_ticket_update(
        db=db,
        ticket=ticket,
        target_category=category,
        target_agent_id=agent_id,
        target_status=new_status,
    )

    # ========================================================
    # VALIDATE ASSIGNED AGENT
    # ========================================================

    if agent_id is not None:

        agent = db.get(
            User,
            agent_id,
        )

        if (
            not agent
            or not agent.is_active
            or agent.role not in {
                "agent",
                "manager",
            }
            or agent.department_id != department.id
        ):

            raise HTTPException(
                status_code=400,
                detail="Invalid department agent",
            )

        if (
            ticket_department_code(department) == "SAP"
            and agent.role == "agent"
        ):

            if (
                not module_id
                or agent.sub_department_id != module_id
                or category == "Unclassified"
            ):

                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Agent does not match "
                        "the classified SAP module"
                    ),
                )

    # ========================================================
    # APPLY TICKET CHANGES
    # ========================================================

    for field, value in changes.items():

        if (
            value is not None
            or field == "assigned_to"
        ):

            setattr(
                ticket,
                field,
                value,
            )

    ticket.sub_department_id = module_id

    if (
        ticket.status in [
            "Assigned",
            "In Progress",
            "Resolved",
        ]
        and not ticket.assigned_to
    ):

        raise HTTPException(
            status_code=400,
            detail="Assign an agent first",
        )

    if ticket.status == "Resolved":

        if (
            not ticket.resolution_notes
            or not ticket.resolution_notes.strip()
        ):

            raise HTTPException(
                status_code=400,
                detail="Resolution notes are required",
            )

        if ticket.category == "Unclassified":

            raise HTTPException(
                status_code=400,
                detail="Select a ticket category",
            )

    # ========================================================
    # RECALCULATE PRIORITY
    # ========================================================

    new_priority = calculate_priority(
        ticket.impact,
        ticket.urgency,
    )

    # ========================================================
    # RECALCULATE SLA WHEN PRIORITY OR CATEGORY CHANGES
    # ========================================================

    if (
        new_priority != ticket.priority
        or ticket.category != old_category
        or ticket.sub_department_id != old_module_id
    ):

        ticket.priority = new_priority

        ticket.sla_deadline = calculate_catalog_deadline(

            db=db,

            priority=new_priority,

            department_id=ticket.department_id,

            sub_department_id=ticket.sub_department_id,

            category=ticket.category,

            start=(
                ticket.sla_started_at
                or ticket.created_at
            ),
        )

    # ========================================================
    # TICKET RESOLUTION
    # ========================================================

    if (
        ticket.status == "Resolved"
        and old_status != "Resolved"
    ):

        ticket.resolved_at = now()

        queue_resolution_email(
            db,
            ticket,
        )

    # ========================================================
    # TICKET REOPENING
    # ========================================================

    if (
        ticket.status == "Reopened"
        and old_status != "Reopened"
    ):

        restart_ticket_sla(
            db,
            ticket,
        )

        ticket.resolved_at = None

        (
            db.query(FeedbackToken)

            .filter_by(
                ticket_id=ticket.id,
                used=False,
            )

            .update({
                "used": True,
            })
        )

    # ========================================================
    # TICKET HISTORY
    # ========================================================

    db.add(
        TicketHistory(

            ticket_id=ticket.id,

            changed_by=user.id,

            old_status=old_status,

            new_status=ticket.status,

            remarks=(

                ticket.resolution_notes

                if ticket.status == "Resolved"

                else "Ticket updated"
            ),
        )
    )

    # ========================================================
    # ASSIGNMENT NOTIFICATION
    # ========================================================

    if (
        ticket.assigned_to is not None
        and ticket.assigned_to != old_agent_id
    ):

        notify_ticket_event(
            db=db,
            ticket=ticket,
            event="TICKET_ASSIGNED",
            actor_id=user.id,
        )

    # ========================================================
    # STATUS CHANGE NOTIFICATION
    # ========================================================

    notify_status_change(
        db=db,
        ticket=ticket,
        old_status=old_status,
        actor_id=user.id,
    )

    db.commit()

    db.refresh(ticket)

    return {
        "message": "Ticket updated successfully",
        "ticket": serialize_ticket(db, ticket),
    }


# ============================================================
# EMAIL LOGS
# ============================================================

@app.get("/api/email-logs")
def email_logs(
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    query = db.query(EmailOutbox)

    if user.role != "admin":

        query = (

            query.join(
                Ticket,
                EmailOutbox.ticket_id == Ticket.id,
            )

            .filter(
                Ticket.id.in_(
                    scoped_tickets(
                        db,
                        user,
                    ).with_entities(Ticket.id)
                )
            )
        )

    records = (
        query
        .order_by(
            EmailOutbox.id.desc()
        )
        .limit(100)
        .all()
    )

    return [
        {
            "id": item.id,
            "recipient": item.recipient,
            "subject": item.subject,
            "status": item.status,
            "attempts": item.attempts,
            "created_at": item.created_at,
        }
        for item in records
    ]


# ============================================================
# GET FEEDBACK RESULTS
# ============================================================

def feedback_results(
    db,
    user,
    *,
    limit,
    offset=0,
):

    visible_ids = scoped_tickets(
        db,
        user,
    ).with_entities(
        Ticket.id
    )

    query = (

        db.query(
            Feedback,
            Ticket,
        )

        .join(
            Ticket,
            Feedback.ticket_id == Ticket.id,
        )

        .filter(
            Ticket.id.in_(visible_ids)
        )
    )

    total, average = (

        query.with_entities(

            func.count(Feedback.id),

            func.avg(Feedback.rating),
        )

        .one()
    )

    rows = (
        query.order_by(
            Feedback.id.desc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {

        "total": total,

        "average_rating": (
            round(float(average), 2)
            if average is not None
            else None
        ),

        "items": [
            {
                "id": feedback.id,

                "ticket_id": ticket.id,

                "ticket_number":
                    ticket.ticket_number,

                "subject": ticket.subject,

                "rating": feedback.rating,

                "issue_resolved":
                    feedback.issue_resolved,

                "comments":
                    feedback.comments,
            }

            for feedback, ticket in rows
        ],
    }


# ============================================================
# FEEDBACK RESULTS API
# ============================================================

@app.get("/api/feedback-results")
def list_feedback_results(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    result = feedback_results(
        db,
        user,
        limit=limit,
        offset=(page - 1) * limit,
    )

    return {
        **result,
        "page": page,
        "page_size": limit,
    }


# ============================================================
# PUBLIC FEEDBACK DETAILS
# ============================================================

@app.get("/api/feedback")
def feedback_details(
    token: str,
    db: Session = Depends(get_db),
):

    record = (
        db.query(FeedbackToken)
        .filter_by(
            token_hash=hash_token(token),
            used=False,
        )
        .first()
    )

    if (
        not record
        or record.expires_at <= now()
    ):

        raise HTTPException(
            400,
            "Feedback link is invalid or expired",
        )

    ticket = db.get(
        Ticket,
        record.ticket_id,
    )

    if (
        not ticket
        or ticket.status != "Resolved"
    ):

        raise HTTPException(
            400,
            "Ticket is not awaiting feedback",
        )

    return {
        "ticket_number": ticket.ticket_number,
        "subject": ticket.subject,
    }


# ============================================================
# SUBMIT FEEDBACK
# ============================================================

@app.post("/api/feedback")
def submit_feedback(
    data: FeedbackRequest,
    db: Session = Depends(get_db),
):

    record = (

        db.query(FeedbackToken)

        .filter_by(
            token_hash=hash_token(data.token),
            used=False,
        )

        .with_for_update()

        .first()
    )

    if (
        not record
        or record.expires_at <= now()
    ):

        raise HTTPException(
            400,
            "Invalid or expired feedback link",
        )

    ticket = (
        db.query(Ticket)
        .filter_by(id=record.ticket_id)
        .with_for_update()
        .first()
    )

    if (
        not ticket
        or ticket.status != "Resolved"
    ):

        raise HTTPException(
            400,
            "Ticket is not awaiting feedback",
        )

    db.add(
        Feedback(
            ticket_id=ticket.id,
            rating=data.rating,
            issue_resolved=data.issue_resolved,
            comments=data.comments,
        )
    )

    old_status = ticket.status

    if data.issue_resolved:

        ticket.status = "Closed"

        ticket.closed_at = now()

    else:

        ticket.status = "Reopened"

        # New cycle for a genuinely reopened ticket.

        restart_ticket_sla(
            db,
            ticket,
        )

        ticket.resolved_at = None

    record.used = True

    db.add(
        TicketHistory(
            ticket_id=ticket.id,
            old_status=old_status,
            new_status=ticket.status,
            remarks="Requester submitted feedback",
        )
    )

    notify_status_change(
        db=db,
        ticket=ticket,
        old_status=old_status,
        actor_id=ticket.requester_id,
    )

    db.commit()

    return {
        "message": "Thank you for your feedback",
        "status": ticket.status,
    }


# ============================================================
# DEMO EMAIL
# ============================================================

@app.post("/api/demo/email")
def demo_email(
    data: DemoEmailRequest,
    user=Depends(require_staff),
    db: Session = Depends(get_db),
):

    if os.getenv(
        "DEMO_MODE",
        "false",
    ).lower() != "true":

        raise HTTPException(
            404,
            "Not available",
        )

    if user.role != "admin":

        department = db.get(
            Department,
            user.department_id,
        )

        if (
            str(data.recipient).lower()
            != department.email.lower()
        ):

            raise HTTPException(
                403,
                "Invalid department",
            )

    ticket = create_ticket_from_email(

        db=db,

        sender=str(data.sender),

        sender_name="Demo Employee",

        recipients=[
            str(data.recipient)
        ],

        cc=[
            os.environ["MAILBOX"]
        ],

        subject=data.subject,

        body=data.body,

        message_id=str(uuid.uuid4()),
    )

    if not ticket:

        raise HTTPException(
            400,
            "Email rejected",
        )

    return {
        "message": "Demo email processed",
        "ticket_number": ticket.ticket_number,
    }


# ============================================================
# DEMO EMAIL OUTBOX
# ============================================================

@app.get("/api/demo/outbox")
def demo_outbox(
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):

    if os.getenv(
        "DEMO_MODE",
        "false",
    ).lower() != "true":

        raise HTTPException(
            404,
            "Not available",
        )

    if os.getenv(
        "EMAIL_ENABLED",
        "false",
    ).lower() == "true":

        raise HTTPException(
            403,
            "Demo outbox disabled",
        )

    return (
        db.query(EmailOutbox)
        .order_by(
            EmailOutbox.id.desc()
        )
        .limit(30)
        .all()
    )


# ============================================================
# EMPLOYEE SCHEMAS
# ============================================================

class EmployeeProfileUpdate(BaseModel):

    full_name: str = Field(
        min_length=1,
        max_length=150,
    )


class EmployeePasswordChange(BaseModel):

    current_password: str = Field(
        min_length=1,
        max_length=1024,
    )

    new_password: str = Field(
        min_length=12,
        max_length=128,
    )


class EmployeeTicketFeedback(BaseModel):

    rating: int = Field(
        ge=1,
        le=5,
    )

    issue_resolved: bool

    comments: str = Field(
        default="",
        max_length=2000,
    )


# ============================================================
# EMPLOYEE WORKSPACE
# ============================================================

@app.get("/api/employee/workspace")
def employee_workspace(
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    tickets = (
        db.query(Ticket)
        .filter(
            Ticket.requester_id == user.id
        )
        .order_by(
            Ticket.created_at.desc(),
            Ticket.id.desc(),
        )
        .all()
    )

    priority_counts = {
        "Critical": 0,
        "High": 0,
        "Medium": 0,
        "Low": 0,
    }

    status_counts = Counter()

    for ticket in tickets:

        status_counts[ticket.status] += 1

        if ticket.priority in priority_counts:

            priority_counts[ticket.priority] += 1

    return {

        "counts": {

            "total": len(tickets),

            "pending_user":
                status_counts["Pending User"],

            "in_progress":
                status_counts["In Progress"],

            "on_hold":
                status_counts["On Hold"],

            "resolved":
                status_counts["Resolved"],

            "closed":
                status_counts["Closed"],

            "reopened":
                status_counts["Reopened"],

            "priority":
                priority_counts,
        },

        "tickets": [
            {
                "id": ticket.id,

                "ticket_number":
                    ticket.ticket_number,

                "subject":
                    ticket.subject,

                "description":
                    ticket.description,

                "category":
                    ticket.category,

                "priority":
                    ticket.priority,

                "status":
                    ticket.status,

                "created_at":
                    ticket.created_at,
            }

            for ticket in tickets
        ],

        "notifications": [],
    }


# ============================================================
# CLEAR EMPLOYEE NOTIFICATIONS
# ============================================================

@app.delete("/api/employee/notifications")
def clear_employee_notifications(
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    clear_user_notifications(
        db=db,
        user=user,
    )

    db.commit()

    return {
        "message": "All notifications cleared successfully.",
        "notification_count": 0,
    }


# ============================================================
# UPDATE EMPLOYEE PROFILE
# ============================================================

@app.patch("/api/employee/profile")
def update_employee_profile(
    data: EmployeeProfileUpdate,
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    full_name = data.full_name.strip()

    if not full_name:

        raise HTTPException(
            400,
            "Enter your full name",
        )

    user.full_name = full_name

    db.commit()

    db.refresh(user)

    return serialize_user(
        db,
        user,
    )


# ============================================================
# EMPLOYEE CHANGE PASSWORD
# ============================================================

@app.post("/api/employee/change-password")
def change_employee_password(
    data: EmployeePasswordChange,
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    account = (
        db.query(User)
        .filter(
            User.id == user.id
        )
        .with_for_update()
        .populate_existing()
        .one()
    )

    if not verify_password(
        data.current_password,
        account.password_hash,
    ):

        raise HTTPException(
            400,
            "Current password is incorrect",
        )

    if data.current_password == data.new_password:

        raise HTTPException(
            400,
            "Choose a different new password",
        )

    account.password_hash = hash_password(
        data.new_password
    )

    account.token_version += 1

    (
        db.query(PasswordToken)

        .filter_by(
            user_id=account.id,
            used=False,
        )

        .update(
            {
                "used": True,
            },
            synchronize_session=False,
        )
    )

    db.commit()

    return {
        "message": (
            "Password changed. "
            "Sign in with your new password."
        )
    }


# ============================================================
# EMPLOYEE TICKET FEEDBACK
# ============================================================

@app.post("/api/employee/tickets/{ticket_id}/feedback")
def employee_ticket_feedback(
    ticket_id: int,
    data: EmployeeTicketFeedback,
    user=Depends(require_employee),
    db: Session = Depends(get_db),
):

    ticket = (
        db.query(Ticket)

        .filter(

            Ticket.id == ticket_id,

            Ticket.requester_id == user.id,
        )

        .with_for_update()

        .first()
    )

    if not ticket:

        raise HTTPException(
            404,
            "Ticket not found",
        )

    if ticket.status != "Resolved":

        raise HTTPException(
            409,
            "This ticket is no longer awaiting feedback",
        )

    db.add(
        Feedback(
            ticket_id=ticket.id,
            rating=data.rating,
            issue_resolved=data.issue_resolved,
            comments=data.comments.strip(),
        )
    )

    if data.issue_resolved:

        ticket.status = "Closed"

        ticket.closed_at = now()

    else:

        ticket.status = "Reopened"

        restart_ticket_sla(
            db,
            ticket,
        )

        ticket.resolved_at = None

    db.add(
        TicketHistory(
            ticket_id=ticket.id,

            changed_by=user.id,

            old_status="Resolved",

            new_status=ticket.status,

            remarks=(
                "Employee submitted feedback "
                "through the portal"
            ),
        )
    )

    notify_status_change(
        db=db,
        ticket=ticket,
        old_status="Resolved",
        actor_id=user.id,
    )

    db.commit()

    return {
        "message": "Feedback submitted successfully",
        "status": ticket.status,
    }


# ============================================================
# REGISTER EXISTING MODULE ROUTERS
# ============================================================

app.include_router(
    it_assets_router,
    prefix="/api",
)

app.include_router(
    agent_performance_router
)

app.include_router(
    organization_management_router
)

app.include_router(
    service_management_router,
    prefix="/api",
)

app.include_router(
    employee_services_router,
    prefix="/api",
)

app.include_router(make_agent_resources_router(get_user_workspace, scoped_tickets))


# ============================================================
# UPDATE COMMON USER PROFILE
# ============================================================

@app.patch("/api/profile")
def update_profile(
    data: dict = Body(...),
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):

    full_name = data.get("full_name")

    designation = data.get("designation")

    if full_name is not None:

        full_name = full_name.strip()

        if not full_name:

            raise HTTPException(
                status_code=400,
                detail="Name cannot be empty",
            )

        if len(full_name) > 150:

            raise HTTPException(
                status_code=400,
                detail="Name is too long",
            )

        user.full_name = full_name

    if designation is not None:

        designation = designation.strip()

        if len(designation) > 100:

            raise HTTPException(
                status_code=400,
                detail="Designation is too long",
            )

        user.designation = designation

    db.commit()

    db.refresh(user)

    return {
        "message": "Profile updated successfully",
        "user": serialize_user(db, user),
    }


# ============================================================
# AVAILABLE WORKSPACES
# ============================================================

@app.get("/api/auth/workspaces")
def available_workspaces(
    user=Depends(get_current_user),
):

    return [
        {
            "id": "IT",
            "name": "IT Tickets",
        },
        {
            "id": "SAP",
            "name": "SAP Tickets",
        },
    ]


# ============================================================
# TEAM MANAGEMENT ROUTER
# ============================================================

app.include_router(

    make_team_management_router(

        scoped_tickets=scoped_tickets,

        require_staff=require_staff,

        update_ticket=update_ticket,
    )
)


# ============================================================
# NOTIFICATION ROUTER
# ============================================================

app.include_router(
    make_notification_router(
        scoped_tickets
    )
)


# ============================================================
# SLA MONITOR AND ESCALATION ROUTER
# ============================================================

from sla_monitor import install_sla_monitor

from escalation_routes import make_escalation_router
from sla_alerts_api import make_sla_alerts_router

app.include_router(make_sla_alerts_router(scoped_tickets, serialize_ticket, require_sla_manager))


# SLA Alerts and Escalation History APIs

legacy_escalation_router = make_escalation_router(
    scoped_tickets, serialize_ticket, require_sla_manager
)
legacy_escalation_router.routes = [
    route for route in legacy_escalation_router.routes
    if not (getattr(route, "path", "") == "/api/sla/alerts"
            and "GET" in (getattr(route, "methods", None) or set()))
]
app.include_router(legacy_escalation_router)


# Start and stop automatic SLA monitoring
# with the FastAPI application's lifecycle.

install_sla_monitor(app)


# ============================================================
# FINAL CORS MIDDLEWARE
# ============================================================

fastapi_app = app

app = CORSMiddleware(

    fastapi_app,

    allow_origins=allowed_origins,

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],
)
