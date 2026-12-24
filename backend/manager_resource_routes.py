"""Manager-only Knowledge Base, Announcements and read-only Audit History.

Import before Base.metadata.create_all(). Resources use the existing admin
tables and schemas. The audit table stores new manager resource changes.
"""
from datetime import date, datetime, time, timedelta, timezone
from io import BytesIO
import json
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import (
    Column, DateTime, Integer, String, Text, and_, case, func, literal,
    or_, select, union_all,
)
from sqlalchemy.orm import Session

from database import Base, get_db
from models import Announcement, KnowledgeArticle, ServiceCatalog, SubDepartment, Ticket, TicketHistory, User
from schemas import AnnouncementCreate, KnowledgeArticleCreate
from security import get_current_user


def utc_now():
    return datetime.now(timezone.utc)


class ManagerResourceAudit(Base):
    """Append-only application audit for changes through this router.

    IDs and actor names are snapshots, intentionally not foreign keys:
    deleting a user or a resource must not erase the history.
    """
    __tablename__ = "manager_resource_audits"

    id = Column(Integer, primary_key=True)
    department_id = Column(Integer, nullable=False, index=True)
    sub_department_id = Column(Integer, nullable=True, index=True)
    actor_id = Column(Integer, nullable=False)
    actor_name = Column(String(150), nullable=False)
    area = Column(String(40), nullable=False)
    action = Column(String(60), nullable=False)
    record_code = Column(String(50), nullable=False)
    title = Column(String(250), nullable=False)
    old_status = Column(String(50))
    new_status = Column(String(50))
    details = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)


def require_manager(user=Depends(get_current_user)):
    if not user.is_active or user.role != "manager":
        raise HTTPException(403, "Active manager access required")
    return user


def _utc(value):
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _article(row):
    return {
        "id": row.id, "article_code": row.article_code, "title": row.title,
        "department_id": row.department_id, "sub_department_id": row.sub_department_id,
        "category": row.category, "content": row.content, "visibility": row.visibility,
        "status": row.status, "views": row.views, "published_at": row.published_at,
        "created_at": row.created_at, "updated_at": row.updated_at,
    }


def _announcement(row):
    now = utc_now()
    effective_status = row.status
    if row.status == "Published":
        effective_status = (
            "Scheduled" if _utc(row.start_at) > now
            else "Expired" if _utc(row.end_at) <= now
            else "Active"
        )
    return {
        "id": row.id, "announcement_code": row.announcement_code, "title": row.title,
        "description": row.description, "department_id": row.department_id,
        "sub_department_id": row.sub_department_id, "target_audience": row.target_audience,
        "announcement_type": row.announcement_type, "status": row.status,
        "effective_status": effective_status, "start_at": row.start_at, "end_at": row.end_at,
        "created_at": row.created_at, "updated_at": row.updated_at,
    }


def _snapshot(row, article):
    fields = ["title", "status"]
    fields += ["category", "visibility"] if article else [
        "announcement_type", "target_audience", "start_at", "end_at"
    ]
    return {
        field: _utc(value).isoformat() if isinstance(value, datetime) else value
        for field in fields
        for value in [getattr(row, field)]
    }


def _log_change(db, user, row, article, before=None, body_changed=False):
    after = _snapshot(row, article)
    old_status = before.get("status") if before else None
    if before is None:
        action = "Created and published" if row.status == "Published" else "Created"
    elif old_status != row.status and row.status == "Archived":
        action = "Archived"
    elif old_status != row.status and row.status == "Published":
        action = "Published"
    else:
        action = "Updated"
    if before is None:
        details = {"created": after}
    else:
        details = {
            "changes": {
                key: {"from": before[key], "to": after[key]}
                for key in after if before[key] != after[key]
            },
            "content_changed": body_changed,
        }
    db.add(ManagerResourceAudit(
        department_id=row.department_id, sub_department_id=row.sub_department_id,
        actor_id=user.id, actor_name=user.full_name, area="Knowledge Base" if article else "Announcements",
        action=action, record_code=row.article_code if article else row.announcement_code,
        title=row.title, old_status=old_status, new_status=row.status,
        details=json.dumps(details, ensure_ascii=False), created_at=utc_now(),
    ))


