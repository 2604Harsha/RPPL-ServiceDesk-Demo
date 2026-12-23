from datetime import datetime, timezone
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from database import get_db
from security import require_admin

from department_services import (
    normalize,
    normalize_department,
    normalize_sap_module,
)

from models import (
    User,
    Department,
    SubDepartment,
    ServiceCatalog,
    TicketConfiguration,
    SLAPolicy,
    EscalationRule,
    KnowledgeArticle,
    Announcement,
)

from schemas import (
    ServiceCatalogCreate,
    ServiceCatalogResponse,
    TicketConfigurationCreate,
    TicketConfigurationResponse,
    SLAPolicyCreate,
    SLAPolicyResponse,
    EscalationRuleCreate,
    EscalationRuleResponse,
    KnowledgeArticleCreate,
    KnowledgeArticleResponse,
    AnnouncementCreate,
    AnnouncementResponse,
)


# ============================================================
# SERVICE MANAGEMENT ROUTER
# ============================================================

router = APIRouter(
    prefix="/admin/service-management",
    tags=["Service Management"],
    dependencies=[
        Depends(require_admin)
    ],
)


# ============================================================
# COMMON HELPERS
# ============================================================

def utc_now():

    return datetime.now(timezone.utc)


def generate_code(prefix):

    return f"{prefix}-{uuid4().hex[:12].upper()}"


def get_record(
    db,
    model,
    record_id,
):

    record = db.get(
        model,
        record_id,
    )

    if record is None:

        raise HTTPException(
            status_code=404,
            detail="Record not found.",
        )

    return record


def save_record(
    db,
    record,
):

    try:

        db.add(record)

        db.commit()

        db.refresh(record)

        return record

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=(
                "Duplicate record or invalid "
                "database relationship."
            ),
        )

    except Exception:

        db.rollback()

        raise


def update_record(
    record,
    values,
):

    for field, value in values.items():

        setattr(
            record,
            field,
            value,
        )

    return record


# ============================================================
# VALIDATE DEPARTMENT AND SAP MODULE
# ============================================================

def validate_department(
    db,
    department_id=None,
    sub_department_id=None,
):

    department = None

    if department_id is not None:

        department = db.get(
            Department,
            department_id,
        )

        if (
            not department
            or not department.is_active
        ):

            raise HTTPException(
                status_code=400,
                detail="Invalid or inactive department.",
            )

    if sub_department_id is not None:

        if department is None:

            raise HTTPException(
                status_code=400,
                detail="Select a parent department first.",
            )

        module = db.get(
            SubDepartment,
            sub_department_id,
        )

        if (
            not module
            or not module.is_active
            or module.department_id != department_id
        ):

            raise HTTPException(
                status_code=400,
                detail=(
                    "Invalid sub-department or "
                    "department mismatch."
                ),
            )

    return department


# ============================================================
# VALIDATE DEFAULT AGENT
# ============================================================

def validate_agent(
    db,
    agent_id,
    department_id,
    sub_department_id=None,
):

    if agent_id is None:
        return

    agent = db.get(
        User,
        agent_id,
    )

    if (
        not agent
        or not agent.is_active
        or agent.role != "agent"
        or agent.department_id != department_id
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid agent for selected department.",
        )

    if (
        sub_department_id is not None
        and agent.sub_department_id != sub_department_id
    ):

        raise HTTPException(
            status_code=400,
            detail="Agent does not belong to selected SAP module.",
        )


# ============================================================
# VALIDATE SERVICE CATALOG
# ============================================================

