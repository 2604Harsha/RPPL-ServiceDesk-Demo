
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
    normalize,
    normalize_department,
    normalize_sap_module,
)

from service_management_runtime import (
    get_catalog_services,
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
# IDENTIFY SAP MODULE
# ============================================================

def resolve_sap_module(module):

    if not module:
        return ""

    values = [
        module.name,
        module.sub_department_id,
    ]

    for value in values:

        code = normalize_sap_module(
            value
        )

        if code:
            return code

    matches = set()

    for value in values:

        text = str(
            value or ""
        ).upper()

        text = re.sub(
            r"[^A-Z0-9]+",
            " ",
            text,
        ).strip()

        tokens = text.split()

        for code, name in SAP_MODULE_NAMES.items():

            if (
                code in tokens
                or name.upper() in text
            ):

                matches.add(code)

    if len(matches) == 1:

        return next(
            iter(matches)
        )

    return ""


# ============================================================
# REMOVE DUPLICATES AND UNCLASSIFIED
# ============================================================

def clean_categories(categories):

    result = []
    seen = set()

    for category in categories or []:

        name = str(
            category or ""
        ).strip()

        key = normalize(name)

        if not key:
            continue

        if key == "UNCLASSIFIED":
            continue

        if key in seen:
            continue

        seen.add(key)

        result.append(name)

    return result


# ============================================================
# GET DEPARTMENT / MODULE SERVICES
# ============================================================

def load_services(
    db: Session,
    department,
    module=None,
):

    # --------------------------------------------------------
    # VALIDATE DEPARTMENT
    # --------------------------------------------------------

    if not department or not department.is_active:

        return []

    department_code = get_department_code(
        department
    )

    # --------------------------------------------------------
    # VALIDATE SAP MODULE
    # --------------------------------------------------------

    if department_code == "SAP":

        if not module:

            return []

        if not module.is_active:

            return []

        if module.department_id != department.id:

            return []

        module_code = resolve_sap_module(
            module
        )

        if not module_code:

            logger.warning(
                "Invalid SAP module: %s",
                module.name,
            )

            return []

    # --------------------------------------------------------
    # VALIDATE NON-SAP DEPARTMENT
    # --------------------------------------------------------

    elif module is not None:

        return []

    # --------------------------------------------------------
    # GET SERVICES FROM CENTRAL SERVICE RUNTIME
    #
    # Runtime handles:
    # - Predefined services
    # - Admin-created services
    # - Active / inactive services
    # - Duplicate removal
    # - Department and module filtering
    # --------------------------------------------------------

    categories = clean_categories(
        get_catalog_services(
            db=db,
            department_id=department.id,
            sub_department_id=(
                module.id
                if module is not None
                else None
            ),
        )
    )

    if not categories:

        logger.warning(
            "No available services for department=%s module=%s",
            department.id,
            module.id if module else None,
        )

    # Do not apply another predefined fallback.
    # An empty list may mean all services are disabled.

    return categories


# ============================================================
# ROLE-BASED TICKET OPTIONS
# ============================================================

def build_ticket_options(
    db: Session,
    user: User,
):

    # --------------------------------------------------------
    # VALIDATE USER
    # --------------------------------------------------------

    if not user or not user.is_active:

        raise HTTPException(
            status_code=403,
            detail="Your account is inactive.",
        )

    role = get_user_role(user)

    allowed_roles = {
        "admin",
        "employee",
        "agent",
        "manager",
        "ho_admin",
    }

    if role not in allowed_roles:

        raise HTTPException(
            status_code=403,
            detail="Ticket access denied.",
        )

    # ========================================================
    # ACTIVE DEPARTMENTS
    # ========================================================

    query = (
        db.query(Department)
        .filter(
            Department.is_active.is_(True)
        )
    )

    # --------------------------------------------------------
    # AGENT / MANAGER / HO ADMIN
    # ASSIGNED DEPARTMENT ONLY
    # --------------------------------------------------------

    if role in {
        "agent",
        "manager",
        "ho_admin",
    }:

        if not user.department_id:

            raise HTTPException(
                status_code=403,
                detail=(
                    "No department is assigned "
                    "to your account."
                ),
            )

        query = query.filter(
            Department.id == user.department_id
        )

    departments = (
        query
        .order_by(
            Department.name.asc()
        )
        .all()
    )

    if not departments:

        raise HTTPException(
            status_code=403,
            detail=(
                "No active support departments "
                "are available."
            ),
        )

    result = []

    # ========================================================
    # BUILD DEPARTMENT OPTIONS
    # ========================================================

    for department in departments:

        department_code = get_department_code(
            department
        )

        # ====================================================
        # EMPLOYEE DEPARTMENT ACCESS
        # ====================================================

        if role == "employee":

            # Employees can access IT and HR support.
            # SAP access depends on assigned SAP module.

            if department_code not in {
                "IT",
                "HR",
                "SAP",
            }:

                continue

            # ------------------------------------------------
            # SAP EMPLOYEE ACCESS
            # ------------------------------------------------

            if department_code == "SAP":

                if (
                    user.department_id != department.id
                    or not user.sub_department_id
                ):

                    continue

        # ====================================================
        # DEPARTMENT RESPONSE
        # ====================================================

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

            module_query = (
                db.query(SubDepartment)
                .filter(
                    SubDepartment.department_id
                    == department.id,

                    SubDepartment.is_active.is_(True),
                )
            )

            # ------------------------------------------------
            # EMPLOYEES AND AGENTS
            # ASSIGNED SAP MODULE ONLY
            # ------------------------------------------------

            if role in {
                "employee",
                "agent",
            }:

                if (
                    not user.sub_department_id
                    or user.department_id != department.id
                ):

                    continue

                module_query = module_query.filter(
                    SubDepartment.id
                    == user.sub_department_id
                )

            # ------------------------------------------------
            # ADMIN / MANAGER / HO ADMIN
            #
            # Admin: all configured SAP modules.
            # Manager: modules in assigned SAP department.
            # ------------------------------------------------

            modules = (
                module_query
                .order_by(
                    SubDepartment.name.asc()
                )
                .all()
            )

            # ------------------------------------------------
            # BUILD SAP MODULE OPTIONS
            # ------------------------------------------------

            for module in modules:

                module_code = resolve_sap_module(
                    module
                )

                if not module_code:

                    logger.warning(
                        "Unrecognized SAP module: %s",
                        module.name,
                    )

                    continue

                # --------------------------------------------
                # LOAD DEFAULT + ADMIN CATALOG SERVICES
                # --------------------------------------------

                categories = load_services(
                    db=db,
                    department=department,
                    module=module,
                )

                department_data[
                    "sub_departments"
                ].append({
                    "id": module.id,
                    "name": module.name,
                    "code": module_code,
                    "categories": categories,
                })

            # ------------------------------------------------
            # NO AUTHORIZED SAP MODULES
            # ------------------------------------------------

            if not department_data[
                "sub_departments"
            ]:

                continue

        # ====================================================
        # IT / HR / OTHER DEPARTMENTS
        # ====================================================

        else:

            department_data[
                "categories"
            ] = load_services(
                db=db,
                department=department,
            )

        result.append(
            department_data
        )

    # ========================================================
    # NO AUTHORIZED DEPARTMENTS
    # ========================================================

    if not result:

        raise HTTPException(
            status_code=403,
            detail=(
                "No authorized support departments "
                "or SAP modules are available."
            ),
        )

    return result


# ============================================================
# FIND VALID CATEGORY
# ============================================================

def find_valid_category(
    categories,
    category,
):

    category_key = normalize(
        category
    )

    if not category_key:

        return None

    if category_key == "UNCLASSIFIED":

        return None

    for service_name in categories or []:

        if normalize(service_name) == category_key:

            return service_name

    return None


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

    # --------------------------------------------------------
    # LOAD AUTHORIZED DEPARTMENTS AND SERVICES
    # --------------------------------------------------------

    options = build_ticket_options(
        db=db,
        user=user,
    )

    category = str(
        category or ""
    ).strip()

    if not category:

        raise HTTPException(
            status_code=422,
            detail="Please select a service category.",
        )

    if normalize(category) == "UNCLASSIFIED":

        raise HTTPException(
            status_code=422,
            detail="Please select a valid service.",
        )

    # ========================================================
    # VALIDATE DEPARTMENT ACCESS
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
            ),
        )

    # ========================================================
    # VALIDATE SAP MODULE
    # ========================================================

    if department["code"] == "SAP":

        if sub_department_id is None:

            raise HTTPException(
                status_code=422,
                detail=(
                    "Please select a SAP "
                    "sub-department."
                ),
            )

        module = next(
            (
                item
                for item in department[
                    "sub_departments"
                ]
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
                ),
            )

        # ----------------------------------------------------
        # VALIDATE SAP SERVICE CATEGORY
        # ----------------------------------------------------

        valid_category = find_valid_category(
            categories=module["categories"],
            category=category,
        )

        if not valid_category:

            raise HTTPException(
                status_code=422,
                detail=(
                    "The selected service is inactive, "
                    "unavailable or does not belong "
                    "to this SAP module."
                ),
            )

        return {
            "department_id": department_id,
            "sub_department_id": sub_department_id,
            "category": valid_category,
        }

    # ========================================================
    # VALIDATE IT / HR / OTHER DEPARTMENTS
    # ========================================================

    if sub_department_id is not None:

        raise HTTPException(
            status_code=422,
            detail=(
                "Sub-department is not required "
                "for this support department."
            ),
        )

    valid_category = find_valid_category(
        categories=department["categories"],
        category=category,
    )

    if not valid_category:

        raise HTTPException(
            status_code=422,
            detail=(
                "The selected service is inactive, "
                "unavailable or does not belong "
                "to this department."
            ),
        )

    # ========================================================
    # RETURN VALIDATED TICKET DATA
    # ========================================================

    return {
        "department_id": department_id,
        "sub_department_id": None,
        "category": valid_category,
    }