def make_manager_resource_router(get_user_workspace):
    router = APIRouter(prefix="/api/manager/resources", tags=["Manager Resources"])

    def scope(db, user):
        workspace = get_user_workspace(db, user)
        department_id = workspace.get("department_id")
        if not department_id or not workspace.get("department_active"):
            raise HTTPException(403, "No active department access")
        is_sap = workspace.get("department_code") == "SAP"
        # Match existing department-wide SAP manager accounts. If a manager
        # has an assigned module, fail closed when that assignment is invalid.
        restricted_module = workspace.get("sub_department_id") if is_sap else None
        if is_sap and user.sub_department_id and not restricted_module:
            raise HTTPException(403, "Assigned SAP module is inactive or invalid")
        return workspace, department_id, restricted_module, is_sap

    def scoped(db, user, model):
        _, department_id, restricted_module, _ = scope(db, user)
        query = db.query(model).filter(model.department_id == department_id)
        if restricted_module is not None:
            query = query.filter(model.sub_department_id == restricted_module)
        return query

    def get_record(db, user, model, record_id, lock=False):
        query = scoped(db, user, model).filter(model.id == record_id)
        if lock:
            query = query.with_for_update()
        row = query.first()
        if row is None:
            raise HTTPException(404, "Resource not found")
        return row

    def enforce_write_scope(db, user, data, existing=None):
        _, department_id, restricted_module, is_sap = scope(db, user)
        if data.department_id is not None and data.department_id != department_id:
            raise HTTPException(403, "Cannot publish to another department")
        requested = data.sub_department_id
        if existing is not None:
            module_id = existing.sub_department_id
            if "sub_department_id" in data.model_fields_set and requested != module_id:
                raise HTTPException(400, "Resource scope cannot be changed. Create a new resource instead.")
        else:
            module_id = requested if requested is not None else restricted_module
        if restricted_module is not None and module_id != restricted_module:
            raise HTTPException(403, "Cannot access another SAP module")
        if not is_sap and module_id is not None:
            raise HTTPException(400, "SAP module is not applicable")
        if module_id is not None and existing is None:
            module = db.get(SubDepartment, module_id)
            if not module or not module.is_active or module.department_id != department_id:
                raise HTTPException(400, "Select an active module in your department")
        return department_id, module_id

    @router.get("/options")
    def options(response: Response, user=Depends(require_manager), db: Session = Depends(get_db)):
        response.headers["Cache-Control"] = "private, no-store"
        workspace, department_id, restricted_module, is_sap = scope(db, user)
        modules = []
        if is_sap:
            query = db.query(SubDepartment).filter(SubDepartment.department_id == department_id)
            if restricted_module is not None:
                query = query.filter(SubDepartment.id == restricted_module)
            modules = [
                {"id": row.id, "name": row.name, "is_active": bool(row.is_active)}
                for row in query.order_by(SubDepartment.name, SubDepartment.id).all()
            ]
        services = db.query(ServiceCatalog).filter(
            ServiceCatalog.department_id == department_id,
            ServiceCatalog.is_active.is_(True),
        )
        if restricted_module is not None:
            services = services.filter(ServiceCatalog.sub_department_id == restricted_module)
        return {
            "department_id": department_id,
            "department": workspace.get("department"),
            "is_sap": is_sap,
            "restricted_module_id": restricted_module,
            "modules": modules,
            "categories": [
                {"name": row.service_name, "sub_department_id": row.sub_department_id}
                for row in services.order_by(ServiceCatalog.service_name).all()
            ],
        }

    @router.get("/knowledge-base")
    def knowledge_base(response: Response, user=Depends(require_manager), db: Session = Depends(get_db)):
        response.headers["Cache-Control"] = "private, no-store"
        rows = scoped(db, user, KnowledgeArticle).order_by(
            KnowledgeArticle.updated_at.desc(), KnowledgeArticle.id.desc()
        ).all()
        return {"items": [_article(row) for row in rows]}

    @router.post("/knowledge-base", status_code=201)
    def create_article(data: KnowledgeArticleCreate, user=Depends(require_manager), db: Session = Depends(get_db)):
        department_id, module_id = enforce_write_scope(db, user, data)
        values = data.model_dump(exclude={"department_id", "sub_department_id"})
        if len(values["content"]) > 50000:
            raise HTTPException(400, "Article is too long (maximum 50,000 characters)")
        row = KnowledgeArticle(
            **values, department_id=department_id, sub_department_id=module_id,
            article_code=f"KB-{uuid4().hex[:12].upper()}", created_by=user.id,
            published_at=utc_now() if data.status == "Published" else None,
        )
        db.add(row)
        _log_change(db, user, row, True)
        db.commit()
        db.refresh(row)
        return _article(row)

    @router.put("/knowledge-base/{record_id}")
    def update_article(record_id: int, data: KnowledgeArticleCreate, user=Depends(require_manager), db: Session = Depends(get_db)):
        row = get_record(db, user, KnowledgeArticle, record_id, lock=True)
        enforce_write_scope(db, user, data, row)
        if len(data.content) > 50000:
            raise HTTPException(400, "Article is too long (maximum 50,000 characters)")
        before = _snapshot(row, True)
        body_changed = row.content != data.content
        for field, value in data.model_dump(exclude={"department_id", "sub_department_id"}).items():
            setattr(row, field, value)
        if data.status == "Published" and before["status"] != "Published":
            row.published_at = utc_now()
        elif data.status != "Published":
            row.published_at = None
        _log_change(db, user, row, True, before, body_changed)
        db.commit()
        db.refresh(row)
        return _article(row)

    @router.post("/knowledge-base/{record_id}/archive")
    def archive_article(record_id: int, user=Depends(require_manager), db: Session = Depends(get_db)):
        row = get_record(db, user, KnowledgeArticle, record_id, lock=True)
        if row.status != "Archived":
            before = _snapshot(row, True)
            row.status = "Archived"
            row.published_at = None
            _log_change(db, user, row, True, before)
            db.commit()
            db.refresh(row)
        return _article(row)

    @router.get("/announcements")
    def announcements(response: Response, user=Depends(require_manager), db: Session = Depends(get_db)):
        response.headers["Cache-Control"] = "private, no-store"
        rows = scoped(db, user, Announcement).order_by(
            Announcement.updated_at.desc(), Announcement.id.desc()
        ).all()
        return {"items": [_announcement(row) for row in rows]}

    @router.post("/announcements", status_code=201)
    def create_announcement(data: AnnouncementCreate, user=Depends(require_manager), db: Session = Depends(get_db)):
        department_id, module_id = enforce_write_scope(db, user, data)
        if len(data.description) > 20000:
            raise HTTPException(400, "Announcement is too long (maximum 20,000 characters)")
        # The shared tables expose published announcements; this route does not
        # claim to dispatch email or push notifications.
        values = data.model_dump(exclude={
            "department_id", "sub_department_id", "email_notification", "in_app_notification"
        })
        row = Announcement(
            **values, department_id=department_id, sub_department_id=module_id,
            announcement_code=f"ANN-{uuid4().hex[:12].upper()}", created_by=user.id,
            email_notification=False, in_app_notification=True,
        )
        db.add(row)
        _log_change(db, user, row, False)
        db.commit()
        db.refresh(row)
        return _announcement(row)

    @router.put("/announcements/{record_id}")
    def update_announcement(record_id: int, data: AnnouncementCreate, user=Depends(require_manager), db: Session = Depends(get_db)):
        row = get_record(db, user, Announcement, record_id, lock=True)
        enforce_write_scope(db, user, data, row)
        if len(data.description) > 20000:
            raise HTTPException(400, "Announcement is too long (maximum 20,000 characters)")
        before = _snapshot(row, False)
        body_changed = row.description != data.description
        for field, value in data.model_dump(exclude={
            "department_id", "sub_department_id", "email_notification", "in_app_notification"
        }).items():
            setattr(row, field, value)
        _log_change(db, user, row, False, before, body_changed)
        db.commit()
        db.refresh(row)
        return _announcement(row)

    @router.post("/announcements/{record_id}/archive")
    def archive_announcement(record_id: int, user=Depends(require_manager), db: Session = Depends(get_db)):
        row = get_record(db, user, Announcement, record_id, lock=True)
        if row.status != "Archived":
            before = _snapshot(row, False)
            row.status = "Archived"
            _log_change(db, user, row, False, before)
            db.commit()
            db.refresh(row)
        return _announcement(row)

    def audit_query(db, user, search, area, actor, action, from_date, to_date):
        _, department_id, restricted_module, _ = scope(db, user)
        if area and area not in {"Tickets", "Knowledge Base", "Announcements"}:
            raise HTTPException(400, "Invalid activity area")
        if from_date and to_date and from_date > to_date:
            raise HTTPException(400, "Start date must not be after end date")
        old = func.lower(func.trim(func.coalesce(TicketHistory.old_status, "")))
        new = func.lower(func.trim(func.coalesce(TicketHistory.new_status, "")))
        remarks = func.lower(func.trim(func.coalesce(TicketHistory.remarks, "")))
        changed = and_(new != "", old != new)
        # Use only what the legacy TicketHistory actually records.
        ticket_action = case(
            (and_(old == "", new == "new"), "Ticket Created"),
            (and_(changed, new == "resolved"), "Ticket Resolved"),
            (and_(changed, new == "reopened"), "Ticket Reopened"),
            (and_(changed, new == "assigned"), "Ticket Assigned"),
            (changed, "Status Updated"),
            (remarks.like("attachment added%"), "Attachment Added"),
            (remarks.like("work note added%"), "Work Note Added"),
            else_="Ticket Updated",
        )
        tickets = select(
            literal("ticket").label("source"), TicketHistory.id.label("id"),
            TicketHistory.created_at.label("created_at"),
            func.coalesce(User.full_name, "System / unknown").label("actor"),
            literal("Tickets").label("area"), ticket_action.label("action"),
            Ticket.ticket_number.label("record_code"), Ticket.subject.label("title"),
            TicketHistory.old_status.label("old_status"), TicketHistory.new_status.label("new_status"),
            TicketHistory.remarks.label("details"),
        ).select_from(TicketHistory).join(Ticket, Ticket.id == TicketHistory.ticket_id).outerjoin(
            User, User.id == TicketHistory.changed_by
        ).where(Ticket.department_id == department_id)

        audit = ManagerResourceAudit
        resources = select(
            literal("resource").label("source"), audit.id.label("id"), audit.created_at.label("created_at"),
            audit.actor_name.label("actor"), audit.area.label("area"), audit.action.label("action"),
            audit.record_code.label("record_code"), audit.title.label("title"),
            audit.old_status.label("old_status"), audit.new_status.label("new_status"),
            audit.details.label("details"),
        ).where(audit.department_id == department_id)
        if restricted_module is not None:
            tickets = tickets.where(Ticket.sub_department_id == restricted_module)
            resources = resources.where(audit.sub_department_id == restricted_module)
        rows = union_all(tickets, resources).subquery("manager_audit")
        query = select(rows)
        if area:
            query = query.where(rows.c.area == area)
        if action:
            query = query.where(rows.c.action == action)
        if actor.strip():
            query = query.where(rows.c.actor.ilike(_like(actor), escape="!"))
        if search.strip():
            pattern = _like(search)
            query = query.where(or_(*[
                field.ilike(pattern, escape="!")
                for field in (rows.c.title, rows.c.record_code, rows.c.action, rows.c.actor, rows.c.details)
            ]))
        local_zone = ZoneInfo("Asia/Kolkata")
        if from_date:
            query = query.where(rows.c.created_at >= datetime.combine(from_date, time.min, tzinfo=local_zone).astimezone(timezone.utc))
        if to_date and to_date < date.max:
            query = query.where(rows.c.created_at < datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=local_zone).astimezone(timezone.utc))
        return query, rows

    def _like(value):
        return "%" + value.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"

    def ordered(query, rows):
        return query.order_by(rows.c.created_at.desc().nullslast(), rows.c.source, rows.c.id.desc())

    @router.get("/audit-history")
    def audit_history(
        response: Response, page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100),
        search: str = Query("", max_length=100), area: str = Query("", max_length=40),
        actor: str = Query("", max_length=150), action: str = Query("", max_length=60),
        from_date: date | None = Query(None),
        to_date: date | None = Query(None),
        user=Depends(require_manager), db: Session = Depends(get_db),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        query, rows = audit_query(db, user, search, area, actor, action, from_date, to_date)
        filtered = query.subquery()
        counts = dict(db.execute(select(filtered.c.area, func.count()).group_by(filtered.c.area)).all())
        total = sum(counts.values())
        page = min(page, max(1, (total + limit - 1) // limit))
        result = db.execute(ordered(query, rows).offset((page - 1) * limit).limit(limit)).mappings().all()
        return {
            "items": [dict(row) for row in result], "total": total, "page": page, "limit": limit,
            "summary": {
                "total": total, "tickets": counts.get("Tickets", 0),
                "knowledge_base": counts.get("Knowledge Base", 0), "announcements": counts.get("Announcements", 0),
            },
        }

    @router.get("/audit-history/export")
    def export_audit(
        search: str = Query("", max_length=100), area: str = Query("", max_length=40),
        actor: str = Query("", max_length=150), action: str = Query("", max_length=60),
        from_date: date | None = Query(None),
        to_date: date | None = Query(None),
        user=Depends(require_manager), db: Session = Depends(get_db),
    ):
        # Local import keeps the other pages working if openpyxl is missing.
        try:
            from openpyxl import Workbook
            from openpyxl.cell import WriteOnlyCell
            from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
        except ImportError:
            raise HTTPException(503, "Excel export requires openpyxl on the backend")
        query, rows = audit_query(db, user, search, area, actor, action, from_date, to_date)
        records = db.execute(ordered(query, rows).limit(10001)).mappings().all()
        if len(records) > 10000:
            raise HTTPException(400, "Narrow the filters to at most 10,000 export rows")
        workbook = Workbook(write_only=True)
        sheet = workbook.create_sheet("Audit History")
        sheet.append(["Date and time (IST)", "User", "Area", "Activity", "Record", "Title", "Previous status", "New status", "Details"])

        def safe_cell(value):
            cell = WriteOnlyCell(sheet, value=ILLEGAL_CHARACTERS_RE.sub("", str(value or ""))[:32767])
            cell.data_type = "s"  # Never treat user-controlled text as an Excel formula.
            return cell

        zone = ZoneInfo("Asia/Kolkata")
        for row in records:
            timestamp = _utc(row["created_at"])
            values = [
                timestamp.astimezone(zone).strftime("%Y-%m-%d %H:%M:%S") if timestamp else "",
                *[row[key] for key in ("actor", "area", "action", "record_code", "title", "old_status", "new_status", "details")],
            ]
            sheet.append([safe_cell(value) for value in values])
        stream = BytesIO()
        workbook.save(stream)
        return Response(
            content=stream.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": 'attachment; filename="Manager_Audit_History.xlsx"',
                "Cache-Control": "private, no-store",
            },
        )

    return router
