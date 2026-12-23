from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    LargeBinary,
    Float,
    Integer,
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    JSON,
    Index,
    CheckConstraint,
    func,
)

from database import Base


def utc_now():
    return datetime.now(timezone.utc)


# ============================================================
# DEPARTMENT
# ============================================================

class Department(Base):

    __tablename__ = "departments"

    id = Column(Integer, primary_key=True)

    name = Column(String(100), unique=True, nullable=False)

    code = Column(String(20), unique=True, nullable=False)

    email = Column(String(255), unique=True, nullable=False)

    is_active = Column(Boolean, default=True)


# ============================================================
# SUB DEPARTMENT
# ============================================================

class SubDepartment(Base):

    __tablename__ = "sub_departments"

    id = Column(Integer, primary_key=True)

    sub_department_id = Column(
        String(50),
        unique=True,
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False,
        index=True,
    )

    name = Column(String(100), nullable=False)

    is_active = Column(
        Boolean,
        default=True,
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )

    __table_args__ = (
        UniqueConstraint(
            "department_id",
            "name",
            name="uq_sub_department_name",
        ),
    )


# ============================================================
# USER
# ============================================================

class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True)

    employee_id = Column(
        String(50),
        unique=True,
        nullable=False,
    )

    full_name = Column(
        String(150),
        nullable=False,
    )

    email = Column(
        String(255),
        unique=True,
        nullable=False,
    )

    password_hash = Column(
        String(255),
        nullable=True,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True,
    )

    designation = Column(String(100))

    # Optional employee profile information
    mobile_number = Column(String(30), nullable=True)
    project_name = Column(String(150), nullable=True)
    site_location = Column(String(150), nullable=True)
    reporting_manager = Column(String(150), nullable=True)
    employment_type = Column(String(50), nullable=True)

    role = Column(
        String(50),
        default="agent",
    )

    is_active = Column(Boolean, default=False)

    token_version = Column(Integer, default=0)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# TICKET
# ============================================================

class Ticket(Base):

    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True)

    ticket_number = Column(
        String(60),
        unique=True,
        nullable=False,
    )

    requester_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
    )

    requester_name = Column(String(150))

    requester_email = Column(
        String(255),
        nullable=False,
    )

    employee_id = Column(String(50))

    employee_department = Column(String(100))

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True,
    )

    subject = Column(
        String(500),
        nullable=False,
    )

    description = Column(
        Text,
        nullable=False,
    )

    category = Column(
        String(100),
        default="Unclassified",
    )

    subcategory = Column(String(100))

    ticket_type = Column(
        String(50),
        default="Service Request",
    )

    source = Column(
        String(30),
        default="Email",
    )

    impact = Column(
        String(20),
        default="Medium",
    )

    urgency = Column(
        String(20),
        default="Medium",
    )

    priority = Column(
        String(20),
        default="Medium",
    )

    status = Column(
        String(50),
        default="New",
    )

    assigned_to = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
    )

    # PROJECT DETAILS

    project_name = Column(String(150))

    site_location = Column(String(150))

    # IT DETAILS

    asset_id = Column(String(100))

    device_type = Column(String(100))

    operating_system = Column(String(100))

    # HR DETAILS

    payroll_month = Column(String(20))

    from_date = Column(String(20))

    to_date = Column(String(20))

    confidential = Column(Boolean, default=False)

    # RESOLUTION DETAILS

    resolution_notes = Column(Text)

    # TIMESTAMPS

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
    )

    resolved_at = Column(
        DateTime(timezone=True)
    )

    closed_at = Column(
        DateTime(timezone=True)
    )

    # ========================================================
    # SLA CONFIGURATION
    # ========================================================

    sla_started_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    sla_deadline = Column(DateTime(timezone=True))
    sla_clock_policy = Column(JSON, nullable=True)
    sla_clock_elapsed_seconds = Column(Float, nullable=True)
    sla_clock_updated_at = Column(DateTime(timezone=True), nullable=True)
    sla_clock_running = Column(Boolean, nullable=True)
    sla_first_response_at = Column(DateTime(timezone=True), nullable=True)
    sla_response_elapsed_seconds = Column(Float, nullable=True)


