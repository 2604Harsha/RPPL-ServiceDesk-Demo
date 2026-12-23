import re

from datetime import (
    datetime,
    timedelta,
    timezone,
)

from sqlalchemy import or_
from sqlalchemy.orm import Session

from models import (
    Department,
    SubDepartment,
    ServiceCatalog,
    TicketConfiguration,
    SLAPolicy,
    EscalationRule,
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

    "Critical": 240,     # 4 Hours

    "High": 480,         # 8 Hours

    "Medium": 2880,      # 2 Days

    "Low": 7200,         # 5 Days

}


# ============================================================
# TERMINAL TICKET STATUSES
# ============================================================

TERMINAL_TICKET_STATUSES = {
    "resolved",
    "closed",
    "archived",
    "rejected",
    "cancelled",
    "canceled",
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

    if code in {
        "IT",
        "HR",
        "SAP",
    }:

        return code

    return normalize_department(
        department.name
    )


# ============================================================
# RESOLVE SAP MODULE CODE
# ============================================================

def resolve_module_code(module):

    if not module:
        return ""

    recognized = {

        code

        for code in (

            normalize_sap_module(
                getattr(
                    module,
                    "name",
                    None,
                )
            ),

            normalize_sap_module(
                getattr(
                    module,
                    "sub_department_id",
                    None,
                )
            ),
        )

        if code
    }

    return (
        next(iter(recognized))

        if len(recognized) == 1

        else ""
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

        if (
            not key
            or key == "UNCLASSIFIED"
        ):

            continue

        if key not in services:

            services[key] = name

    return list(
        services.values()
    )


# ============================================================
# ACTIVE SERVICE CATALOG QUERY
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
# GET SERVICE CATALOG BY DEPARTMENT AND MODULE
# ============================================================

def get_catalog_services(
    db: Session,
    department_id: int,
    sub_department_id: int | None = None,
):

    department = db.get(
        Department,
        department_id,
    )

    if (
        not department
        or not department.is_active
    ):

        return []

    department_code = resolve_department_code(
        department
    )

    sap_module = None

    # ========================================================
    # SAP MODULE VALIDATION
    # ========================================================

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

    elif sub_department_id is not None:

        return []

    # ========================================================
    # EXISTING DEPARTMENT DEFAULT SERVICES
    # ========================================================

    default_services = get_department_services(
        department_code,
        sap_module,
    )

    # ========================================================
    # ADMIN SERVICE CATALOG RECORDS
    # ========================================================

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

    services = {}

    # Add existing default services.

    for service_name in default_services:

        name = str(
            service_name or ""
        ).strip()

        key = normalize(name)

        if (
            not key
            or key == "UNCLASSIFIED"
        ):

            continue

        services[key] = name

    # Apply admin-created service catalog records.
    # Inactive records remove matching default services.

    for record in records:

        name = str(
            record.service_name or ""
        ).strip()

        key = normalize(name)

        if (
            not key
            or key == "UNCLASSIFIED"
        ):

            continue

        if record.is_active:

            services[key] = name

        else:

            services.pop(
                key,
                None,
            )

    return list(
        services.values()
    )


# ============================================================
# GET COMPLETE DEPARTMENT CATALOG
# ============================================================

def get_department_catalog(
    db: Session,
    department_id: int,
):

    department = db.get(
        Department,
        department_id,
    )

    if (
        not department
        or not department.is_active
    ):

        return []

    department_code = resolve_department_code(
        department
    )

    services = []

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
# GET ALL SERVICES FROM ALL DEPARTMENTS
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
# GET SINGLE ACTIVE CATALOG SERVICE
# ============================================================

def get_catalog_service(
    db: Session,
    department_id: int | None,
    sub_department_id: int | None,
    category: str | None,
):

    if not department_id or not category:
        return None

    key = normalize(category)

    if (
        not key
        or key == "UNCLASSIFIED"
    ):

        return None

    available = get_catalog_services(

        db,

        department_id,

        sub_department_id,
    )

    available_keys = {
        normalize(name)

        for name in available
    }

    if key not in available_keys:

        return None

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

    matches = [

        record

        for record in records

        if normalize(record.service_name) == key
    ]

    if (
        not matches
        or not matches[-1].is_active
    ):

        return None

    return matches[-1]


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

    category_key = normalize(category)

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
# NORMALIZE CATEGORY SELECTION
# ============================================================

def canonical_category(
    categories,
    category,
):
    """
    Return the exact active catalog name
    for the normalized category selection.
    """

    key = normalize(category)

    if (
        not key
        or key == "UNCLASSIFIED"
    ):

        return None

    return next(

        (
            name

            for name in categories or []

            if normalize(name) == key
        ),

        None,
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
# RESOLVE EMAIL SERVICE CATEGORY
# ============================================================

def resolve_email_service(
    db: Session,
    department,
    subject: str,
    body: str,
    legacy_category: str | None = None,
):

    if (
        not department
        or not department.is_active
    ):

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

    # ========================================================
    # SAP EMAIL CLASSIFICATION
    # ========================================================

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

                candidates.append(
                    (
                        service_name,
                        module.id,
                    )
                )

    # ========================================================
    # IT / HR EMAIL CLASSIFICATION
    # ========================================================

    else:

        services = get_catalog_services(

            db=db,

            department_id=department.id,

            sub_department_id=None,
        )

        for service_name in services:

            candidates.append(
                (
                    service_name,
                    None,
                )
            )

    matches = {}

    for service_name, module_id in candidates:

        name = normalize(service_name)

        if (
            not name
            or name == "UNCLASSIFIED"
        ):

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
                name,
                module_id,
            ] = (
                service_name,
                module_id,
            )

    # Avoid classifying ambiguous emails
    # to the wrong SAP module.

    if len(matches) != 1:

        return "Unclassified", None

    return next(
        iter(matches.values())
    )


# ============================================================
# GET APPLICABLE SLA POLICY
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

    # ========================================================
    # PRIORITY 1 - SERVICE-SPECIFIC SLA
    # ========================================================

    if service:

        scopes.append(
            (
                service.department_id,

                service.sub_department_id,

                service.id,
            )
        )

    # ========================================================
    # PRIORITY 2 - SAP MODULE-SPECIFIC SLA
    # ========================================================

    if department_id and sub_department_id:

        scopes.append(
            (
                department_id,

                sub_department_id,

                None,
            )
        )

    # ========================================================
    # PRIORITY 3 - DEPARTMENT-SPECIFIC SLA
    # ========================================================

    if department_id:

        scopes.append(
            (
                department_id,

                None,

                None,
            )
        )

    # ========================================================
    # PRIORITY 4 - GLOBAL SLA
    # ========================================================

    scopes.append(
        (
            None,
            None,
            None,
        )
    )

    # ========================================================
    # SELECT FIRST MATCHING ACTIVE SLA POLICY
    # ========================================================

    for dept_id, module_id, service_id in scopes:

        policy = (

            db.query(SLAPolicy)

            .filter(

                SLAPolicy.is_active.is_(True),

                SLAPolicy.priority == priority,

                SLAPolicy.department_id == dept_id,

                SLAPolicy.sub_department_id == module_id,

                SLAPolicy.service_id == service_id,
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

    start = (
        start
        or datetime.now(timezone.utc)
    )

    policy = get_applicable_sla(

        db=db,

        priority=priority,

        department_id=department_id,

        sub_department_id=sub_department_id,

        category=category,
    )

    # Admin-configured policy takes precedence.
    # Default SLA is used only when no policy exists.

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


# ============================================================
# NORMALIZE ESCALATION TEXT
# ============================================================

def escalation_text(value):

    return str(
        value or ""
    ).strip().lower()


# ============================================================
# NORMALIZE SLA TIMESTAMPS
# ============================================================

def escalation_datetime(value):

    if value is None:
        return None

    if value.tzinfo is None:

        return value.replace(
            tzinfo=timezone.utc
        )

    return value.astimezone(
        timezone.utc
    )


# ============================================================
# GET MANAGER ESCALATION RULES
# ============================================================

def get_manager_escalation_rules(
    db: Session,
    department_id: int,
):

    if not department_id:

        return []

    return (

        db.query(EscalationRule)

        .filter(

            EscalationRule.is_active.is_(True),

            or_(

                EscalationRule.department_id.is_(None),

                EscalationRule.department_id
                == department_id,
            ),
        )

        .order_by(

            EscalationRule.escalation_level.desc(),

            EscalationRule.id.desc(),
        )

        .all()
    )


# ============================================================
# CALCULATE TICKET SLA PROGRESS
# ============================================================

def calculate_ticket_sla_progress(
    ticket,
    current_time=None,
):

    now = escalation_datetime(

        current_time

        or datetime.now(timezone.utc)
    )

    # For legacy tickets with no SLA start,
    # use the creation timestamp.

    created = escalation_datetime(

        getattr(
            ticket,
            "sla_started_at",
            None,
        )

        or ticket.created_at
    )

    deadline = escalation_datetime(
        ticket.sla_deadline
    )

    if deadline is None:

        return None

    percentage = None

    if created is not None:

        duration = (
            deadline - created
        ).total_seconds()

        if duration > 0:

            elapsed = max(

                0,

                (
                    now - created
                ).total_seconds(),
            )

            percentage = (
                elapsed
                / duration
                * 100
            )

    overdue_minutes = max(

        0,

        int(
            (
                now - deadline
            ).total_seconds() // 60
        ),
    )

    return {

        "created_at": created,

        "sla_deadline": deadline,

        "sla_percentage": percentage,

        "sla_breached": (
            now >= deadline
        ),

        "overdue_minutes": overdue_minutes,
    }


# ============================================================
# CHECK ESCALATION RULE APPLICABILITY
# ============================================================

def escalation_rule_matches_ticket(
    rule,
    ticket,
):

    return (

        rule.is_active

        and (

            rule.department_id is None

            or rule.department_id
            == ticket.department_id
        )

        and (

            rule.sub_department_id is None

            or rule.sub_department_id
            == ticket.sub_department_id
        )

        and (

            rule.priority is None

            or escalation_text(rule.priority)
            == escalation_text(ticket.priority)
        )
    )


# ============================================================
# EVALUATE ESCALATION TRIGGER
# ============================================================

def evaluate_escalation_rule(
    rule,
    progress,
):

    if progress is None:

        return None

    trigger = escalation_text(
        rule.trigger_type
    )

    deadline = progress[
        "sla_deadline"
    ]

    created = progress[
        "created_at"
    ]

    # ========================================================
    # SLA BREACH TRIGGER
    # ========================================================

    if (

        trigger == "sla_breach"

        and progress["sla_breached"]
    ):

        return {

            "escalation_reason": "SLA Breached",

            "escalated_at": deadline,
        }

    # ========================================================
    # SLA PERCENTAGE TRIGGER
    # ========================================================

    if trigger == "sla_percentage":

        threshold = rule.trigger_percentage

        percentage = progress[
            "sla_percentage"
        ]

        if (

            threshold is not None

            and 1 <= threshold <= 100

            and percentage is not None

            and percentage >= threshold
        ):

            escalated_at = (

                created

                + (
                    deadline - created
                ) * (
                    threshold / 100
                )
            )

            return {

                "escalation_reason": (
                    f"SLA {threshold}% Consumed"
                ),

                "escalated_at": escalated_at,
            }

    return None


# ============================================================
# ESCALATION RULE SPECIFICITY
# ============================================================

def escalation_rule_rank(rule):

    return (

        rule.escalation_level or 0,

        rule.sub_department_id is not None,

        rule.department_id is not None,

        rule.priority is not None,

        rule.id,
    )


# ============================================================
# SELECT EFFECTIVE ESCALATION RULES
# ============================================================

def effective_escalation_rules(
    ticket,
    rules,
):
    """
    Select one effective rule per escalation level.

    Preference:
    1. SAP module-specific.
    2. Department-specific.
    3. Priority-specific.
    4. Global.

    The latest ID breaks an exact-scope tie.
    """

    selected = {}

    for rule in rules:

        if escalation_rule_matches_ticket(
            rule,
            ticket,
        ):

            previous = selected.get(
                rule.escalation_level
            )

            if (

                previous is None

                or escalation_rule_rank(rule)
                > escalation_rule_rank(previous)
            ):

                selected[
                    rule.escalation_level
                ] = rule

    return [

        selected[level]

        for level in sorted(selected)
    ]


# ============================================================
# RESTART SLA FOR GENUINELY REOPENED TICKETS
# ============================================================

def restart_ticket_sla(
    db,
    ticket,
    start=None,
):

    start = escalation_datetime(

        start

        or datetime.now(timezone.utc)
    )

    ticket.sla_started_at = start

    ticket.sla_deadline = calculate_catalog_deadline(

        db,

        ticket.priority,

        ticket.department_id,

        ticket.sub_department_id,

        ticket.category,

        start,
    )

    # Existing escalation delivery records remain.
    # The new cycle start allows valid new escalations.


# ============================================================
# GET CURRENT TICKET ESCALATION
# ============================================================

def get_ticket_escalation(
    ticket,
    rules,
    current_time=None,
    recipient_roles=None,
):

    # Do not show completed tickets
    # as currently escalated.

    if escalation_text(ticket.status) in (
        TERMINAL_TICKET_STATUSES
    ):

        return None

    progress = calculate_ticket_sla_progress(

        ticket,

        current_time,
    )

    if progress is None:

        return None

    matches = []

    # ========================================================
    # CHECK ALL EFFECTIVE ESCALATION LEVELS
    # ========================================================

    for rule in effective_escalation_rules(
        ticket,
        rules,
    ):

        # Optional recipient filtering
        # for role-based dashboards.

        if (

            recipient_roles is not None

            and rule.escalate_to_role
            not in recipient_roles
        ):

            continue

        result = evaluate_escalation_rule(

            rule,

            progress,
        )

        if result is not None:

            matches.append(
                (
                    rule,
                    result,
                )
            )

    if not matches:

        return None

    # Display highest applicable escalation level.

    rule, result = max(

        matches,

        key=lambda item: escalation_rule_rank(
            item[0]
        ),
    )

    percentage = progress[
        "sla_percentage"
    ]

    return {

        "is_escalated": True,

        "escalation_rule_id": rule.id,

        "escalation_rule_name":
            rule.rule_name,

        "escalation_type": "Automatic",

        "escalation_level": (
            f"L{rule.escalation_level}"
        ),

        "escalate_to_role":
            rule.escalate_to_role,

        "trigger_type":
            rule.trigger_type,

        "trigger_percentage":
            rule.trigger_percentage,

        **result,

        "sla_deadline":
            progress["sla_deadline"],

        "sla_breached":
            progress["sla_breached"],

        "sla_percentage": (

            round(
                percentage,
                2,
            )

            if percentage is not None

            else None
        ),

        "overdue_minutes":
            progress["overdue_minutes"],

        "email_notification":
            rule.email_notification,

        "in_app_notification":
            rule.in_app_notification,
    }


# ============================================================
# EMPTY MANAGER ESCALATION RESPONSE
# ============================================================

def empty_manager_escalation():

    return {

        "escalated": 0,

        "escalated_tickets": [],

        "escalation_summary": {

            "total": 0,

            "sla_breached": 0,

            "critical": 0,

            "high": 0,

            "medium": 0,

            "low": 0,
        },
    }


# ============================================================
# GET MANAGER ESCALATION DASHBOARD DATA
# ============================================================

def get_manager_escalation_data(
    db: Session,
    user,
    tickets,
    serializer,
):

    response = empty_manager_escalation()

    # ========================================================
    # VALIDATE MANAGER ROLE
    # ========================================================

    if (

        escalation_text(user.role) != "manager"

        or not user.is_active

        or not user.department_id
    ):

        return response

    now = datetime.now(
        timezone.utc
    )

    rules = get_manager_escalation_rules(

        db,

        user.department_id,
    )

    rows = response[
        "escalated_tickets"
    ]

    seen = set()

    # ========================================================
    # PROCESS DEPARTMENT TICKETS
    # ========================================================

    for ticket in tickets:

        if (

            ticket.department_id
            != user.department_id

            or ticket.id in seen
        ):

            continue

        # ====================================================
        # SAP MODULE ACCESS VALIDATION
        # ====================================================

        if (

            user.sub_department_id is not None

            and ticket.sub_department_id
            != user.sub_department_id
        ):

            continue

        # ====================================================
        # MANAGER ESCALATION LEVELS
        # ====================================================

        escalation = get_ticket_escalation(

            ticket,

            rules,

            now,

            {
                "manager",
                "admin_manager",
            },
        )

        if escalation is None:

            continue

        seen.add(
            ticket.id
        )

        # ====================================================
        # SERIALIZE ESCALATED TICKET
        # ====================================================

        data = dict(
            serializer(
                db,
                ticket,
            )
        )

        agent = (

            data.get("agent_name")

            or data.get("assigned_to_name")

            or "Unassigned"
        )

        data.update({

            "id": ticket.id,

            "ticket_number":
                ticket.ticket_number,

            "subject":
                ticket.subject,

            "requester_name":
                ticket.requester_name,

            "department_id":
                ticket.department_id,

            "sub_department_id":
                ticket.sub_department_id,

            "assigned_to":
                ticket.assigned_to,

            "assigned_to_name":
                agent,

            "agent_name":
                agent,

            "priority":
                ticket.priority,

            "status":
                ticket.status,

            "category":
                ticket.category,
        })

        data.update(
            escalation
        )

        rows.append(data)

    # ========================================================
    # PRIORITY ORDER
    # ========================================================

    priority_order = {

        "critical": 0,

        "high": 1,

        "medium": 2,

        "low": 3,
    }

    # Breached tickets first.
    # Then priority and SLA deadline.

    rows.sort(

        key=lambda item: (

            not item["sla_breached"],

            priority_order.get(
                escalation_text(item["priority"]),
                4,
            ),

            item["sla_deadline"],

            item["id"],
        )
    )

    # ========================================================
    # CALCULATE ESCALATION SUMMARY COUNTERS
    # ========================================================

    summary = response[
        "escalation_summary"
    ]

    response["escalated"] = len(rows)

    summary["total"] = len(rows)

    for item in rows:

        priority = escalation_text(
            item["priority"]
        )

        if priority in priority_order:

            summary[priority] += 1

        if item["sla_breached"]:

            summary["sla_breached"] += 1

    return response