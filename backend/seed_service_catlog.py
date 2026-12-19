from uuid import uuid4

from database import SessionLocal

from models import (
    Department,
    SubDepartment,
)

from department_services import (
    normalize,
    normalize_department,
    normalize_sap_module,
    get_department_services,
)

from models import (
    ServiceCatalog,
)


# ============================================================
# GENERATE SERVICE CODE
# ============================================================

def generate_service_code():

    return (
        f"SVC-"
        f"{uuid4().hex[:12].upper()}"
    )


# ============================================================
# INSERT SERVICES
# ============================================================

def insert_services(
    db,
    department_id,
    sub_department_id,
    services,
):

    inserted = 0

    existing = (
        db.query(ServiceCatalog)
        .filter_by(
            department_id=department_id,

            sub_department_id=sub_department_id,
        )
        .all()
    )

    existing_names = {
        normalize(item.service_name)
        for item in existing
    }

    for service_name in services:

        service_name = str(
            service_name or ""
        ).strip()

        normalized_name = normalize(
            service_name
        )

        if (
            not normalized_name
            or normalized_name == "UNCLASSIFIED"
        ):

            continue

        if normalized_name in existing_names:

            print(
                f"SKIPPED: {service_name}"
            )

            continue

        service = ServiceCatalog(

            service_code=generate_service_code(),

            service_name=service_name,

            department_id=department_id,

            sub_department_id=sub_department_id,

            description=None,

            default_priority="Medium",

            default_agent_id=None,

            is_active=True,
        )

        db.add(service)

        existing_names.add(
            normalized_name
        )

        inserted += 1

        print(
            f"ADDED: {service_name}"
        )

    return inserted


# ============================================================
# SEED SAP MODULE SERVICES
# ============================================================

def seed_sap_services(
    db,
    department,
):

    inserted = 0

    modules = (
        db.query(SubDepartment)
        .filter_by(
            department_id=department.id,

            is_active=True,
        )
        .order_by(
            SubDepartment.name.asc()
        )
        .all()
    )

    if not modules:

        print(
            "WARNING: No active SAP modules found."
        )

        return 0

    modules_by_code = {}

    for module in modules:

        module_code = normalize_sap_module(
            module.name
        )

        if not module_code:

            print(
                f"WARNING: Unknown SAP module: "
                f"{module.name}"
            )

            continue

        if module_code in modules_by_code:

            raise ValueError(
                f"Multiple active sub-departments represent "
                f"SAP {module_code}. Configure one active "
                "sub-department per SAP module."
            )

        modules_by_code[module_code] = module

    for module_code in [
        "PS",
        "MM",
        "FI",
        "PM",
    ]:

        module = modules_by_code.get(
            module_code
        )

        if not module:

            print(
                f"WARNING: SAP {module_code} is not configured."
            )

            continue

        services = get_department_services(
            "SAP",
            module_code,
        )

        print("=" * 60)

        print(
            f"SAP {module_code} - {module.name}"
        )

        print("=" * 60)

        inserted += insert_services(
            db=db,

            department_id=department.id,

            sub_department_id=module.id,

            services=services,
        )

    return inserted


# ============================================================
# SEED IT / HR DEPARTMENT SERVICES
# ============================================================

def seed_department_services(
    db,
    department,
):

    department_code = normalize_department(
        department.code
    )

    services = get_department_services(
        department_code
    )

    if not services:

        print(
            f"No default services for {department.name}"
        )

        return 0

    print("=" * 60)

    print(
        f"{department.name} - {department_code}"
    )

    print("=" * 60)

    return insert_services(
        db=db,

        department_id=department.id,

        sub_department_id=None,

        services=services,
    )


# ============================================================
# MAIN SERVICE CATALOG SEED
# ============================================================

def seed_service_catalog():

    db = SessionLocal()

    total_inserted = 0

    try:

        departments = (
            db.query(Department)
            .filter_by(
                is_active=True
            )
            .order_by(
                Department.name.asc()
            )
            .all()
        )

        if not departments:

            raise RuntimeError(
                "No active departments found. "
                "Configure departments before seeding services."
            )

        for department in departments:

            department_code = normalize_department(
                department.code
            )

            if department_code == "SAP":

                total_inserted += seed_sap_services(
                    db,
                    department,
                )

            else:

                total_inserted += seed_department_services(
                    db,
                    department,
                )

        db.commit()

        print("=" * 60)

        print(
            f"New services inserted: {total_inserted}"
        )

        print(
            "Service Catalog initialized successfully."
        )

        print("=" * 60)

    except Exception:

        db.rollback()

        raise

    finally:

        db.close()


if __name__ == "__main__":

    seed_service_catalog()