"""Agent resource views and admin-managed resolution templates."""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, and_, or_, func
from sqlalchemy.orm import Session
from database import Base, get_db
from models import Department, SubDepartment, KnowledgeArticle, Announcement
from security import get_current_user, require_admin


def utc_now():
    return datetime.now(timezone.utc)


class ResolutionTemplate(Base):
    """Registered before main.py calls Base.metadata.create_all."""
    __tablename__ = "resolution_templates"
    id = Column(Integer, primary_key=True)
    title = Column(String(250), nullable=False)
    category = Column(String(150), nullable=True)
    body = Column(Text, nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True, index=True)
    sub_department_id = Column(Integer, ForeignKey("sub_departments.id"), nullable=True, index=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class TemplateInput(BaseModel):
    title: str = Field(min_length=3, max_length=250)
    category: str | None = Field(default=None, max_length=150)
    body: str = Field(min_length=5, max_length=20000)
    department_id: int | None = Field(default=None, gt=0)
    sub_department_id: int | None = Field(default=None, gt=0)
    is_active: bool = True


def require_agent(user=Depends(get_current_user)):
    if not user.is_active or user.role != "agent":
        raise HTTPException(403, "Active agent access required")
    return user


def scope_filter(model, db, user, get_user_workspace):
    workspace = get_user_workspace(db, user)
    if not workspace["department_active"] or not workspace["department_id"]:
        raise HTTPException(403, "No active department access")
    department_id = workspace["department_id"]
    module_id = workspace["sub_department_id"]
    if workspace["department_code"] == "SAP" and not module_id:
        raise HTTPException(403, "No active SAP module access")

    own_module = model.sub_department_id.is_(None)
    if workspace["department_code"] == "SAP":
        own_module = or_(own_module, model.sub_department_id == module_id)

    return or_(
        and_(model.department_id.is_(None), model.sub_department_id.is_(None)),
        and_(model.department_id == department_id, own_module),
    )


def serialize_template(row):
    return {
        "id": row.id, "title": row.title, "category": row.category,
        "body": row.body, "department_id": row.department_id,
        "sub_department_id": row.sub_department_id, "is_active": row.is_active,
        "updated_at": row.updated_at,
    }


def validate_template(db, data):
    title = data.title.strip()
    body = data.body.strip()
    if len(title) < 3 or len(body) < 5:
        raise HTTPException(400, "Enter a template title and body")
    if data.department_id is not None:
        department = db.get(Department, data.department_id)
        if not department or not department.is_active:
            raise HTTPException(400, "Invalid or inactive department")
    if data.sub_department_id is not None:
        module = db.get(SubDepartment, data.sub_department_id)
        if (
            data.department_id is None or not module or not module.is_active
            or module.department_id != data.department_id
        ):
            raise HTTPException(400, "Select an active module in the selected department")
    return {
        "title": title, "body": body,
        "category": (data.category or "").strip() or None,
        "department_id": data.department_id, "sub_department_id": data.sub_department_id,
        "is_active": data.is_active,
    }


def make_agent_resources_router(get_user_workspace, scoped_tickets):
    router = APIRouter(prefix="/api", tags=["Agent Resources"])

    @router.get("/agent/knowledge-base")
    def knowledge_base(
        response: Response, user=Depends(require_agent), db: Session = Depends(get_db),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        rows = (
            db.query(KnowledgeArticle)
            .filter(
                scope_filter(KnowledgeArticle, db, user, get_user_workspace),
                KnowledgeArticle.status == "Published",
                KnowledgeArticle.visibility.in_(["All", "Agents"]),
            )
            .order_by(KnowledgeArticle.published_at.desc().nullslast(), KnowledgeArticle.id.desc())
            .all()
        )
        return {"items": [
            {"id": row.id, "article_code": row.article_code, "title": row.title,
             "category": row.category, "content": row.content,
             "published_at": row.published_at, "updated_at": row.updated_at}
            for row in rows
        ]}

    @router.get("/agent/announcements")
    def announcements(
        response: Response, user=Depends(require_agent), db: Session = Depends(get_db),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        current_time = utc_now()
        rows = (
            db.query(Announcement)
            .filter(
                scope_filter(Announcement, db, user, get_user_workspace),
                Announcement.status == "Published",
                Announcement.target_audience.in_(["All", "Agents"]),
                Announcement.start_at <= current_time,
                Announcement.end_at > current_time,
            )
            .order_by(Announcement.start_at.desc(), Announcement.id.desc())
            .all()
        )
        return {"items": [
            {"id": row.id, "announcement_code": row.announcement_code,
             "title": row.title, "description": row.description,
             "announcement_type": row.announcement_type,
             "start_at": row.start_at, "end_at": row.end_at}
            for row in rows
        ]}

    @router.get("/agent/resolution-templates")
    def agent_templates(
        response: Response,
        ticket_id: int | None = Query(None, gt=0),
        user=Depends(require_agent), db: Session = Depends(get_db),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        query = db.query(ResolutionTemplate).filter(
            scope_filter(ResolutionTemplate, db, user, get_user_workspace),
            ResolutionTemplate.is_active.is_(True),
        )
        if ticket_id is not None:
            from models import Ticket
            ticket = scoped_tickets(db, user).filter(Ticket.id == ticket_id).first()
            if not ticket:
                raise HTTPException(404, "Ticket not found")
            category = str(ticket.category or "").strip().lower()
            query = query.filter(or_(
                ResolutionTemplate.category.is_(None),
                func.lower(func.trim(ResolutionTemplate.category)) == category,
            ))
        rows = query.order_by(ResolutionTemplate.title.asc(), ResolutionTemplate.id.asc()).all()
        return {"items": [serialize_template(row) for row in rows]}

    @router.get("/admin/resolution-templates/options")
    def template_options(admin=Depends(require_admin), db: Session = Depends(get_db)):
        departments = db.query(Department).filter(Department.is_active.is_(True)).order_by(Department.name).all()
        modules = db.query(SubDepartment).filter(
            SubDepartment.is_active.is_(True),
            SubDepartment.department_id.in_([d.id for d in departments]),
        ).order_by(SubDepartment.name).all() if departments else []
        return {
            "departments": [{"id": d.id, "name": d.name} for d in departments],
            "modules": [{"id": m.id, "department_id": m.department_id, "name": m.name} for m in modules],
        }

    @router.get("/admin/resolution-templates")
    def admin_templates(admin=Depends(require_admin), db: Session = Depends(get_db)):
        rows = db.query(ResolutionTemplate).order_by(
            ResolutionTemplate.updated_at.desc(), ResolutionTemplate.id.desc(),
        ).all()
        return {"items": [serialize_template(row) for row in rows]}

    @router.post("/admin/resolution-templates", status_code=201)
    def create_template(data: TemplateInput, admin=Depends(require_admin), db: Session = Depends(get_db)):
        record = ResolutionTemplate(**validate_template(db, data))
        db.add(record)
        db.commit()
        db.refresh(record)
        return serialize_template(record)

    @router.put("/admin/resolution-templates/{template_id}")
    def update_template(template_id: int, data: TemplateInput,
                        admin=Depends(require_admin), db: Session = Depends(get_db)):
        record = db.get(ResolutionTemplate, template_id)
        if not record:
            raise HTTPException(404, "Template not found")
        for key, value in validate_template(db, data).items():
            setattr(record, key, value)
        db.commit()
        db.refresh(record)
        return serialize_template(record)

    return router
