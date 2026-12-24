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
# LOGIN REQUEST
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
        Literal[
            "PS",
            "MM",
            "FI",
            "PM",
        ]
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

    # Optional employee profile information; inherited by UserUpdate.
    mobile_number: Optional[str] = Field(default=None, max_length=30)
    project_name: Optional[str] = Field(default=None, max_length=150)
    site_location: Optional[str] = Field(default=None, max_length=150)
    reporting_manager: Optional[str] = Field(default=None, max_length=150)
    employment_type: Optional[str] = Field(default=None, max_length=50)

    role: Literal[
        "agent",
        "manager",
        "employee",
    ] = "agent"


# ============================================================
# USER UPDATE
# ============================================================

class UserUpdate(UserCreate):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid",
    )

    employee_id: str = Field(min_length=1, max_length=50)
    full_name: str = Field(min_length=1, max_length=150)
    designation: str = Field(min_length=1, max_length=100)
    role: Literal["agent", "manager", "employee"] = Field(...)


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

    # SLA fields are server-managed and cannot be set through this payload.
    model_config = ConfigDict(extra="forbid")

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
# FEEDBACK REQUEST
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
# DEMO EMAIL REQUEST
# ============================================================

class DemoEmailRequest(BaseModel):

    sender: EmailStr

    recipient: EmailStr

    subject: str

    body: str


# ============================================================
# ORGANIZATION MANAGEMENT
# ============================================================

class OrganizationBaseSchema(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
    )


# ============================================================
# DEPARTMENT CREATE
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


# ============================================================
# DEPARTMENT UPDATE
# ============================================================

class DepartmentUpdate(DepartmentCreate):

    pass


# ============================================================
# SUB DEPARTMENT CREATE
# ============================================================

class SubDepartmentCreate(
    OrganizationBaseSchema
):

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


# ============================================================
# SUB DEPARTMENT UPDATE
# ============================================================

class SubDepartmentUpdate(
    SubDepartmentCreate
):

    pass


# ============================================================
# SITE CREATE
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


# ============================================================
# SITE UPDATE
# ============================================================

class SiteUpdate(SiteCreate):

    pass


# ============================================================
# ORGANIZATION ROLE CREATE
# ============================================================

class OrganizationRoleCreate(
    OrganizationBaseSchema
):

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


# ============================================================
# ORGANIZATION ROLE UPDATE
# ============================================================

class OrganizationRoleUpdate(
    OrganizationRoleCreate
):

    pass


# ============================================================
# SERVICE MANAGEMENT COMMON TYPES
# ============================================================

Priority = Literal[
    "Critical",
    "High",
    "Medium",
    "Low",
]


# ============================================================
# COMMON SERVICE MANAGEMENT SCHEMA
# ============================================================

class CommonSchema(BaseModel):

    model_config = ConfigDict(

        from_attributes=True,

        str_strip_whitespace=True,

        extra="forbid",
    )


# ============================================================
# SERVICE CATALOG CREATE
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


# ============================================================
# SERVICE CATALOG UPDATE
# ============================================================

class ServiceCatalogUpdate(
    ServiceCatalogCreate
):

    pass


# ============================================================
# SERVICE CATALOG RESPONSE
# ============================================================

class ServiceCatalogResponse(
    ServiceCatalogCreate
):

    id: int

    service_code: str

    created_at: datetime

    updated_at: datetime


# ============================================================
# TICKET CONFIGURATION CREATE
# ============================================================

class TicketConfigurationCreate(
    CommonSchema
):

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


# ============================================================
# TICKET CONFIGURATION UPDATE
# ============================================================

class TicketConfigurationUpdate(
    TicketConfigurationCreate
):

    pass


# ============================================================
# TICKET CONFIGURATION RESPONSE
# ============================================================

class TicketConfigurationResponse(
    TicketConfigurationCreate
):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# SLA POLICY CREATE
# ============================================================

class SLAPolicyCreate(CommonSchema):

    policy_name: str = Field(
        min_length=2,
        max_length=150,
    )

    # NULL department means global SLA policy.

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

    # Critical / High / Medium / Low

    priority: Priority

    # Response and resolution times
    # must be provided in minutes.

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

    # ========================================================
    # VALIDATE SLA RESPONSE AND RESOLUTION TIMES
    # ========================================================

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


# ============================================================
# SLA POLICY UPDATE
# ============================================================

class SLAPolicyUpdate(SLAPolicyCreate):

    pass


# ============================================================
# SLA POLICY RESPONSE
# ============================================================

class SLAPolicyResponse(SLAPolicyCreate):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# ESCALATION RULE CREATE
# ============================================================