# ============================================================
# EMAIL MESSAGE
# ============================================================

class EmailMessage(Base):

    __tablename__ = "email_messages"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
    )

    message_id = Column(
        String(500),
        unique=True,
        nullable=False,
    )

    sender = Column(String(255))

    recipients = Column(Text)

    cc = Column(Text)

    subject = Column(String(500))

    body = Column(Text)

    received_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# EMAIL OUTBOX
# ============================================================

class EmailOutbox(Base):

    __tablename__ = "email_outbox"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
        nullable=True,
    )

    recipient = Column(
        String(255),
        nullable=False,
    )

    subject = Column(
        String(500),
        nullable=False,
    )

    body = Column(
        Text,
        nullable=False,
    )

    status = Column(
        String(30),
        default="Pending",
    )

    attempts = Column(
        Integer,
        default=0,
    )

    error_message = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )

    sent_at = Column(
        DateTime(timezone=True)
    )


# ============================================================
# TICKET HISTORY
# ============================================================

class TicketHistory(Base):

    __tablename__ = "ticket_history"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
    )

    changed_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
    )

    old_status = Column(String(50))

    new_status = Column(String(50))

    remarks = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# FEEDBACK TOKEN
# ============================================================

class FeedbackToken(Base):

    __tablename__ = "feedback_tokens"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
    )

    token_hash = Column(
        String(64),
        unique=True,
        nullable=False,
    )

    expires_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    used = Column(Boolean, default=False)


# ============================================================
# FEEDBACK
# ============================================================

class Feedback(Base):

    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
    )

    rating = Column(
        Integer,
        nullable=False,
    )

    issue_resolved = Column(
        Boolean,
        nullable=False,
    )

    comments = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# PASSWORD TOKEN
# ============================================================

class PasswordToken(Base):

    __tablename__ = "password_tokens"

    id = Column(Integer, primary_key=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
    )

    token_hash = Column(
        String(64),
        unique=True,
        nullable=False,
    )

    purpose = Column(
        String(30),
        nullable=False,
    )

    expires_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    used = Column(Boolean, default=False)


# ============================================================
# ORGANIZATION ROLE
# ============================================================

class OrganizationRole(Base):

    __tablename__ = "organization_roles"

    id = Column(Integer, primary_key=True)

    role_id = Column(
        String(50),
        unique=True,
        nullable=False,
    )

    name = Column(
        String(100),
        unique=True,
        nullable=False,
    )

    permission_ids = Column(
        JSON,
        nullable=False,
        default=list,
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# ORGANIZATION PERMISSION
# ============================================================

class OrganizationPermission(Base):

    __tablename__ = "organization_permissions"

    id = Column(Integer, primary_key=True)

    code = Column(
        String(100),
        unique=True,
        nullable=False,
    )

    name = Column(
        String(150),
        nullable=False,
    )

    is_active = Column(
        Boolean,
        default=True,
    )


# ============================================================
# DEPARTMENT ORGANIZATION
# ============================================================

class DepartmentOrganization(Base):

    __tablename__ = "department_organization"

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        primary_key=True,
    )

    dept_id = Column(
        String(50),
        unique=True,
        nullable=False,
    )


# ============================================================
# DEPARTMENT ROLE
# ============================================================

class DepartmentRole(Base):

    __tablename__ = "department_roles"

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        primary_key=True,
    )

    role_id = Column(
        Integer,
        ForeignKey("organization_roles.id"),
        primary_key=True,
    )


# ============================================================
# SITE MANAGEMENT
# ============================================================

class Site(Base):

    __tablename__ = "organization_sites"

    id = Column(Integer, primary_key=True)

    site_id = Column(
        String(50),
        unique=True,
        nullable=False,
    )

    name = Column(
        String(150),
        unique=True,
        nullable=False,
    )

    location = Column(
        String(255),
        nullable=False,
    )

    site_type = Column(
        String(50),
        nullable=False,
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now,
    )


