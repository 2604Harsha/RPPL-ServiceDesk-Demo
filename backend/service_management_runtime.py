
import re

from datetime import datetime, timedelta, timezone

from sqlalchemy import or_
from sqlalchemy.orm import Session

from models import (
    Department,
    SubDepartment,
    ServiceCatalog,
    TicketConfiguration,
    SLAPolicy,
)

from department_services import (
    normalize,
    normalize_department,
    normalize_sap_module,
    get_department_services,
)


# ============================================================
# DEFAULT SLA RESOLUTION TIMES
# ============================================================

DEFAULT_SLA_MINUTES = {
    "Critical": 240,
    "High": 480,
    "Medium": 2880,
    "Low": 7200,
}


# ============================================================
# RESOLVE DEPARTMENT CODE
# ============================================================

def resolve_department_code(department):

    if not department:
        return ""

    code = normalize_department(
        department.code
    )

    if code in {"IT", "HR", "SAP"}:
        return code

    return normalize_department(
        department.name
    )


# ============================================================
# RESOLVE SAP MODULE
# ============================================================

def resolve_module_code(module):

    if not module:
        return ""

    return (
        normalize_sap_module(module.name)
        or normalize_sap_module(
            module.sub_department_id
        )
    )


# ============================================================
# REMOVE DUPLICATE SERVICES
# ============================================================

def unique_services(service_names):

    services = {}

    for service_name in service_names:

        name = str(
            service_name or ""
        ).strip()

        key = normalize(name)

        if not key or key == "UNCLASSIFIED":
            continue

        if key not in services:
            services[key] = name

    return list(
        services.values()
    )


# ============================================================
# ACTIVE SERVICE QUERY
# ============================================================

def active_service_query(db: Session):

    return (
        db.query(ServiceCatalog)
        .join(
            Department,
            Department.id
            == ServiceCatalog.department_id,
        )
        .outerjoin(
            SubDepartment,
            SubDepartment.id
            == ServiceCatalog.sub_department_id,
        )
        .filter(
            ServiceCatalog.is_active.is_(True),

            Department.is_active.is_(True),

            or_(
                ServiceCatalog.sub_department_id.is_(None),

                (
                    SubDepartment.is_active.is_(True)
                    & (
                        SubDepartment.department_id
                        == ServiceCatalog.department_id
                    )
                ),
            ),
        )
    )


# ============================================================
# DEPARTMENT / SAP MODULE SERVICES
# ============================================================

def get_catalog_services(
    db: Session,
    department_id: int,
    sub_department_id: int | None = None,
):

    # --------------------------------------------------------
    # VALIDATE DEPARTMENT
    # --------------------------------------------------------

    department = db.get(
        Department,
        department_id,
    )

    if not department or not department.is_active:
        return []

    department_code = resolve_department_code(
        department
    )

    sap_module = None

    # --------------------------------------------------------
    # VALIDATE SAP SUB-DEPARTMENT
    # --------------------------------------------------------

    if department_code == "SAP":

        if not sub_department_id:
            return []

        module = db.get(
            SubDepartment,
            sub_department_id,
        )

        if (
            not module
            or not module.is_active
            or module.department_id != department_id
        ):
            return []

        sap_module = resolve_module_code(
            module
        )

        if not sap_module:
            return []

    # --------------------------------------------------------
    # VALIDATE NON-SAP SUB-DEPARTMENT
    # --------------------------------------------------------

    elif sub_department_id is not None:

        return []

    # --------------------------------------------------------
    # GET PREDEFINED SERVICES
    # --------------------------------------------------------

    default_services = get_department_services(
        department_code,
        sap_module,
    )

    # --------------------------------------------------------
    # GET DATABASE SERVICES
    # INCLUDE ACTIVE AND INACTIVE RECORDS
    # --------------------------------------------------------

    records = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.department_id
            == department_id,

            ServiceCatalog.sub_department_id
            == sub_department_id,
        )
        .order_by(
            ServiceCatalog.id.asc()
        )
        .all()
    )

    # --------------------------------------------------------
    # PREPARE DEFAULT SERVICES
    # --------------------------------------------------------

    services = {}

    for service_name in default_services:

        name = str(
            service_name or ""
        ).strip()

        key = normalize(name)

        if not key or key == "UNCLASSIFIED":
            continue

        services[key] = name

    # --------------------------------------------------------
    # MERGE ADMIN SERVICE CATALOG
    # --------------------------------------------------------

    for record in records:

        name = str(
            record.service_name or ""
        ).strip()

        key = normalize(name)

        if not key or key == "UNCLASSIFIED":
            continue

        # Add active database services.

        if record.is_active:

            services[key] = name

        # Remove inactive services, including
        # matching predefined services.

        else:

            services.pop(
                key,
                None,
            )

    # --------------------------------------------------------
    # RETURN UNIQUE SERVICES
    # --------------------------------------------------------

    return list(
        services.values()
    )