class EscalationRuleCreate(CommonSchema):

    rule_name: str = Field(
        min_length=2,
        max_length=150,
    )

    # NULL department means all departments.

    department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    # SAP PS / MM / FI / PM

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0,
    )

    # NULL priority means all priorities.

    priority: Optional[Priority] = None

    # Only three escalation levels.

    escalation_level: int = Field(
        ge=1,
        le=3,
    )

    # SLA percentage or SLA breach.

    trigger_type: Literal[
        "SLA_PERCENTAGE",
        "SLA_BREACH",
        "ELAPSED_MINUTES",
    ] = "SLA_PERCENTAGE"

    # Recommended:
    # Level 1 = 50%
    # Level 2 = 75%
    # Level 3 = 100%

    trigger_percentage: Optional[int] = Field(
        default=None,
        ge=1,
        le=100,
    )

    # ========================================================
    # ESCALATION RECIPIENTS
    # ========================================================

    trigger_minutes: Optional[int] = Field(default=None, ge=1, le=525600)

    escalate_to_role: Literal[
        "agent",
        "manager",
        "admin",
        "admin_manager",
    ]

    email_notification: bool = True

    in_app_notification: bool = True

    is_active: bool = True

    # ========================================================
    # VALIDATE ESCALATION RULE
    # ========================================================

    @model_validator(mode="after")
    def validate_trigger(self):

        # Percentage is required for
        # SLA_PERCENTAGE trigger type.

        if (
            self.trigger_type == "SLA_PERCENTAGE"
            and self.trigger_percentage is None
        ):

            raise ValueError(
                "Trigger percentage is required."
            )

        # SLA breach occurs when the
        # resolution deadline is reached.

        if self.trigger_type == "SLA_BREACH":

            self.trigger_percentage = None

        # At least one notification
        # channel must be selected.

        if not (
            self.email_notification
            or self.in_app_notification
        ):

            raise ValueError(
                "Select at least one "
                "notification channel."
            )

        return self


# ============================================================
# ESCALATION RULE UPDATE
# ============================================================

class EscalationRuleUpdate(
    EscalationRuleCreate
):

    pass


# ============================================================
# ESCALATION RULE RESPONSE
# ============================================================

class EscalationRuleResponse(
    EscalationRuleCreate
):

    id: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# KNOWLEDGE BASE CREATE
# ============================================================

class KnowledgeArticleCreate(
    CommonSchema
):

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


# ============================================================
# KNOWLEDGE BASE UPDATE
# ============================================================

class KnowledgeArticleUpdate(
    KnowledgeArticleCreate
):

    pass


# ============================================================
# KNOWLEDGE BASE RESPONSE
# ============================================================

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
# ANNOUNCEMENT CREATE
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

    # ========================================================
    # VALIDATE ANNOUNCEMENT DATES
    # ========================================================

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

        self.start_at = (
            self.start_at.astimezone(
                timezone.utc
            )
        )

        self.end_at = (
            self.end_at.astimezone(
                timezone.utc
            )
        )

        if self.end_at <= self.start_at:

            raise ValueError(
                "End date must be after "
                "start date."
            )

        return self


# ============================================================
# ANNOUNCEMENT UPDATE
# ============================================================

class AnnouncementUpdate(
    AnnouncementCreate
):

    pass


# ============================================================
# ANNOUNCEMENT RESPONSE
# ============================================================

class AnnouncementResponse(
    AnnouncementCreate
):

    id: int

    announcement_code: str

    created_by: int

    created_at: datetime

    updated_at: datetime


# ============================================================
# NOTIFICATION RESPONSE
# ============================================================

class NotificationResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
    )

    id: int

    ticket_id: int

    ticket_number: str

    subject: str

    notification_type: str

    title: str

    message: str

    is_read: bool

    created_at: datetime

    read_at: Optional[datetime] = None


# ============================================================
# NOTIFICATION LIST RESPONSE
# ============================================================

class NotificationListResponse(BaseModel):

    items: list[NotificationResponse]

    total: int

    unread_count: int


# ============================================================
# NOTIFICATION UNREAD COUNT
# ============================================================

class NotificationUnreadCount(BaseModel):

    unread_count: int


# ============================================================
# NOTIFICATION ACTION RESPONSE
# ============================================================

class NotificationActionResponse(BaseModel):

    message: str

    unread_count: int


# ============================================================
# TICKET ATTACHMENT RESPONSE
# ============================================================

class TicketAttachmentResponse(BaseModel):

    id: int

    filename: str

    content_type: str

    size_bytes: int

    source: str

    created_at: datetime
