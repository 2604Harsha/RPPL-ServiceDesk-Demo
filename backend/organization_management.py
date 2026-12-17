from fastapi import APIRouter, Depends, HTTPException

from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from database import get_db
from security import require_admin

from models import (
    Department,
    DepartmentOrganization,
    DepartmentRole,
    SubDepartment,
    Site,
    OrganizationRole,
    OrganizationPermission,
)

from schemas import (
    DepartmentCreate,
    DepartmentUpdate,
    SubDepartmentCreate,
    SubDepartmentUpdate,
    SiteCreate,
    SiteUpdate,
    OrganizationRoleCreate,
    OrganizationRoleUpdate,
)


# ============================================================
# ADMIN ONLY ROUTER
# ============================================================

router = APIRouter(
    prefix="/api/admin",
    tags=["Organization Management"],
    dependencies=[Depends(require_admin)],
)


# ============================================================
# DEFAULT PERMISSIONS
# ============================================================

DEFAULT_PERMISSIONS = [
    ("dashboard.view", "View Dashboard"),
    ("tickets.view", "View Tickets"),
    ("tickets.create", "Create Tickets"),
    ("tickets.assign", "Assign Tickets"),
    ("tickets.update", "Update Tickets"),
    ("tickets.resolve", "Resolve Tickets"),
    ("tickets.close", "Close Tickets"),
    ("tickets.reopen", "Reopen Tickets"),
    ("reports.view", "View Reports"),
    ("reports.export", "Export Reports"),
    ("analytics.view", "View Analytics"),
    ("sla.view", "View SLA Measurement"),
    ("feedback.view", "View Feedback"),
    ("assets.view", "View IT Assets"),
    ("assets.manage", "Manage IT Assets"),
    ("users.manage", "Manage Users"),
    ("departments.manage", "Manage Departments"),
    ("sub_departments.manage", "Manage Sub-Departments"),
    ("sites.manage", "Manage Sites"),
    ("roles.manage", "Manage Roles"),
    ("permissions.manage", "Manage Permissions"),
    ("agent_performance.view", "View Agent Performance"),
]


# ============================================================
# COMMON HELPERS
# ============================================================

def commit_changes(db):

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Duplicate record or database constraint conflict"
        )


def get_record(db, model, record_id):

    record = db.get(model, record_id)

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Record not found"
        )

    return record


def serialize_record(record):

    return {
        column.name: getattr(record, column.name)
        for column in record.__table__.columns
    }


def check_unique(
    db,
    model,
    field,
    value,
    exclude_id=None
):

    query = db.query(model).filter(
        func.lower(getattr(model, field))
        == value.strip().lower()
    )

    if exclude_id is not None:
        query = query.filter(
            model.id != exclude_id
        )

    if query.first():
        raise HTTPException(
            status_code=409,
            detail=f"{field.replace('_', ' ').title()} already exists"
        )


def validate_ids(
    db,
    model,
    ids,
    label,
    allowed_inactive=None
):

    unique_ids = sorted(set(ids))

    if not unique_ids:
        return []

    allowed_inactive = set(allowed_inactive or [])

    records = (
        db.query(model)
        .filter(model.id.in_(unique_ids))
        .all()
    )

    valid_ids = {
        record.id
        for record in records
        if record.is_active
        or record.id in allowed_inactive
    }

    if valid_ids != set(unique_ids):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid or inactive {label} selected"
        )

    return unique_ids


# ============================================================
# SEED DEFAULT ROLES AND PERMISSIONS
# ============================================================

def seed_organization_defaults(db):

    for code, name in DEFAULT_PERMISSIONS:

        existing = (
            db.query(OrganizationPermission)
            .filter_by(code=code)
            .first()
        )

        if not existing:
            db.add(
                OrganizationPermission(
                    code=code,
                    name=name,
                    is_active=True
                )
            )

    db.flush()

    permissions = {
        item.code: item.id
        for item in db.query(
            OrganizationPermission
        ).all()
    }

    role_permissions = {

        "Admin": list(permissions.keys()),

        "Manager": [
            "dashboard.view",
            "tickets.view",
            "tickets.assign",
            "tickets.update",
            "tickets.resolve",
            "tickets.reopen",
            "reports.view",
            "analytics.view",
            "sla.view",
            "feedback.view",
        ],

        "Agent": [
            "dashboard.view",
            "tickets.view",
            "tickets.update",
            "tickets.resolve",
        ],

        "Employee": [
            "dashboard.view",
            "tickets.view",
            "tickets.create",
        ],
    }

    for role_name, codes in role_permissions.items():

        role_id = (
            f"RPPL-ROLE-{role_name.upper()}"
        )

        existing = (
            db.query(OrganizationRole)
            .filter_by(role_id=role_id)
            .first()
        )

        if not existing:

            db.add(
                OrganizationRole(
                    role_id=role_id,
                    name=role_name,
                    permission_ids=[
                        permissions[code]
                        for code in codes
                    ],
                    is_active=True
                )
            )

    commit_changes(db)