# ============================================================
# ALL SERVICES IN ONE DEPARTMENT
# ============================================================

def get_department_catalog(
    db: Session,
    department_id: int,
):

    department = db.get(
        Department,
        department_id,
    )

    if not department or not department.is_active:
        return []

    department_code = resolve_department_code(
        department
    )

    services = []

    # --------------------------------------------------------
    # SAP DEPARTMENT
    # --------------------------------------------------------

    if department_code == "SAP":

        modules = (
            db.query(SubDepartment)
            .filter(
                SubDepartment.department_id
                == department_id,

                SubDepartment.is_active.is_(True),
            )
            .order_by(
                SubDepartment.id.asc()
            )
            .all()
        )

        for module in modules:

            module_code = resolve_module_code(
                module
            )

            if not module_code:
                continue

            module_services = get_catalog_services(
                db=db,
                department_id=department_id,
                sub_department_id=module.id,
            )

            services.extend(
                module_services
            )

    # --------------------------------------------------------
    # IT / HR / OTHER DEPARTMENTS
    # --------------------------------------------------------

    else:

        services.extend(
            get_catalog_services(
                db=db,
                department_id=department_id,
                sub_department_id=None,
            )
        )

    return unique_services(
        services
    )


# ============================================================
# ALL ACTIVE SERVICES
# ============================================================

def get_all_catalog_services(
    db: Session,
):

    departments = (
        db.query(Department)
        .filter(
            Department.is_active.is_(True)
        )
        .order_by(
            Department.id.asc()
        )
        .all()
    )

    services = []

    for department in departments:

        department_services = get_department_catalog(
            db=db,
            department_id=department.id,
        )

        services.extend(
            department_services
        )

    return unique_services(
        services
    )


# ============================================================
# SINGLE SERVICE
# ============================================================

def get_catalog_service(
    db: Session,
    department_id: int | None,
    sub_department_id: int | None,
    category: str | None,
):

    if not department_id or not category:
        return None

    category_key = normalize(
        category
    )

    if not category_key:
        return None

    if category_key == "UNCLASSIFIED":
        return None

    # --------------------------------------------------------
    # VALIDATE AVAILABLE SERVICE
    # --------------------------------------------------------

    available_services = get_catalog_services(
        db=db,
        department_id=department_id,
        sub_department_id=sub_department_id,
    )

    available_keys = {
        normalize(service_name)
        for service_name in available_services
    }

    if category_key not in available_keys:
        return None

    # --------------------------------------------------------
    # GET DATABASE SERVICE RECORD
    # --------------------------------------------------------

    records = (
        active_service_query(db)
        .filter(
            ServiceCatalog.department_id
            == department_id,

            ServiceCatalog.sub_department_id
            == sub_department_id,
        )
        .all()
    )

    matches = [
        record
        for record in records
        if normalize(record.service_name)
        == category_key
    ]

    if len(matches) != 1:
        return None

    return matches[0]


# ============================================================
# CHECK SERVICE AVAILABILITY
# ============================================================

def is_catalog_service_available(
    db: Session,
    department_id: int,
    sub_department_id: int | None,
    category: str | None,
):

    if not category:
        return False

    category_key = normalize(
        category
    )

    if not category_key:
        return False

    if category_key == "UNCLASSIFIED":
        return False

    services = get_catalog_services(
        db=db,
        department_id=department_id,
        sub_department_id=sub_department_id,
    )

    return any(
        normalize(service_name)
        == category_key
        for service_name in services
    )


# ============================================================
# GET TICKET CONFIGURATION VALUE
# ============================================================

def get_ticket_configuration(
    db: Session,
    config_key: str,
    default=None,
):

    configuration = (
        db.query(TicketConfiguration)
        .filter(
            TicketConfiguration.config_key
            == config_key,

            TicketConfiguration.is_active.is_(True),
        )
        .first()
    )

    if not configuration:
        return default

    return configuration.config_value


# ============================================================
# IDENTIFY EMAIL SERVICE
# ============================================================

