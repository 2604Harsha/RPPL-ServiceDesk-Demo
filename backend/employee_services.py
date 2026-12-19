"""Read-only employee Services APIs: Catalog, My IT Assets, Knowledge Base, Announcements, Help & Support.

Register this router with prefix="/api" if the application uses that prefix.
The admin service-management router remains unchanged.
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import jwt

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from database import get_db
from it_assets import AssetIssue
from models import Announcement, Department, KnowledgeArticle, ServiceCatalog, SubDepartment, User
from department_services import (
    normalize,
    normalize_department,
    normalize_sap_module,
)
from security import (
    ALGORITHM,
    SECRET_KEY,
    get_current_user,
    oauth2_scheme,
)


router = APIRouter(
    prefix="/employee/services",
    tags=["Employee Services"],
)


def require_employee(user: User = Depends(get_current_user)) -> User:
    if not user.is_active or str(user.role or "").strip().lower() != "employee":
        raise HTTPException(status_code=403, detail="Employee access required.")
    return user


def get_workspace(token: str = Depends(oauth2_scheme)) -> dict:
    """Read the signed workspace claims, never trust client query parameters."""
    try:
        claims = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp", "version", "workspace"]},
        )
        if "sap_module" not in claims:
            raise jwt.InvalidTokenError("Missing module claim")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session. Please sign in again.",
        ) from exc
    return claims


def catalog_scope(db: Session, user: User, workspace: dict):
    """Return the authorized department and, for SAP, the assigned module."""
    department = db.get(Department, user.department_id) if user.department_id else None
    denied = HTTPException(
        status_code=403,
        detail="No Service Catalog access for this department or workspace.",
    )
    if not department or not department.is_active:
        raise denied

    code = normalize_department(department.code)
    if code == "SAP":
        if workspace.get("workspace") != "SAP":
            raise denied
        module = db.get(SubDepartment, user.sub_department_id) if user.sub_department_id else None
        if (
            not module
            or not module.is_active
            or module.department_id != department.id
        ):
            raise denied

        module_code = normalize_sap_module(module.name)
        if (
            module_code not in {"PS", "MM", "FI", "PM"}
            or module_code != workspace.get("sap_module")
        ):
            raise denied

        return department, module, module_code

    if workspace.get("workspace") != "IT" or workspace.get("sap_module") is not None:
        raise denied

    return department, None, None


@router.get("/catalog")
def get_employee_service_catalog(
    response: Response,
    user: User = Depends(require_employee),
    workspace: dict = Depends(get_workspace),
    db: Session = Depends(get_db),
):
    """Read only active services belonging to the employee's authorized scope."""
    response.headers["Cache-Control"] = "private, no-store"
    department, module, module_code = catalog_scope(db, user, workspace)

    query = db.query(ServiceCatalog).filter(
        ServiceCatalog.is_active.is_(True),
        ServiceCatalog.department_id == department.id,
    )

    if module is not None:
        query = query.filter(ServiceCatalog.sub_department_id == module.id)
    else:
        query = query.filter(ServiceCatalog.sub_department_id.is_(None))

    services = query.order_by(
        ServiceCatalog.service_name.asc(),
        ServiceCatalog.id.asc(),
    ).all()

    # Explicit allowlist: do not return default_agent_id or other admin fields.
    return {
        "items": [
            {
                "id": service.id,
                "service_code": service.service_code,
                "service_name": service.service_name,
                "description": service.description,
                "department_id": department.id,
                "department_name": department.name,
                "sub_department_id": module.id if module else None,
                "sub_department_name": module.name if module else None,
                "sap_module": module_code,
                "default_priority": service.default_priority,
            }
            for service in services
            if normalize(service.service_name) != "UNCLASSIFIED"
        ]
    }


def asset_assignment_status(row: AssetIssue, today):
    """Classify register records using their stored issue and end dates."""
    if row.issue_date and row.issue_date > today:
        return "Scheduled"
    if row.end_date and row.end_date <= today:
        return "Returned / Ended"
    return "Assigned"


@router.get("/assets")
def get_my_it_assets(
    response: Response,
    user: User = Depends(require_employee),
    db: Session = Depends(get_db),
):
    """Return only register rows belonging to the authenticated employee."""
    response.headers["Cache-Control"] = "private, no-store"
    employee_id = str(user.employee_id or "").strip()

    if not employee_id:
        raise HTTPException(
            status_code=403,
            detail="An employee ID is required to view asset assignments.",
        )

    # Employee identity comes from get_current_user; there is no caller-
    # supplied employee ID, name, or email filter.
    rows = (
        db.query(AssetIssue)
        .filter(AssetIssue.employee_id == employee_id)
        .order_by(AssetIssue.issue_date.desc(), AssetIssue.id.desc())
        .all()
    )

    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()

    return {
        "items": [
            {
                "id": row.id,
                "asset_name": row.asset,
                "site": row.site,
                "department": row.department,
                "issue_date": row.issue_date.isoformat() if row.issue_date else None,
                "end_date": row.end_date.isoformat() if row.end_date else None,
                "status": asset_assignment_status(row, today),
            }
            for row in rows
        ]
    }