# ============================================================
# SERVICE CATALOG
# ============================================================

class ServiceCatalog(Base):

    __tablename__ = "service_catalog"

    id = Column(Integer, primary_key=True)

    service_code = Column(
        String(50),
        nullable=False,
        unique=True,
    )

    service_name = Column(
        String(100),
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False,
        index=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True,
    )

    description = Column(Text)

    default_priority = Column(
        String(20),
        nullable=False,
        default="Medium",
    )

    default_agent_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


Index(
    "uq_service_catalog_scope_name",
    ServiceCatalog.department_id,
    func.coalesce(
        ServiceCatalog.sub_department_id,
        0,
    ),
    func.lower(ServiceCatalog.service_name),
    unique=True,
)


# ============================================================
# TICKET CONFIGURATION
# ============================================================

class TicketConfiguration(Base):

    __tablename__ = "ticket_configurations"

    id = Column(Integer, primary_key=True)

    config_key = Column(
        String(100),
        nullable=False,
        unique=True,
    )

    config_name = Column(
        String(150),
        nullable=False,
    )

    config_value = Column(
        JSON,
        nullable=False,
    )

    description = Column(Text)

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


# ============================================================
# SLA POLICY CONFIGURATION
# ============================================================

class SLAPolicy(Base):

    __tablename__ = "sla_policies"

    id = Column(Integer, primary_key=True)

    policy_name = Column(
        String(150),
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
        index=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True,
    )

    service_id = Column(
        Integer,
        ForeignKey("service_catalog.id"),
        nullable=True,
        index=True,
    )

    # Critical / High / Medium / Low

    priority = Column(
        String(20),
        nullable=False,
    )

    response_minutes = Column(
        Integer,
        nullable=False,
    )

    resolution_minutes = Column(
        Integer,
        nullable=False,
    )

    business_hours_only = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    pause_on_pending_user = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    pause_on_hold = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    breach_notification = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )

    __table_args__ = (
        CheckConstraint(
            "response_minutes > 0",
            name="ck_sla_positive_response",
        ),

        CheckConstraint(
            "resolution_minutes >= response_minutes",
            name="ck_sla_resolution_time",
        ),
    )


# Prevent duplicate active SLA policies
# for the same scope and priority.

Index(
    "uq_active_sla_scope_priority",

    func.coalesce(
        SLAPolicy.department_id,
        0,
    ),

    func.coalesce(
        SLAPolicy.sub_department_id,
        0,
    ),

    func.coalesce(
        SLAPolicy.service_id,
        0,
    ),

    SLAPolicy.priority,

    unique=True,

    postgresql_where=SLAPolicy.is_active.is_(True),

    sqlite_where=SLAPolicy.is_active.is_(True),
)


# ============================================================
# ESCALATION RULE
# ============================================================

class EscalationRule(Base):

    __tablename__ = "escalation_rules"

    id = Column(Integer, primary_key=True)

    rule_name = Column(
        String(150),
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
        index=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
    )

    # NULL means all priorities.

    priority = Column(
        String(20),
        nullable=True,
    )

    # Level 1 / Level 2 / Level 3

    escalation_level = Column(
        Integer,
        nullable=False,
    )

    # SLA_PERCENTAGE / SLA_BREACH

    trigger_type = Column(
        String(30),
        nullable=False,
        default="SLA_PERCENTAGE",
    )

    # 50% / 75% / 100%

    trigger_percentage = Column(
        Integer,
        nullable=True,
    )

    trigger_minutes = Column(Integer, nullable=True)

    # agent / manager / admin / admin_manager

    escalate_to_role = Column(
        String(30),
        nullable=False,
    )

    email_notification = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    in_app_notification = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


# ============================================================
# KNOWLEDGE BASE
# ============================================================