# ============================================================
# DEPARTMENT SERIALIZATION
# ============================================================

def serialize_department(db, department):

    organization = db.get(
        DepartmentOrganization,
        department.id
    )

    role_ids = [
        row.role_id
        for row in db.query(DepartmentRole)
        .filter_by(department_id=department.id)
        .all()
    ]

    roles = []

    if role_ids:

        roles = (
            db.query(OrganizationRole)
            .filter(
                OrganizationRole.id.in_(role_ids)
            )
            .all()
        )

    return {
        "id": department.id,

        "dept_id": (
            organization.dept_id
            if organization
            else f"RPPL-DEPT-{department.id:03d}"
        ),

        "name": department.name,
        "code": department.code,
        "email": department.email,
        "is_active": department.is_active,

        "role_ids": role_ids,

        "roles": [
            {
                "id": role.id,
                "name": role.name
            }
            for role in roles
        ],
    }


def set_department_roles(
    db,
    department_id,
    role_ids
):

    existing_ids = [
        row.role_id
        for row in db.query(DepartmentRole)
        .filter_by(department_id=department_id)
        .all()
    ]

    role_ids = validate_ids(
        db,
        OrganizationRole,
        role_ids,
        "roles",
        allowed_inactive=existing_ids
    )

    db.query(DepartmentRole).filter_by(
        department_id=department_id
    ).delete(synchronize_session=False)

    for role_id in role_ids:

        db.add(
            DepartmentRole(
                department_id=department_id,
                role_id=role_id
            )
        )


def check_department_identifier(
    db,
    dept_id,
    exclude_id=None
):

    departments = db.query(Department).all()

    for department in departments:

        if department.id == exclude_id:
            continue

        organization = db.get(
            DepartmentOrganization,
            department.id
        )

        identifier = (
            organization.dept_id
            if organization
            else f"RPPL-DEPT-{department.id:03d}"
        )

        if identifier.lower() == dept_id.lower():

            raise HTTPException(
                409,
                "Department ID already exists"
            )


# ============================================================
# CREATE DEPARTMENT
# ============================================================

@router.post("/departments", status_code=201)
def create_department(
    data: DepartmentCreate,
    db: Session = Depends(get_db)
):

    dept_id = data.dept_id.upper()
    code = data.code.upper()
    email = str(data.email).lower()

    check_department_identifier(db, dept_id)

    check_unique(
        db, Department, "name", data.name
    )

    check_unique(
        db, Department, "code", code
    )

    check_unique(
        db, Department, "email", email
    )

    validate_ids(
        db,
        OrganizationRole,
        data.role_ids,
        "roles"
    )

    department = Department(
        name=data.name,
        code=code,
        email=email,
        is_active=data.is_active
    )

    db.add(department)

    try:
        db.flush()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Department already exists"
        )

    db.add(
        DepartmentOrganization(
            department_id=department.id,
            dept_id=dept_id
        )
    )

    set_department_roles(
        db,
        department.id,
        data.role_ids
    )

    commit_changes(db)
    db.refresh(department)

    return serialize_department(
        db, department
    )


# ============================================================
# GET DEPARTMENT BY ID
# ============================================================

@router.get("/departments/{record_id}")
def get_department(
    record_id: int,
    db: Session = Depends(get_db)
):

    department = get_record(
        db, Department, record_id
    )

    return serialize_department(
        db, department
    )


# ============================================================
# UPDATE DEPARTMENT
# ============================================================

@router.put("/departments/{record_id}")
def update_department(
    record_id: int,
    data: DepartmentUpdate,
    db: Session = Depends(get_db)
):

    department = get_record(
        db, Department, record_id
    )

    current = serialize_department(
        db, department
    )

    if data.dept_id.upper() != current["dept_id"].upper():
        raise HTTPException(
            400,
            "Department ID cannot be changed"
        )

    # Existing codes are used by ticket routing.
    if data.code.upper() != department.code.upper():
        raise HTTPException(
            400,
            "Existing department code cannot be changed"
        )

    email = str(data.email).lower()

    check_unique(
        db,
        Department,
        "name",
        data.name,
        record_id
    )

    check_unique(
        db,
        Department,
        "email",
        email,
        record_id
    )

    department.name = data.name
    department.email = email
    department.is_active = data.is_active

    organization = db.get(
        DepartmentOrganization,
        record_id
    )

    if not organization:

        db.add(
            DepartmentOrganization(
                department_id=record_id,
                dept_id=current["dept_id"]
            )
        )

    set_department_roles(
        db,
        record_id,
        data.role_ids
    )

    commit_changes(db)
    db.refresh(department)

    return serialize_department(
        db, department
    )


