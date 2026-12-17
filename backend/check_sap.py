from database import SessionLocal
from models import Department, SubDepartment

from department_services import (
    normalize_department,
    normalize_sap_module,
    get_department_services,
)

db = SessionLocal()

try:
    print("\n========== DEPARTMENTS ==========\n")

    departments = db.query(Department).all()

    for department in departments:
        print(
            "ID:", department.id,
            "| Name:", department.name,
            "| Code:", department.code,
            "| Active:", department.is_active,
        )

    print("\n========== SUB-DEPARTMENTS ==========\n")

    modules = db.query(SubDepartment).all()

    print("Total Sub-Departments:", len(modules))

    for module in modules:

        parent = db.get(
            Department,
            module.department_id
        )

        module_code = (
            normalize_sap_module(module.name)
            or normalize_sap_module(module.sub_department_id)
        )

        print(
            "\nID:", module.id,
            "\nName:", module.name,
            "\nDepartment ID:", module.department_id,
            "\nParent Department:", parent.name if parent else None,
            "\nActive:", module.is_active,
            "\nModule Code:", module_code,
            "\nCategories:", get_department_services(
                "SAP", module_code
            ),
        )

finally:
    db.close()