def validate_service(
    db,
    data,
    record=None,
):

    department = (
        db.query(Department)
        .filter(
            Department.id == data.department_id,
            Department.is_active.is_(True),
        )
        .with_for_update()
        .first()
    )

    if not department:

        raise HTTPException(
            status_code=400,
            detail="Invalid department.",
        )

    validate_department(
        db,
        data.department_id,
        data.sub_department_id,
    )

    code = normalize_department(
        department.code
    )

    # Prevent Unclassified from being created
    # as a service catalog entry.

    if normalize(data.service_name) == "UNCLASSIFIED":

        raise HTTPException(
            status_code=400,
            detail="Unclassified is a reserved category.",
        )

    # ========================================================
    # SAP MODULE VALIDATION
    # ========================================================

    if code == "SAP":

        module = (
            db.get(
                SubDepartment,
                data.sub_department_id,
            )

            if data.sub_department_id

            else None
        )

        if (
            not module
            or not module.is_active
            or module.department_id != department.id
            or not normalize_sap_module(module.name)
        ):

            raise HTTPException(
                status_code=400,
                detail="Select a valid SAP module.",
            )

    elif data.sub_department_id is not None:

        raise HTTPException(
            status_code=400,
            detail="SAP module is not applicable to this department.",
        )

    # Preserve existing ticket category references.

    if record is not None and (

        record.service_name != data.service_name

        or record.department_id != data.department_id

        or record.sub_department_id != data.sub_department_id
    ):

        raise HTTPException(
            status_code=409,
            detail=(
                "Service name, department and module cannot "
                "be changed. Deactivate the old service and "
                "create a new service."
            ),
        )

    # ========================================================
    # PREVENT DUPLICATE SERVICES
    # ========================================================

    query = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.department_id
            == data.department_id,

            ServiceCatalog.sub_department_id
            == data.sub_department_id,
        )
    )

    if record is not None:

        query = query.filter(
            ServiceCatalog.id != record.id
        )

    for service in query.all():

        if (
            normalize(service.service_name)
            == normalize(data.service_name)
        ):

            raise HTTPException(
                status_code=409,
                detail=(
                    "Service already exists in "
                    "this department or module."
                ),
            )

    validate_agent(
        db,
        data.default_agent_id,
        data.department_id,
        data.sub_department_id,
    )


# ============================================================
# VALIDATE TICKET CONFIGURATION
# ============================================================

def validate_ticket_configuration(
    data,
    record=None,
):

    if (
        record is not None
        and record.config_key != data.config_key
    ):

        raise HTTPException(
            status_code=409,
            detail="Configuration key cannot be changed.",
        )

    list_keys = {
        "ticket_types",
        "ticket_priorities",
        "ticket_statuses",
        "ticket_impacts",
        "ticket_urgencies",
        "mandatory_fields",
    }

    if data.config_key in list_keys:

        value = data.config_value

        if (
            not isinstance(value, list)
            or not value
            or any(
                not isinstance(item, str)
                or not item.strip()

                for item in value
            )
        ):

            raise HTTPException(
                status_code=422,
                detail=(
                    "Configuration value must be a "
                    "non-empty list of text values."
                ),
            )

        normalized_values = [
            item.strip().lower()
            for item in value
        ]

        if len(normalized_values) != len(set(normalized_values)):

            raise HTTPException(
                status_code=422,
                detail="Duplicate configuration values are not allowed.",
            )

    # ========================================================
    # AUTOMATIC TICKET BEHAVIOUR
    # ========================================================

    if data.config_key in {
        "auto_assignment",
        "auto_closure",
        "reopen_ticket",
    }:

        value = data.config_value

        if (
            not isinstance(value, dict)
            or not isinstance(
                value.get("enabled"),
                bool,
            )
        ):

            raise HTTPException(
                status_code=422,
                detail=(
                    "Configuration must contain "
                    "an enabled boolean value."
                ),
            )

        if data.config_key in {
            "auto_closure",
            "reopen_ticket",
        }:

            days = value.get("days")

            if (
                type(days) is not int
                or days < 1
                or days > 365
            ):

                raise HTTPException(
                    status_code=422,
                    detail="Days must be between 1 and 365.",
                )


# ============================================================
# VALIDATE SLA POLICY
# ============================================================