# ============================================================
# DEACTIVATE DEPARTMENT
# ============================================================

@router.delete("/departments/{record_id}")
def delete_department(
    record_id: int,
    db: Session = Depends(get_db)
):

    department = get_record(
        db, Department, record_id
    )

    department.is_active = False

    commit_changes(db)

    return {
        "message": "Department deactivated successfully"
    }


# ============================================================
# SUB-DEPARTMENTS
# ============================================================

def serialize_sub_department(db, record):

    department = db.get(
        Department,
        record.department_id
    )

    return {
        **serialize_record(record),

        "department": (
            department.name
            if department
            else None
        ),

        "department_name": (
            department.name
            if department
            else None
        ),
    }


@router.get("/sub-departments")
def list_sub_departments(
    db: Session = Depends(get_db)
):

    records = (
        db.query(SubDepartment)
        .order_by(SubDepartment.name.asc())
        .all()
    )

    return [
        serialize_sub_department(db, record)
        for record in records
    ]


@router.post("/sub-departments", status_code=201)
def create_sub_department(
    data: SubDepartmentCreate,
    db: Session = Depends(get_db)
):

    department = get_record(
        db,
        Department,
        data.department_id
    )

    if not department.is_active:
        raise HTTPException(
            400,
            "Select an active department"
        )

    identifier = data.sub_department_id.upper()

    check_unique(
        db,
        SubDepartment,
        "sub_department_id",
        identifier
    )

    duplicate = (
        db.query(SubDepartment)
        .filter(
            SubDepartment.department_id
            == data.department_id,

            func.lower(SubDepartment.name)
            == data.name.lower()
        )
        .first()
    )

    if duplicate:
        raise HTTPException(
            409,
            "Sub-department already exists"
        )

    record = SubDepartment(
        sub_department_id=identifier,
        department_id=data.department_id,
        name=data.name,
        is_active=data.is_active
    )

    db.add(record)
    commit_changes(db)
    db.refresh(record)

    return serialize_sub_department(
        db, record
    )


@router.get("/sub-departments/{record_id}")
def get_sub_department(
    record_id: int,
    db: Session = Depends(get_db)
):

    record = get_record(
        db, SubDepartment, record_id
    )

    return serialize_sub_department(
        db, record
    )


@router.put("/sub-departments/{record_id}")
def update_sub_department(
    record_id: int,
    data: SubDepartmentUpdate,
    db: Session = Depends(get_db)
):

    record = get_record(
        db, SubDepartment, record_id
    )

    if (
        data.sub_department_id.upper()
        != record.sub_department_id
    ):
        raise HTTPException(
            400,
            "Sub-department ID cannot be changed"
        )

    department = get_record(
        db, Department, data.department_id
    )

    if not department.is_active and data.is_active:
        raise HTTPException(
            400,
            "Select an active department"
        )

    duplicate = (
        db.query(SubDepartment)
        .filter(
            SubDepartment.id != record_id,

            SubDepartment.department_id
            == data.department_id,

            func.lower(SubDepartment.name)
            == data.name.lower()
        )
        .first()
    )

    if duplicate:
        raise HTTPException(
            409,
            "Sub-department already exists"
        )

    record.department_id = data.department_id
    record.name = data.name
    record.is_active = data.is_active

    commit_changes(db)
    db.refresh(record)

    return serialize_sub_department(
        db, record
    )


@router.delete("/sub-departments/{record_id}")
def delete_sub_department(
    record_id: int,
    db: Session = Depends(get_db)
):

    record = get_record(
        db, SubDepartment, record_id
    )

    record.is_active = False

    commit_changes(db)

    return {
        "message": "Sub-department deactivated successfully"
    }


# ============================================================
# SITE MANAGEMENT
# ============================================================

@router.get("/sites")
def list_sites(
    db: Session = Depends(get_db)
):

    records = (
        db.query(Site)
        .order_by(Site.name.asc())
        .all()
    )

    return [
        serialize_record(record)
        for record in records
    ]


