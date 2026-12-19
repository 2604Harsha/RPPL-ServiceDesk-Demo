from datetime import datetime, timezone

from typing import (
    Any,
    Optional,
    Literal,
)

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ConfigDict,
    model_validator,
)


# ============================================================
# LOGIN
# ============================================================

class LoginRequest(BaseModel):

    username: str

    password: str

    workspace: Literal[
        "IT",
        "SAP",
        "ADMIN",
    ]

    sap_module: Optional[
        Literal["PS", "MM", "FI", "PM"]
    ] = None

    @model_validator(mode="after")
    def validate_workspace(self):

        if self.workspace == "SAP":

            if self.sap_module is None:

                raise ValueError(
                    "Please select a SAP module."
                )

        elif self.sap_module is not None:

            raise ValueError(
                "SAP module is not applicable "
                "to IT or Admin Login."
            )

        return self


# ============================================================
# USER CREATE
# ============================================================

class UserCreate(BaseModel):

    employee_id: str

    full_name: str

    email: EmailStr

    department_id: int = Field(gt=0)

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    designation: str

    role: Literal[
        "agent",
        "manager",
        "employee",
    ] = "agent"


# ============================================================
# FORGOT PASSWORD
# ============================================================

class ForgotPasswordRequest(BaseModel):

    username: str


# ============================================================
# RESET PASSWORD
# ============================================================

class ResetPasswordRequest(BaseModel):

    token: str

    password: str = Field(
        min_length=12,
        max_length=128,
    )


# ============================================================
# TICKET UPDATE
# ============================================================

class TicketUpdate(BaseModel):

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    category: Optional[str] = None

    subcategory: Optional[str] = None

    impact: Optional[
        Literal[
            "Low",
            "Medium",
            "High",
        ]
    ] = None

    urgency: Optional[
        Literal[
            "Low",
            "Medium",
            "High",
        ]
    ] = None

    status: Optional[
        Literal[
            "New",
            "Assigned",
            "In Progress",
            "Pending User",
            "On Hold",
            "Resolved",
            "Reopened",
        ]
    ] = None

    assigned_to: Optional[int] = None

    project_name: Optional[str] = None

    site_location: Optional[str] = None

    asset_id: Optional[str] = None

    device_type: Optional[str] = None

    operating_system: Optional[str] = None

    payroll_month: Optional[str] = None

    from_date: Optional[str] = None

    to_date: Optional[str] = None

    resolution_notes: Optional[str] = None


# ============================================================
# TICKET CREATE
# ============================================================

class TicketCreate(BaseModel):

    department_id: int

    sub_department_id: Optional[int] = None

    category: str = Field(
        min_length=1,
        max_length=100,
    )

    subject: str = Field(
        min_length=1,
        max_length=500,
    )

    description: str = Field(
        min_length=1,
        max_length=20000,
    )

    impact: Literal[
        "Low",
        "Medium",
        "High",
    ] = "Medium"

    urgency: Literal[
        "Low",
        "Medium",
        "High",
    ] = "Medium"


# ============================================================
# FEEDBACK
# ============================================================

class FeedbackRequest(BaseModel):

    token: str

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
# DEMO EMAIL
# ============================================================

class DemoEmailRequest(BaseModel):

    sender: EmailStr

    recipient: EmailStr

    subject: str

    body: str


# ============================================================
# ORGANIZATION MANAGEMENT
# ============================================================


# ============================================================
# ORGANIZATION BASE SCHEMA
# ============================================================

class OrganizationBaseSchema(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
    )


# ============================================================
# DEPARTMENTS
# ============================================================

class DepartmentCreate(OrganizationBaseSchema):

    dept_id: str = Field(
        min_length=1,
        max_length=50,
    )

    name: str = Field(
        min_length=1,
        max_length=100,
    )

    code: str = Field(
        min_length=1,
        max_length=20,
    )

    email: EmailStr

    role_ids: list[int] = Field(
        default_factory=list,
    )

    is_active: bool = True