def validate_sla_policy(
    db,
    data,
    record=None,
):

    validate_department(
        db,
        data.department_id,
        data.sub_department_id,
    )

    # ========================================================
    # VALIDATE SERVICE-SPECIFIC SLA
    # ========================================================

    if data.service_id is not None:

        service = get_record(
            db,
            ServiceCatalog,
            data.service_id,
        )

        if (
            data.is_active
            and not service.is_active
        ):

            raise HTTPException(
                status_code=400,
                detail="Selected service is inactive.",
            )

        if (

            service.department_id
            != data.department_id

            or service.sub_department_id
            != data.sub_department_id
        ):

            raise HTTPException(
                status_code=400,
                detail=(
                    "Service and SLA department "
                    "or module must match."
                ),
            )

    if not data.is_active:
        return

    # ========================================================
    # PREVENT DUPLICATE ACTIVE SLA POLICIES
    # ========================================================

    query = (
        db.query(SLAPolicy)
        .filter(
            SLAPolicy.is_active.is_(True),

            SLAPolicy.priority == data.priority,

            SLAPolicy.department_id
            == data.department_id,

            SLAPolicy.sub_department_id
            == data.sub_department_id,

            SLAPolicy.service_id == data.service_id,
        )
    )

    if record is not None:

        query = query.filter(
            SLAPolicy.id != record.id
        )

    if query.first():

        raise HTTPException(
            status_code=409,
            detail=(
                "An active SLA policy already exists "
                "for this scope and priority."
            ),
        )


# ============================================================
# VALIDATE SERVICE MANAGEMENT RESOURCE
# ============================================================

def validate_resource(
    db,
    model,
    data,
    record=None,
):

    if model is ServiceCatalog:

        validate_service(
            db,
            data,
            record,
        )

    elif model is TicketConfiguration:

        validate_ticket_configuration(
            data,
            record,
        )

    elif model is SLAPolicy:

        validate_sla_policy(
            db,
            data,
            record,
        )

    # ========================================================
    # VALIDATE ESCALATION RULE
    # ========================================================

    elif model is EscalationRule:

        validate_department(
            db,
            data.department_id,
            data.sub_department_id,
        )

        if data.is_active:

            query = (
                db.query(EscalationRule)
                .filter(
                    EscalationRule.is_active.is_(True),

                    EscalationRule.department_id
                    == data.department_id,

                    EscalationRule.sub_department_id
                    == data.sub_department_id,

                    EscalationRule.priority
                    == data.priority,

                    EscalationRule.escalation_level
                    == data.escalation_level,
                )
            )

            if record is not None:

                query = query.filter(
                    EscalationRule.id != record.id
                )

            if query.first():

                raise HTTPException(
                    status_code=409,
                    detail=(
                        "An active escalation rule already "
                        "exists for this level and scope."
                    ),
                )

    # ========================================================
    # KNOWLEDGE BASE AND ANNOUNCEMENT VALIDATION
    # ========================================================

    elif model in (
        KnowledgeArticle,
        Announcement,
    ):

        validate_department(
            db,
            data.department_id,
            data.sub_department_id,
        )

        if (
            model is Announcement
            and data.status == "Published"
            and data.end_at <= utc_now()
        ):

            raise HTTPException(
                status_code=400,
                detail="Cannot publish an expired announcement.",
            )


# ============================================================
# GET SERVICE MANAGEMENT OPTIONS
# ============================================================

@router.get("/options")
def get_service_management_options(
    db: Session = Depends(get_db),
):

    departments = (
        db.query(Department)
        .filter(
            Department.is_active.is_(True)
        )
        .order_by(
            Department.name.asc()
        )
        .all()
    )

    modules = (
        db.query(SubDepartment)
        .join(
            Department,

            Department.id
            == SubDepartment.department_id,
        )
        .filter(
            SubDepartment.is_active.is_(True),

            Department.is_active.is_(True),
        )
        .order_by(
            SubDepartment.name.asc()
        )
        .all()
    )

    agents = (
        db.query(User)
        .filter(
            User.role == "agent",

            User.is_active.is_(True),
        )
        .order_by(
            User.full_name.asc()
        )
        .all()
    )

    services = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.is_active.is_(True)
        )
        .order_by(
            ServiceCatalog.service_name.asc()
        )
        .all()
    )

    active_department_ids = {
        department.id

        for department in departments
    }

    active_module_ids = {
        module.id

        for module in modules
    }

    return {

        "departments": [
            {
                "id": item.id,
                "name": item.name,
                "code": item.code,
            }

            for item in departments
        ],

        "sub_departments": [
            {
                "id": item.id,
                "name": item.name,
                "department_id": item.department_id,
            }

            for item in modules
        ],

        "agents": [
            {
                "id": item.id,

                "full_name": item.full_name,

                "department_id":
                    item.department_id,

                "sub_department_id":
                    item.sub_department_id,
            }

            for item in agents

            if (
                item.department_id
                in active_department_ids

                and (
                    item.sub_department_id is None

                    or item.sub_department_id
                    in active_module_ids
                )
            )
        ],

        "services": [
            {
                "id": item.id,

                "service_name":
                    item.service_name,

                "service_code":
                    item.service_code,

                "department_id":
                    item.department_id,

                "sub_department_id":
                    item.sub_department_id,
            }

            for item in services

            if (
                item.department_id
                in active_department_ids

                and (
                    item.sub_department_id is None

                    or item.sub_department_id
                    in active_module_ids
                )
            )
        ],

        "priorities": [
            "Critical",
            "High",
            "Medium",
            "Low",
        ],

        "roles": [
            "agent",
            "manager",
            "admin",
        ],

        # Dedicated roles for escalation recipients.

        "escalation_roles": [
            "agent",
            "manager",
            "admin",
            "admin_manager",
        ],
    }