@router.post("/sites", status_code=201)
def create_site(
    data: SiteCreate,
    db: Session = Depends(get_db)
):

    identifier = data.site_id.upper()

    check_unique(
        db, Site, "site_id", identifier
    )

    check_unique(
        db, Site, "name", data.name
    )

    record = Site(
        site_id=identifier,
        name=data.name,
        location=data.location,
        site_type=data.site_type,
        is_active=data.is_active
    )

    db.add(record)

    commit_changes(db)
    db.refresh(record)

    return serialize_record(record)


@router.get("/sites/{record_id}")
def get_site(
    record_id: int,
    db: Session = Depends(get_db)
):

    return serialize_record(
        get_record(db, Site, record_id)
    )


@router.put("/sites/{record_id}")
def update_site(
    record_id: int,
    data: SiteUpdate,
    db: Session = Depends(get_db)
):

    record = get_record(
        db, Site, record_id
    )

    if data.site_id.upper() != record.site_id:
        raise HTTPException(
            400,
            "Site ID cannot be changed"
        )

    check_unique(
        db,
        Site,
        "name",
        data.name,
        record_id
    )

    record.name = data.name
    record.location = data.location
    record.site_type = data.site_type
    record.is_active = data.is_active

    commit_changes(db)
    db.refresh(record)

    return serialize_record(record)


@router.delete("/sites/{record_id}")
def delete_site(
    record_id: int,
    db: Session = Depends(get_db)
):

    record = get_record(
        db, Site, record_id
    )

    record.is_active = False

    commit_changes(db)

    return {
        "message": "Site deactivated successfully"
    }


# ============================================================
# PERMISSIONS
# ============================================================

@router.get("/permissions")
def list_permissions(
    db: Session = Depends(get_db)
):

    records = (
        db.query(OrganizationPermission)
        .order_by(
            OrganizationPermission.name.asc()
        )
        .all()
    )

    return [
        serialize_record(record)
        for record in records
    ]


# ============================================================
# ROLES
# ============================================================

@router.get("/roles")
def list_roles(
    db: Session = Depends(get_db)
):

    records = (
        db.query(OrganizationRole)
        .order_by(OrganizationRole.name.asc())
        .all()
    )

    return [
        serialize_record(record)
        for record in records
    ]


@router.post("/roles", status_code=201)
def create_role(
    data: OrganizationRoleCreate,
    db: Session = Depends(get_db)
):

    identifier = data.role_id.upper()

    check_unique(
        db,
        OrganizationRole,
        "role_id",
        identifier
    )

    check_unique(
        db,
        OrganizationRole,
        "name",
        data.name
    )

    permission_ids = validate_ids(
        db,
        OrganizationPermission,
        data.permission_ids,
        "permissions"
    )

    record = OrganizationRole(
        role_id=identifier,
        name=data.name,
        permission_ids=permission_ids,
        is_active=data.is_active
    )

    db.add(record)

    commit_changes(db)
    db.refresh(record)

    return serialize_record(record)


@router.get("/roles/{record_id}")
def get_role(
    record_id: int,
    db: Session = Depends(get_db)
):

    return serialize_record(
        get_record(
            db,
            OrganizationRole,
            record_id
        )
    )


@router.put("/roles/{record_id}")
def update_role(
    record_id: int,
    data: OrganizationRoleUpdate,
    db: Session = Depends(get_db)
):

    record = get_record(
        db,
        OrganizationRole,
        record_id
    )

    if data.role_id.upper() != record.role_id:
        raise HTTPException(
            400,
            "Role ID cannot be changed"
        )

    if record.role_id == "RPPL-ROLE-ADMIN":
        raise HTTPException(
            403,
            "The default administrator role is protected"
        )

    check_unique(
        db,
        OrganizationRole,
        "name",
        data.name,
        record_id
    )

    permission_ids = validate_ids(
        db,
        OrganizationPermission,
        data.permission_ids,
        "permissions",
        allowed_inactive=record.permission_ids
    )

    record.name = data.name
    record.permission_ids = permission_ids
    record.is_active = data.is_active

    commit_changes(db)
    db.refresh(record)

    return serialize_record(record)


@router.delete("/roles/{record_id}")
def delete_role(
    record_id: int,
    db: Session = Depends(get_db)
):

    record = get_record(
        db,
        OrganizationRole,
        record_id
    )

    if record.role_id == "RPPL-ROLE-ADMIN":
        raise HTTPException(
            403,
            "Administrator role cannot be deactivated"
        )

    record.is_active = False

    commit_changes(db)

    return {
        "message": "Role deactivated successfully"
    }