def resolve_email_service(
    db: Session,
    department,
    subject: str,
    body: str,
    legacy_category: str | None = None,
):

    if not department or not department.is_active:
        return "Unclassified", None

    department_code = resolve_department_code(
        department
    )

    content = normalize(
        f"{subject or ''} {body or ''}"
    )

    legacy_key = normalize(
        legacy_category
    )

    candidates = []

    # --------------------------------------------------------
    # GET SAP MODULE SERVICES
    # --------------------------------------------------------

    if department_code == "SAP":

        modules = (
            db.query(SubDepartment)
            .filter(
                SubDepartment.department_id
                == department.id,

                SubDepartment.is_active.is_(True),
            )
            .all()
        )

        for module in modules:

            module_code = resolve_module_code(
                module
            )

            if not module_code:
                continue

            services = get_catalog_services(
                db=db,
                department_id=department.id,
                sub_department_id=module.id,
            )

            for service_name in services:

                candidates.append((
                    service_name,
                    module.id,
                ))

    # --------------------------------------------------------
    # GET IT / HR / OTHER SERVICES
    # --------------------------------------------------------

    else:

        services = get_catalog_services(
            db=db,
            department_id=department.id,
            sub_department_id=None,
        )

        for service_name in services:

            candidates.append((
                service_name,
                None,
            ))

    # --------------------------------------------------------
    # MATCH EMAIL CONTENT
    # --------------------------------------------------------

    matches = {}

    for service_name, module_id in candidates:

        name = normalize(
            service_name
        )

        if not name or name == "UNCLASSIFIED":
            continue

        name_matched = bool(
            re.search(
                r"(?<!\w)"
                + re.escape(name)
                + r"(?!\w)",
                content,
            )
        )

        legacy_matched = (
            legacy_key == name
        )

        if name_matched or legacy_matched:

            matches[
                (name, module_id)
            ] = (
                service_name,
                module_id,
            )

    # --------------------------------------------------------
    # NO MATCH OR MULTIPLE MATCHES
    # MANUAL TRIAGE REQUIRED
    # --------------------------------------------------------

    if len(matches) != 1:

        return "Unclassified", None

    return next(
        iter(matches.values())
    )


# ============================================================
# FIND MATCHING SLA POLICY
# ============================================================

def get_applicable_sla(
    db: Session,
    priority: str,
    department_id: int | None = None,
    sub_department_id: int | None = None,
    category: str | None = None,
):

    service = get_catalog_service(
        db=db,
        department_id=department_id,
        sub_department_id=sub_department_id,
        category=category,
    )

    scopes = []

    # --------------------------------------------------------
    # 1. SERVICE-LEVEL SLA
    # --------------------------------------------------------

    if service:

        scopes.append((
            service.department_id,
            service.sub_department_id,
            service.id,
        ))

    # --------------------------------------------------------
    # 2. SAP MODULE-LEVEL SLA
    # --------------------------------------------------------

    if department_id and sub_department_id:

        scopes.append((
            department_id,
            sub_department_id,
            None,
        ))

    # --------------------------------------------------------
    # 3. DEPARTMENT-LEVEL SLA
    # --------------------------------------------------------

    if department_id:

        scopes.append((
            department_id,
            None,
            None,
        ))

    # --------------------------------------------------------
    # 4. GLOBAL SLA
    # --------------------------------------------------------

    scopes.append((
        None,
        None,
        None,
    ))

    # --------------------------------------------------------
    # FIND MATCHING ACTIVE SLA POLICY
    # --------------------------------------------------------

    for dept_id, module_id, service_id in scopes:

        policy = (
            db.query(SLAPolicy)
            .filter(
                SLAPolicy.is_active.is_(True),

                SLAPolicy.priority == priority,

                SLAPolicy.department_id
                == dept_id,

                SLAPolicy.sub_department_id
                == module_id,

                SLAPolicy.service_id
                == service_id,
            )
            .order_by(
                SLAPolicy.id.desc()
            )
            .first()
        )

        if policy:

            return policy

    return None


# ============================================================
# CALCULATE SLA RESOLUTION DEADLINE
# ============================================================

def calculate_catalog_deadline(
    db: Session,
    priority: str,
    department_id: int | None = None,
    sub_department_id: int | None = None,
    category: str | None = None,
    start: datetime | None = None,
):

    start = start or datetime.now(
        timezone.utc
    )

    policy = get_applicable_sla(
        db=db,
        priority=priority,
        department_id=department_id,
        sub_department_id=sub_department_id,
        category=category,
    )

    minutes = (
        policy.resolution_minutes
        if policy
        else DEFAULT_SLA_MINUTES.get(
            priority,
            2880,
        )
    )

    return start + timedelta(
        minutes=minutes
    )