class KnowledgeArticle(Base):

    __tablename__ = "knowledge_articles"

    id = Column(Integer, primary_key=True)

    article_code = Column(
        String(50),
        nullable=False,
        unique=True,
    )

    title = Column(
        String(250),
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
        index=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
    )

    category = Column(
        String(150),
        nullable=True,
    )

    content = Column(
        Text,
        nullable=False,
    )

    visibility = Column(
        String(30),
        nullable=False,
        default="All",
    )

    status = Column(
        String(30),
        nullable=False,
        default="Draft",
    )

    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    views = Column(
        Integer,
        nullable=False,
        default=0,
    )

    published_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


# ============================================================
# ANNOUNCEMENTS
# ============================================================

class Announcement(Base):

    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True)

    announcement_code = Column(
        String(50),
        nullable=False,
        unique=True,
    )

    title = Column(
        String(250),
        nullable=False,
    )

    description = Column(
        Text,
        nullable=False,
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True,
        index=True,
    )

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
    )

    target_audience = Column(
        String(30),
        nullable=False,
        default="All",
    )

    announcement_type = Column(
        String(30),
        nullable=False,
        default="Information",
    )

    start_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    end_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    email_notification = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    in_app_notification = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    status = Column(
        String(30),
        nullable=False,
        default="Draft",
    )

    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )

    __table_args__ = (
        CheckConstraint(
            "end_at > start_at",
            name="ck_announcement_date_range",
        ),
    )


# ============================================================
# NOTIFICATIONS
# ============================================================

class Notification(Base):

    __tablename__ = "notifications"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    ticket_id = Column(
        Integer,
        ForeignKey(
            "tickets.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    actor_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    event_history_id = Column(
        Integer,
        nullable=True,
        index=True,
    )

    notification_type = Column(
        String(50),
        nullable=False,
    )

    title = Column(
        String(255),
        nullable=False,
    )

    message = Column(
        Text,
        nullable=False,
    )

    is_read = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    is_cleared = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    read_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    __table_args__ = (

        Index(
            "ix_notifications_user_visibility",
            "user_id",
            "is_cleared",
            "is_read",
        ),

        UniqueConstraint(
            "user_id",
            "ticket_id",
            "notification_type",
            "event_history_id",
            name="uq_notification_event_recipient",
        ),
    )


# ============================================================
# TICKET ATTACHMENTS
# ============================================================

class TicketAttachment(Base):

    __tablename__ = "ticket_attachments"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey(
            "tickets.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    filename = Column(
        String(255),
        nullable=False,
    )

    content_type = Column(
        String(150),
        nullable=False,
        default="application/octet-stream",
    )

    size_bytes = Column(
        Integer,
        nullable=False,
    )

    content = Column(
        LargeBinary,
        nullable=False,
    )

    uploaded_by = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    source = Column(
        String(20),
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    __table_args__ = (
        CheckConstraint(
            "size_bytes > 0",
            name="ck_ticket_attachment_positive_size",
        ),
    )

# ============================================================
# ESCALATION DELIVERY HISTORY - NEW MODEL
# ============================================================

class EscalationDelivery(Base):

    __tablename__ = "escalation_deliveries"

    id = Column(
        Integer,
        primary_key=True,
    )

    ticket_id = Column(
        Integer,
        ForeignKey(
            "tickets.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    # Identifies the current SLA cycle.
    # Reopened tickets can have a new cycle.

    cycle_started_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    # Level 1 / Level 2 / Level 3

    escalation_level = Column(
        Integer,
        nullable=False,
    )

    rule_id = Column(
        Integer,
        ForeignKey(
            "escalation_rules.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    # Notification recipient

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    event_history_id = Column(
        Integer,
        ForeignKey(
            "ticket_history.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    # Notification channel tracking

    in_app_queued = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    email_queued = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    triggered_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    # ========================================================
    # PREVENT DUPLICATE ESCALATIONS
    # ========================================================

    __table_args__ = (

        UniqueConstraint(
            "ticket_id",
            "cycle_started_at",
            "escalation_level",
            "user_id",
            name="uq_escalation_cycle_level_recipient",
        ),

        CheckConstraint(
            "escalation_level BETWEEN 1 AND 3",
            name="ck_escalation_delivery_level",
        ),
    )