class DepartmentUpdate(DepartmentCreate):

    pass


# ============================================================
# SUB-DEPARTMENTS
# ============================================================

class SubDepartmentCreate(OrganizationBaseSchema):

    sub_department_id: str = Field(
        min_length=1,
        max_length=50,
    )

    department_id: int = Field(
        gt=0,
    )

    name: str = Field(
        min_length=1,
        max_length=100,
    )

    is_active: bool = True


class SubDepartmentUpdate(SubDepartmentCreate):

    pass


# ============================================================
# SITE MANAGEMENT
# ============================================================

class SiteCreate(OrganizationBaseSchema):

    site_id: str = Field(
        min_length=1,
        max_length=50,
    )

    name: str = Field(
        min_length=1,
        max_length=150,
    )

    location: str = Field(
        min_length=1,
        max_length=255,
    )

    site_type: Literal[
        "Head Office",
        "Project Site",
        "Regional Office",
        "Branch Office",
        "Warehouse",
    ]

    is_active: bool = True


class SiteUpdate(SiteCreate):

    pass


# ============================================================
# ROLES AND PERMISSIONS
# ============================================================

class OrganizationRoleCreate(OrganizationBaseSchema):

    role_id: str = Field(
        min_length=1,
        max_length=50,
    )

    name: str = Field(
        min_length=1,
        max_length=100,
    )

    permission_ids: list[int] = Field(
        default_factory=list,
    )

    is_active: bool = True


class OrganizationRoleUpdate(OrganizationRoleCreate):

    pass


# ============================================================
# SERVICE MANAGEMENT SCHEMAS
# ============================================================


# ============================================================
# COMMON PRIORITY TYPE
# ============================================================

Priority = Literal[
    "Critical",
    "High",
    "Medium",
    "Low",
]


# ============================================================
# SERVICE MANAGEMENT BASE SCHEMA
# ============================================================

class CommonSchema(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
        str_strip_whitespace=True,
        extra="forbid",
    )


# ============================================================
# 1. SERVICE CATALOG
# ============================================================

class ServiceCatalogCreate(CommonSchema):

    service_name: str = Field(
        min_length=2,
        max_length=100,
    )

    department_id: int = Field(
        gt=0,
    )

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    description: Optional[str] = None

    default_priority: Priority = "Medium"

    default_agent_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    is_active: bool = True


class ServiceCatalogUpdate(ServiceCatalogCreate):

    pass


class ServiceCatalogResponse(ServiceCatalogCreate):

    id: int

    service_code: str

    created_at: datetime

    updated_at: datetime


# ============================================================
# 2. TICKET CONFIGURATION
# ============================================================

class TicketConfigurationCreate(CommonSchema):

    config_key: str = Field(
        min_length=2,
        max_length=100,
        pattern=r"^[a-z][a-z0-9_]*$",
    )

    config_name: str = Field(
        min_length=2,
        max_length=150,
    )

    config_value: Any

    description: Optional[str] = None

    is_active: bool = True


class TicketConfigurationUpdate(
    TicketConfigurationCreate
):

    pass


class TicketConfigurationResponse(
    TicketConfigurationCreate
):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# 3. SLA CONFIGURATION
# ============================================================

class SLAPolicyCreate(CommonSchema):

    policy_name: str = Field(
        min_length=2,
        max_length=150,
    )

    department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    service_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    priority: Priority

    response_minutes: int = Field(
        gt=0,
        le=525600,
    )

    resolution_minutes: int = Field(
        gt=0,
        le=525600,
    )

    business_hours_only: bool = False

    pause_on_pending_user: bool = True

    pause_on_hold: bool = False

    breach_notification: bool = True

    is_active: bool = True

    @model_validator(mode="after")
    def validate_sla_times(self):

        if (
            self.response_minutes
            > self.resolution_minutes
        ):

            raise ValueError(
                "Response time cannot exceed "
                "resolution time."
            )

        return self