def employee_content_scope(db: Session, user: User, workspace: dict):
    """Global content remains available even when no scoped access is permitted."""
    try:
        return catalog_scope(db, user, workspace)
    except HTTPException as exc:
        if exc.status_code != 403:
            raise
        return None, None, None


def employee_content_filter(model, department, module):
    """Select global, department-wide, or the employee's own module content."""
    allowed = [
        and_(model.department_id.is_(None), model.sub_department_id.is_(None))
    ]
    if department is not None:
        allowed.append(
            and_(model.department_id == department.id, model.sub_department_id.is_(None))
        )
        if module is not None:
            allowed.append(
                and_(model.department_id == department.id, model.sub_department_id == module.id)
            )
    return or_(*allowed)


@router.get("/knowledge-base")
def get_employee_knowledge_articles(
    response: Response,
    user: User = Depends(require_employee),
    workspace: dict = Depends(get_workspace),
    db: Session = Depends(get_db),
):
    """Return published articles authorized for employees."""
    response.headers["Cache-Control"] = "private, no-store"
    department, module, module_code = employee_content_scope(db, user, workspace)

    articles = (
        db.query(KnowledgeArticle)
        .filter(
            KnowledgeArticle.status == "Published",
            KnowledgeArticle.visibility.in_(["All", "Employees"]),
            employee_content_filter(KnowledgeArticle, department, module),
        )
        .order_by(
            KnowledgeArticle.published_at.desc().nullslast(),
            KnowledgeArticle.id.desc(),
        )
        .all()
    )

    return {
        "items": [
            {
                "id": article.id,
                "article_code": article.article_code,
                "title": article.title,
                "category": article.category,
                "content": article.content,
                "department_name": (
                    department.name if article.department_id is not None and department
                    else "All Departments"
                ),
                "sub_department_name": (
                    module.name if article.sub_department_id is not None and module
                    else None
                ),
                "sap_module": (
                    module_code if article.sub_department_id is not None else None
                ),
                "published_at": (
                    article.published_at.isoformat() if article.published_at else None
                ),
            }
            for article in articles
        ]
    }


def announcement_timestamp(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


@router.get("/announcements")
def get_employee_announcements(
    response: Response,
    user: User = Depends(require_employee),
    workspace: dict = Depends(get_workspace),
    db: Session = Depends(get_db),
):
    """Return published announcements within their active time window and audience."""
    response.headers["Cache-Control"] = "private, no-store"
    department, module, module_code = employee_content_scope(db, user, workspace)
    current_time = datetime.now(timezone.utc)

    # Admin publishing sets status Published even for future start dates.
    announcements = (
        db.query(Announcement)
        .filter(
            Announcement.status == "Published",
            Announcement.target_audience.in_(["All", "Employees"]),
            Announcement.start_at <= current_time,
            Announcement.end_at > current_time,
            employee_content_filter(Announcement, department, module),
        )
        .order_by(Announcement.start_at.desc(), Announcement.id.desc())
        .all()
    )

    return {
        "items": [
            {
                "id": item.id,
                "announcement_code": item.announcement_code,
                "title": item.title,
                "description": item.description,
                "announcement_type": item.announcement_type,
                "department_name": (
                    department.name if item.department_id is not None and department
                    else "All Departments"
                ),
                "sub_department_name": (
                    module.name if item.sub_department_id is not None and module
                    else None
                ),
                "sap_module": module_code if item.sub_department_id is not None else None,
                "start_at": announcement_timestamp(item.start_at),
                "end_at": announcement_timestamp(item.end_at),
            }
            for item in announcements
        ]
    }


@router.get("/support")
def get_employee_support_contacts(
    response: Response,
    user: User = Depends(require_employee),
    workspace: dict = Depends(get_workspace),
    db: Session = Depends(get_db),
):
    """Expose only the authorized department's configured support mailbox."""
    response.headers["Cache-Control"] = "private, no-store"
    department, module, module_code = employee_content_scope(db, user, workspace)

    if department is None:
        return {"items": []}

    # Department.email is the existing department mailbox configured by admin.
    # There is no verified separate phone/hours or module mailbox in the model.
    email = str(department.email or "").strip()
    if not email:
        return {"items": []}

    return {
        "items": [
            {
                "id": department.id,
                "name": department.name,
                "department_name": department.name,
                "department_code": department.code,
                "email": email,
                "sap_module": module_code,
                "sub_department_name": module.name if module else None,
            }
        ]
    }