# ============================================================
# GET SERVICE CATALOG
# ============================================================

@router.get(
    "/services",
    response_model=list[ServiceCatalogResponse],
)
def get_services(

    department_id: int | None = None,

    sub_department_id: int | None = None,

    is_active: bool | None = None,

    search: str | None = None,

    skip: int = Query(
        0,
        ge=0,
    ),

    limit: int = Query(
        100,
        ge=1,
        le=500,
    ),

    db: Session = Depends(get_db),

):

    query = db.query(ServiceCatalog)

    if department_id is not None:

        query = query.filter(
            ServiceCatalog.department_id
            == department_id
        )

    if sub_department_id is not None:

        query = query.filter(
            ServiceCatalog.sub_department_id
            == sub_department_id
        )

    if is_active is not None:

        query = query.filter(
            ServiceCatalog.is_active == is_active
        )

    if search and search.strip():

        pattern = f"%{search.strip()}%"

        query = query.filter(
            or_(
                ServiceCatalog.service_name.ilike(pattern),

                ServiceCatalog.service_code.ilike(pattern),
            )
        )

    return (
        query
        .order_by(
            ServiceCatalog.id.desc()
        )
        .offset(skip)
        .limit(limit)
        .all()
    )


# ============================================================
# REGISTER COMMON CRUD ENDPOINTS
# ============================================================