class SLAPolicyUpdate(SLAPolicyCreate):

    pass


class SLAPolicyResponse(SLAPolicyCreate):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# 4. ESCALATION RULES
# ============================================================

class EscalationRuleCreate(CommonSchema):

    rule_name: str = Field(
        min_length=2,
        max_length=150,
    )

    department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    priority: Optional[Priority] = None

    escalation_level: int = Field(
        ge=1,
        le=3,
    )

    trigger_type: Literal[
        "SLA_PERCENTAGE",
        "SLA_BREACH",
    ] = "SLA_PERCENTAGE"

    trigger_percentage: Optional[int] = Field(
        default=None,
        ge=1,
        le=100,
    )

    escalate_to_role: Literal[
        "agent",
        "manager",
        "admin",
    ]

    email_notification: bool = True

    in_app_notification: bool = True

    is_active: bool = True

    @model_validator(mode="after")
    def validate_trigger(self):

        if (
            self.trigger_type == "SLA_PERCENTAGE"
            and self.trigger_percentage is None
        ):

            raise ValueError(
                "Trigger percentage is required."
            )

        if self.trigger_type == "SLA_BREACH":

            self.trigger_percentage = None

        if not (
            self.email_notification
            or self.in_app_notification
        ):

            raise ValueError(
                "Select at least one "
                "notification channel."
            )

        return self


class EscalationRuleUpdate(
    EscalationRuleCreate
):

    pass


class EscalationRuleResponse(
    EscalationRuleCreate
):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# 5. KNOWLEDGE BASE
# ============================================================

class KnowledgeArticleCreate(CommonSchema):

    title: str = Field(
        min_length=3,
        max_length=250,
    )

    department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    category: Optional[str] = Field(
        default=None,
        max_length=150,
    )

    content: str = Field(
        min_length=5,
    )

    visibility: Literal[
        "All",
        "Employees",
        "Agents",
        "Managers",
    ] = "All"

    status: Literal[
        "Draft",
        "Published",
        "Archived",
    ] = "Draft"


class KnowledgeArticleUpdate(
    KnowledgeArticleCreate
):

    pass


class KnowledgeArticleResponse(
    KnowledgeArticleCreate
):

    id: int

    article_code: str

    created_by: int

    views: int

    published_at: Optional[datetime] = None

    created_at: datetime

    updated_at: datetime


# ============================================================
# 6. ANNOUNCEMENTS
# ============================================================

class AnnouncementCreate(CommonSchema):

    title: str = Field(
        min_length=3,
        max_length=250,
    )

    description: str = Field(
        min_length=5,
    )

    department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    target_audience: Literal[
        "All",
        "Employees",
        "Agents",
        "Managers",
    ] = "All"

    announcement_type: Literal[
        "Information",
        "Warning",
        "Maintenance",
        "Critical",
    ] = "Information"

    start_at: datetime

    end_at: datetime

    email_notification: bool = False

    in_app_notification: bool = True

    status: Literal[
        "Draft",
        "Published",
        "Archived",
    ] = "Draft"

    @model_validator(mode="after")
    def validate_dates(self):

        if (
            self.start_at.utcoffset() is None
            or self.end_at.utcoffset() is None
        ):

            raise ValueError(
                "Start and end dates must "
                "include a timezone."
            )

        self.start_at = self.start_at.astimezone(
            timezone.utc
        )

        self.end_at = self.end_at.astimezone(
            timezone.utc
        )

        if self.end_at <= self.start_at:

            raise ValueError(
                "End date must be after start date."
            )

        return self


class AnnouncementUpdate(AnnouncementCreate):

    pass


class AnnouncementResponse(AnnouncementCreate):

    id: int

    announcement_code: str

    created_by: int

    created_at: datetime

    updated_at: datetime