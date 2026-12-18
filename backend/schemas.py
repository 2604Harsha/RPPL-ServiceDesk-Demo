
from typing import Optional, Literal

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
        "ADMIN"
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
        gt=0
    )

    designation: str

    role: Literal[
        "agent",
        "manager",
        "employee"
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
        max_length=128
    )


# ============================================================
# TICKET UPDATE
# ============================================================

class TicketUpdate(BaseModel):

    sub_department_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    category: Optional[str] = None

    subcategory: Optional[str] = None

    impact: Optional[
        Literal[
            "Low",
            "Medium",
            "High"
        ]
    ] = None

    urgency: Optional[
        Literal[
            "Low",
            "Medium",
            "High"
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
            "Reopened"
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
        le=5
    )

    issue_resolved: bool

    comments: str = Field(
        default="",
        max_length=2000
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
# ORGANIZATION BASE SCHEMA
# ============================================================

class OrganizationBaseSchema(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True
    )


# ============================================================
# DEPARTMENTS
# ============================================================

class DepartmentCreate(OrganizationBaseSchema):

    dept_id: str = Field(
        min_length=1,
        max_length=50
    )

    name: str = Field(
        min_length=1,
        max_length=100
    )

    code: str = Field(
        min_length=1,
        max_length=20
    )

    email: EmailStr

    role_ids: list[int] = Field(
        default_factory=list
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
        max_length=50
    )

    department_id: int = Field(gt=0)

    name: str = Field(
        min_length=1,
        max_length=100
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
        max_length=50
    )

    name: str = Field(
        min_length=1,
        max_length=150
    )

    location: str = Field(
        min_length=1,
        max_length=255
    )

    site_type: Literal[
        "Head Office",
        "Project Site",
        "Regional Office",
        "Branch Office",
        "Warehouse"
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
        max_length=50
    )

    name: str = Field(
        min_length=1,
        max_length=100
    )

    permission_ids: list[int] = Field(
        default_factory=list
    )

    is_active: bool = True


class OrganizationRoleUpdate(OrganizationRoleCreate):
    pass
