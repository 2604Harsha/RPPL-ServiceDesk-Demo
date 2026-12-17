
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    JSON,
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

    name = Column(
        String(100),
        unique=True,
        nullable=False
    )

    code = Column(
        String(20),
        unique=True,
        nullable=False
    )

    email = Column(
        String(255),
        unique=True,
        nullable=False
    )

    is_active = Column(Boolean, default=True)


# ============================================================
# SUB-DEPARTMENT
# ============================================================

class SubDepartment(Base):
    __tablename__ = "sub_departments"

    id = Column(Integer, primary_key=True)

    sub_department_id = Column(
        String(50),
        unique=True,
        nullable=False
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False,
        index=True
    )

    name = Column(
        String(100),
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
    )

    __table_args__ = (
        UniqueConstraint(
            "department_id",
            "name",
            name="uq_sub_department_name"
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
        nullable=False
    )

    full_name = Column(
        String(150),
        nullable=False
    )

    email = Column(
        String(255),
        unique=True,
        nullable=False
    )

    password_hash = Column(
        String(255),
        nullable=True
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True
    )

    # SAP MODULE / SUB-DEPARTMENT

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True
    )

    designation = Column(String(100))

    role = Column(
        String(50),
        default="agent"
    )

    is_active = Column(
        Boolean,
        default=False
    )

    token_version = Column(
        Integer,
        default=0
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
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
        nullable=False
    )

    requester_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    requester_name = Column(String(150))

    requester_email = Column(
        String(255),
        nullable=False
    )

    employee_id = Column(String(50))

    employee_department = Column(
        String(100)
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True
    )

    # SAP MODULE / SUB-DEPARTMENT

    sub_department_id = Column(
        Integer,
        ForeignKey("sub_departments.id"),
        nullable=True,
        index=True
    )

    subject = Column(
        String(500),
        nullable=False
    )

    description = Column(
        Text,
        nullable=False
    )

    category = Column(
        String(100),
        default="Unclassified"
    )

    subcategory = Column(String(100))

    ticket_type = Column(
        String(50),
        default="Service Request"
    )

    source = Column(
        String(30),
        default="Email"
    )

    impact = Column(
        String(20),
        default="Medium"
    )

    urgency = Column(
        String(20),
        default="Medium"
    )

    priority = Column(
        String(20),
        default="Medium"
    )

    status = Column(
        String(50),
        default="New"
    )

    assigned_to = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    project_name = Column(String(150))

    site_location = Column(String(150))

    # IT-SPECIFIC FIELDS

    asset_id = Column(String(100))

    device_type = Column(String(100))

    operating_system = Column(String(100))

    # HR-SPECIFIC FIELDS

    payroll_month = Column(String(20))

    from_date = Column(String(20))

    to_date = Column(String(20))

    confidential = Column(
        Boolean,
        default=False
    )

    resolution_notes = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
    )

    updated_at = Column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now
    )

    resolved_at = Column(
        DateTime(timezone=True)
    )

    closed_at = Column(
        DateTime(timezone=True)
    )

    sla_deadline = Column(
        DateTime(timezone=True)
    )


# ============================================================
# EMAIL MESSAGE
# ============================================================

class EmailMessage(Base):
    __tablename__ = "email_messages"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id")
    )

    message_id = Column(
        String(500),
        unique=True,
        nullable=False
    )

    sender = Column(String(255))

    recipients = Column(Text)

    cc = Column(Text)

    subject = Column(String(500))

    body = Column(Text)

    received_at = Column(
        DateTime(timezone=True),
        default=utc_now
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
        nullable=True
    )

    recipient = Column(
        String(255),
        nullable=False
    )

    subject = Column(
        String(500),
        nullable=False
    )

    body = Column(
        Text,
        nullable=False
    )

    status = Column(
        String(30),
        default="Pending"
    )

    attempts = Column(
        Integer,
        default=0
    )

    error_message = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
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
        ForeignKey("tickets.id")
    )

    changed_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    old_status = Column(String(50))

    new_status = Column(String(50))

    remarks = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
    )


# ============================================================
# FEEDBACK TOKEN
# ============================================================

class FeedbackToken(Base):
    __tablename__ = "feedback_tokens"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id")
    )

    token_hash = Column(
        String(64),
        unique=True,
        nullable=False
    )

    expires_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    used = Column(
        Boolean,
        default=False
    )


# ============================================================
# FEEDBACK
# ============================================================

class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id")
    )

    rating = Column(
        Integer,
        nullable=False
    )

    issue_resolved = Column(
        Boolean,
        nullable=False
    )

    comments = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
    )


# ============================================================
# PASSWORD TOKEN
# ============================================================

class PasswordToken(Base):
    __tablename__ = "password_tokens"

    id = Column(Integer, primary_key=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id")
    )

    token_hash = Column(
        String(64),
        unique=True,
        nullable=False
    )

    purpose = Column(
        String(30),
        nullable=False
    )

    expires_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    used = Column(
        Boolean,
        default=False
    )


# ============================================================
# ORGANIZATION ROLE
# ============================================================

class OrganizationRole(Base):
    __tablename__ = "organization_roles"

    id = Column(Integer, primary_key=True)

    role_id = Column(
        String(50),
        unique=True,
        nullable=False
    )

    name = Column(
        String(100),
        unique=True,
        nullable=False
    )

    permission_ids = Column(
        JSON,
        nullable=False,
        default=list
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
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
        nullable=False
    )

    name = Column(
        String(150),
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True
    )


# ============================================================
# DEPARTMENT ORGANIZATION
# ============================================================

class DepartmentOrganization(Base):
    __tablename__ = "department_organization"

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        primary_key=True
    )

    dept_id = Column(
        String(50),
        unique=True,
        nullable=False
    )


# ============================================================
# DEPARTMENT ROLE
# ============================================================

class DepartmentRole(Base):
    __tablename__ = "department_roles"

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        primary_key=True
    )

    role_id = Column(
        Integer,
        ForeignKey("organization_roles.id"),
        primary_key=True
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
        nullable=False
    )

    name = Column(
        String(150),
        unique=True,
        nullable=False
    )

    location = Column(
        String(255),
        nullable=False
    )

    site_type = Column(
        String(50),
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utc_now
    )