def register_resource(
    path,
    model,
    create_schema,
    response_schema,
    label,
    search_fields=(),
    register_list=True,
):

    # ========================================================
    # LIST RECORDS
    # ========================================================

    def list_items(

        search: str | None = None,

        skip: int = Query(
            0,
            ge=0,
        ),

        limit: int = Query(
            100,
            ge=1,
            le=500,
        ),

        db: Session = Depends(get_db),

    ):

        query = db.query(model)

        if (
            search
            and search.strip()
            and search_fields
        ):

            pattern = f"%{search.strip()}%"

            query = query.filter(
                or_(
                    *[
                        getattr(
                            model,
                            field,
                        ).ilike(pattern)

                        for field in search_fields
                    ]
                )
            )

        return (
            query
            .order_by(
                model.id.desc()
            )
            .offset(skip)
            .limit(limit)
            .all()
        )

    # ========================================================
    # CREATE RECORD
    # ========================================================

    def create_item(
        data: create_schema,
        db: Session = Depends(get_db),
        admin: User = Depends(require_admin),
    ):

        validate_resource(
            db,
            model,
            data,
        )

        values = data.model_dump()

        if model is ServiceCatalog:

            values["service_code"] = generate_code(
                "SVC"
            )

        elif model is KnowledgeArticle:

            values["article_code"] = generate_code(
                "KB"
            )

            values["created_by"] = admin.id

            values["published_at"] = (
                utc_now()

                if data.status == "Published"

                else None
            )

        elif model is Announcement:

            values["announcement_code"] = generate_code(
                "ANN"
            )

            values["created_by"] = admin.id

        record = model(**values)

        return save_record(
            db,
            record,
        )

    # ========================================================
    # GET SINGLE RECORD
    # ========================================================

    def get_item(
        record_id: int,
        db: Session = Depends(get_db),
    ):

        return get_record(
            db,
            model,
            record_id,
        )

    # ========================================================
    # UPDATE RECORD
    # ========================================================

    def update_item(
        record_id: int,
        data: create_schema,
        db: Session = Depends(get_db),
    ):

        record = get_record(
            db,
            model,
            record_id,
        )

        validate_resource(
            db,
            model,
            data,
            record,
        )

        update_record(
            record,
            data.model_dump(),
        )

        if (
            model is KnowledgeArticle
            and record.status == "Published"
            and record.published_at is None
        ):

            record.published_at = utc_now()

        return save_record(
            db,
            record,
        )

    # ========================================================
    # DEACTIVATE / ARCHIVE RECORD
    # ========================================================

    def delete_item(
        record_id: int,
        db: Session = Depends(get_db),
    ):

        record = get_record(
            db,
            model,
            record_id,
        )

        if model in (
            KnowledgeArticle,
            Announcement,
        ):

            record.status = "Archived"

            action = "archived"

        else:

            record.is_active = False

            action = "deactivated"

        save_record(
            db,
            record,
        )

        return {
            "message": (
                f"{label} {action} successfully."
            )
        }

    # ========================================================
    # REGISTER GET LIST ENDPOINT
    # ========================================================

    if register_list:

        router.add_api_route(

            path,

            list_items,

            methods=["GET"],

            response_model=list[response_schema],

            name=f"list_{model.__name__}",
        )

    # ========================================================
    # REGISTER POST ENDPOINT
    # ========================================================

    router.add_api_route(

        path,

        create_item,

        methods=["POST"],

        response_model=response_schema,

        status_code=201,

        name=f"create_{model.__name__}",
    )

    # ========================================================
    # REGISTER GET RECORD ENDPOINT
    # ========================================================

    router.add_api_route(

        f"{path}/{{record_id}}",

        get_item,

        methods=["GET"],

        response_model=response_schema,

        name=f"get_{model.__name__}",
    )

    # ========================================================
    # REGISTER PUT ENDPOINT
    # ========================================================

    router.add_api_route(

        f"{path}/{{record_id}}",

        update_item,

        methods=["PUT"],

        response_model=response_schema,

        name=f"update_{model.__name__}",
    )

    # ========================================================
    # REGISTER DELETE ENDPOINT
    # ========================================================

    router.add_api_route(

        f"{path}/{{record_id}}",

        delete_item,

        methods=["DELETE"],

        name=f"delete_{model.__name__}",
    )


# ============================================================
# SERVICE CATALOG ENDPOINTS
# ============================================================

register_resource(

    path="/services",

    model=ServiceCatalog,

    create_schema=ServiceCatalogCreate,

    response_schema=ServiceCatalogResponse,

    label="Service",

    register_list=False,
)


# ============================================================
# TICKET CONFIGURATION ENDPOINTS
# ============================================================

register_resource(

    path="/ticket-configurations",

    model=TicketConfiguration,

    create_schema=TicketConfigurationCreate,

    response_schema=TicketConfigurationResponse,

    label="Ticket configuration",

    search_fields=(
        "config_name",
        "config_key",
    ),
)


# ============================================================
# SLA POLICY ENDPOINTS
# ============================================================

register_resource(

    path="/sla-policies",

    model=SLAPolicy,

    create_schema=SLAPolicyCreate,

    response_schema=SLAPolicyResponse,

    label="SLA policy",

    search_fields=(
        "policy_name",
        "priority",
    ),
)


# ============================================================
# ESCALATION RULE ENDPOINTS
# ============================================================

register_resource(

    path="/escalation-rules",

    model=EscalationRule,

    create_schema=EscalationRuleCreate,

    response_schema=EscalationRuleResponse,

    label="Escalation rule",

    search_fields=(
        "rule_name",
        "priority",
        "escalate_to_role",
    ),
)


# ============================================================
# KNOWLEDGE BASE ENDPOINTS
# ============================================================

