import logging
import re

from fastapi import HTTPException
from sqlalchemy.orm import Session

from models import (
    Department,
    SubDepartment,
    User,
)

from department_services import (
    SAP_MODULE_NAMES,
    normalize_department,
    normalize_sap_module,
    get_department_services,
)


logger = logging.getLogger(__name__)


# ============================================================
# USER ROLE
# ============================================================

def get_user_role(user):

    return str(
        user.role or ""
    ).strip().lower()


# ============================================================
# DEPARTMENT CODE
# ============================================================

def get_department_code(department):

    code = normalize_department(
        department.code
    )

    if code in {"IT", "HR", "SAP"}:
        return code

    return normalize_department(
        department.name
    )


# ============================================================
# IDENTIFY SAP MODULE
# ============================================================

def resolve_sap_module(module):

    values = [
        module.name,
        module.sub_department_id,
    ]

    # Existing SAP module mapping

    for value in values:

        code = normalize_sap_module(value)

        if code:
            return code

    # Support additional naming formats

    matches = set()

    for value in values:

        text = str(value or "").upper()

        text = re.sub(
            r"[^A-Z0-9]+",
            " ",
            text
        ).strip()

        tokens = text.split()

        for code, name in SAP_MODULE_NAMES.items():

            if (
                code in tokens
                or name.upper() in text
            ):
                matches.add(code)

    if len(matches) == 1:
        return next(iter(matches))

    return ""


# ============================================================
# REMOVE DUPLICATES AND UNCLASSIFIED
# ============================================================

def clean_categories(categories):

    return list(
        dict.fromkeys(
            category.strip()
            for category in categories
            if category
            and category.strip()
            and category.strip().lower()
            != "unclassified"
        )
    )


# ============================================================
# ROLE-BASED TICKET OPTIONS
# ============================================================

def build_ticket_options(
    db: Session,
    user: User,
):

    role = get_user_role(user)

    if not user.is_active:

        raise HTTPException(
            status_code=403,
            detail="Your account is inactive."
        )

    if role not in {
        "admin",
        "employee",
        "agent",
        "manager",
        "ho_admin",
    }:

        raise HTTPException(
            status_code=403,
            detail="Ticket access denied."
        )

    # ========================================================
    # ACTIVE DEPARTMENTS
    # ========================================================

    query = db.query(Department).filter(
        Department.is_active.is_(True)
    )

    # Agents and managers can access
    # only their assigned department.

    if role in {
        "agent",
        "manager",
        "ho_admin",
    }:

        if not user.department_id:
            return []

        query = query.filter(
            Department.id == user.department_id
        )

    departments = query.order_by(
        Department.name.asc()
    ).all()

    result = []

    # ========================================================
    # DEPARTMENT OPTIONS
    # ========================================================

    for department in departments:

        department_code = get_department_code(
            department
        )

        department_data = {
            "id": department.id,
            "name": department.name,
            "code": department_code,
            "categories": [],
            "sub_departments": [],
        }

        # ====================================================
        # SAP DEPARTMENT
        # ====================================================

        if department_code == "SAP":

            module_query = db.query(
                SubDepartment
            ).filter(
                SubDepartment.department_id
                == department.id,

                SubDepartment.is_active.is_(True),
            )

            # Employees and agents may access only their assigned SAP module.
            # SAP managers and administrators retain their existing access.
            if role in {"employee", "agent"}:

                if (
                    not user.sub_department_id
                    or user.department_id != department.id
                ):
                    continue

                module_query = module_query.filter(
                    SubDepartment.id
                    == user.sub_department_id
                )

            modules = module_query.order_by(
                SubDepartment.name.asc()
            ).all()

            logger.warning(
                "SAP department ID=%s, role=%s, "
                "active modules=%s",
                department.id,
                role,
                len(modules),
            )

            # ================================================
            # SAP MODULE SERVICES
            # ================================================

            for module in modules:

                module_code = resolve_sap_module(
                    module
                )

                logger.warning(
                    "SAP module ID=%s, name=%s, code=%s",
                    module.id,
                    module.name,
                    module_code,
                )

                if not module_code:

                    logger.warning(
                        "Unrecognized SAP module: %s",
                        module.name,
                    )

                    continue

                categories = clean_categories(
                    get_department_services(
                        "SAP",
                        module_code,
                    )
                )

                if not categories:

                    logger.warning(
                        "No services configured for SAP %s",
                        module_code,
                    )

                    continue

                department_data[
                    "sub_departments"
                ].append({
                    "id": module.id,

                    "name": module.name,

                    "code": module_code,

                    "categories": categories,
                })

            if not department_data["sub_departments"]:

                logger.warning(
                    "No available SAP modules "
                    "for department ID=%s",
                    department.id,
                )
                continue

        # ====================================================
        # IT / HR DEPARTMENTS
        # ====================================================

        else:

            categories = clean_categories(
                get_department_services(
                    department_code
                )
            )

            if not categories:
                continue

            department_data[
                "categories"
            ] = categories

        result.append(department_data)

    return result


# ============================================================
# VALIDATE TICKET SELECTION
# ============================================================

def validate_ticket_selection(
    db: Session,
    user: User,
    department_id: int,
    sub_department_id: int | None,
    category: str,
):

    options = build_ticket_options(
        db=db,
        user=user,
    )

    category = str(
        category or ""
    ).strip()

    # ========================================================
    # VALIDATE DEPARTMENT
    # ========================================================

    department = next(
        (
            item
            for item in options
            if item["id"] == department_id
        ),
        None,
    )

    if not department:

        raise HTTPException(
            status_code=403,
            detail=(
                "You do not have access to "
                "this support department."
            )
        )

    # ========================================================
    # VALIDATE SAP SUB-DEPARTMENT
    # ========================================================

    if department["code"] == "SAP":

        if sub_department_id is None:

            raise HTTPException(
                status_code=422,
                detail="Please select a SAP sub-department."
            )

        module = next(
            (
                item
                for item in department["sub_departments"]
                if item["id"] == sub_department_id
            ),
            None,
        )

        if not module:

            raise HTTPException(
                status_code=403,
                detail=(
                    "The selected SAP module "
                    "is unavailable or unauthorized."
                )
            )

        if category not in module["categories"]:

            raise HTTPException(
                status_code=422,
                detail=(
                    "The selected category does not "
                    "belong to this SAP module."
                )
            )

        return {
            "department_id": department_id,
            "sub_department_id": sub_department_id,
            "category": category,
        }

    # ========================================================
    # VALIDATE IT / HR DEPARTMENT
    # ========================================================

    if sub_department_id is not None:

        raise HTTPException(
            status_code=422,
            detail=(
                "Sub-department is not required "
                "for this support department."
            )
        )

    if category not in department["categories"]:

        raise HTTPException(
            status_code=422,
            detail=(
                "The selected category does not "
                "belong to this department."
            )
        )

    return {
        "department_id": department_id,
        "sub_department_id": None,
        "category": category,
    }