register_resource(

    path="/knowledge-articles",

    model=KnowledgeArticle,

    create_schema=KnowledgeArticleCreate,

    response_schema=KnowledgeArticleResponse,

    label="Knowledge article",

    search_fields=(
        "article_code",
        "title",
        "category",
    ),
)


# ============================================================
# ANNOUNCEMENT ENDPOINTS
# ============================================================

register_resource(

    path="/announcements",

    model=Announcement,

    create_schema=AnnouncementCreate,

    response_schema=AnnouncementResponse,

    label="Announcement",

    search_fields=(
        "announcement_code",
        "title",
        "announcement_type",
    ),
)


# ============================================================
# PUBLISH KNOWLEDGE ARTICLE
# ============================================================

@router.patch(
    "/knowledge-articles/{article_id}/publish",
    response_model=KnowledgeArticleResponse,
)
def publish_knowledge_article(
    article_id: int,
    db: Session = Depends(get_db),
):

    article = get_record(
        db,
        KnowledgeArticle,
        article_id,
    )

    validate_department(
        db,
        article.department_id,
        article.sub_department_id,
    )

    article.status = "Published"

    if article.published_at is None:

        article.published_at = utc_now()

    return save_record(
        db,
        article,
    )


# ============================================================
# PUBLISH ANNOUNCEMENT
# ============================================================

@router.patch(
    "/announcements/{announcement_id}/publish",
    response_model=AnnouncementResponse,
)
def publish_announcement(
    announcement_id: int,
    db: Session = Depends(get_db),
):

    announcement = get_record(
        db,
        Announcement,
        announcement_id,
    )

    validate_department(
        db,
        announcement.department_id,
        announcement.sub_department_id,
    )

    if announcement.end_at <= utc_now():

        raise HTTPException(
            status_code=400,
            detail="Cannot publish an expired announcement.",
        )

    announcement.status = "Published"

    return save_record(
        db,
        announcement,
    )


# ============================================================
# SERVICE MANAGEMENT DASHBOARD SUMMARY
# ============================================================

@router.get("/summary")
def get_service_management_summary(
    db: Session = Depends(get_db),
):

    current_time = utc_now()

    def active_counts(model):

        return {

            "total": (
                db.query(model)
                .count()
            ),

            "active": (
                db.query(model)
                .filter(
                    model.is_active.is_(True)
                )
                .count()
            ),

            "inactive": (
                db.query(model)
                .filter(
                    model.is_active.is_(False)
                )
                .count()
            ),
        }

    service_summary = active_counts(
        ServiceCatalog
    )

    service_summary["departments"] = (
        db.query(
            ServiceCatalog.department_id
        )
        .distinct()
        .count()
    )

    return {

        "service_catalog":
            service_summary,

        "ticket_configuration":
            active_counts(TicketConfiguration),

        "sla_configuration":
            active_counts(SLAPolicy),

        "escalation_rules":
            active_counts(EscalationRule),

        "knowledge_base": {

            "total": (
                db.query(KnowledgeArticle)
                .count()
            ),

            "published": (
                db.query(KnowledgeArticle)
                .filter_by(status="Published")
                .count()
            ),

            "drafts": (
                db.query(KnowledgeArticle)
                .filter_by(status="Draft")
                .count()
            ),

            "archived": (
                db.query(KnowledgeArticle)
                .filter_by(status="Archived")
                .count()
            ),
        },

        "announcements": {

            "total": (
                db.query(Announcement)
                .count()
            ),

            "published": (
                db.query(Announcement)
                .filter(
                    Announcement.status == "Published",

                    Announcement.start_at <= current_time,

                    Announcement.end_at > current_time,
                )
                .count()
            ),

            "scheduled": (
                db.query(Announcement)
                .filter(
                    Announcement.status == "Published",

                    Announcement.start_at > current_time,
                )
                .count()
            ),

            "expired": (
                db.query(Announcement)
                .filter(
                    Announcement.status == "Published",

                    Announcement.end_at <= current_time,
                )
                .count()
            ),

            "drafts": (
                db.query(Announcement)
                .filter_by(status="Draft")
                .count()
            ),

            "archived": (
                db.query(Announcement)
                .filter_by(status="Archived")
                .count()
            ),
        },
    }