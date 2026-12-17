
# ============================================================
# IT SUPPORT SERVICES
# ============================================================

IT_SERVICES = [
    "Hardware Support",
    "Network & Wi-Fi",
    "Software Support",
    "Outlook & Email",
    "Access & Password",
    "IT Assets",
    "System Errors",
]


# ============================================================
# HR SERVICES
# ============================================================

HR_SERVICES = [
    "Onboarding",
    "Attendance",
    "Leave Requests",
    "Payroll & Payslips",
    "HR Letters",
    "Employee Master",
    "Exit Clearance",
]


# ============================================================
# SAP MODULE SERVICES
# ============================================================

SAP_SERVICES = {

    "PS": [
        "Project Creation",
        "WBS Elements",
        "Project Budget",
        "Project Scheduling",
        "Project Settlement",
        "Project Reports",
    ],

    "MM": [
        "Purchase Requisition",
        "Purchase Order",
        "Material Master",
        "Goods Receipt",
        "Inventory Management",
        "Vendor Management",
    ],

    "FI": [
        "General Ledger",
        "Accounts Payable",
        "Accounts Receivable",
        "Asset Accounting",
        "Payment Processing",
        "Financial Reports",
    ],

    "PM": [
        "Equipment Master",
        "Maintenance Notification",
        "Maintenance Order",
        "Preventive Maintenance",
        "Breakdown Maintenance",
        "Maintenance Reports",
    ],
}


SAP_MODULE_NAMES = {
    "PS": "Project System",
    "MM": "Materials Management",
    "FI": "Financial Accounting",
    "PM": "Plant Maintenance",
}


SAP_MODULE_MAPPING = {

    "PS": "PS",
    "SAP PS": "PS",
    "PROJECT SYSTEM": "PS",
    "SAP PROJECT SYSTEM": "PS",
    "PS PROJECT SYSTEM": "PS",
    "SAP PS PROJECT SYSTEM": "PS",

    "MM": "MM",
    "SAP MM": "MM",
    "MATERIAL MANAGEMENT": "MM",
    "MATERIALS MANAGEMENT": "MM",
    "SAP MATERIALS MANAGEMENT": "MM",
    "MM MATERIALS MANAGEMENT": "MM",
    "SAP MM MATERIALS MANAGEMENT": "MM",

    "FI": "FI",
    "SAP FI": "FI",
    "FINANCIAL ACCOUNTING": "FI",
    "SAP FINANCIAL ACCOUNTING": "FI",
    "FI FINANCIAL ACCOUNTING": "FI",
    "SAP FI FINANCIAL ACCOUNTING": "FI",

    "PM": "PM",
    "SAP PM": "PM",
    "PLANT MAINTENANCE": "PM",
    "SAP PLANT MAINTENANCE": "PM",
    "PM PLANT MAINTENANCE": "PM",
    "SAP PM PLANT MAINTENANCE": "PM",
}


# ============================================================
# NORMALIZATION
# ============================================================

def normalize(value):

    return " ".join(
        str(value or "")
        .strip()
        .upper()
        .replace("-", " ")
        .replace("_", " ")
        .replace("(", " ")
        .replace(")", " ")
        .split()
    )


def normalize_department(value):

    value = normalize(value)

    if value in {
        "IT",
        "IT SUPPORT",
        "INFORMATION TECHNOLOGY",
    }:
        return "IT"

    if value in {
        "SAP",
        "SAP SUPPORT",
        "SAP SERVICES",
    }:
        return "SAP"

    if value in {
        "HR",
        "HUMAN RESOURCES",
    }:
        return "HR"

    return value


def normalize_sap_module(value):

    return SAP_MODULE_MAPPING.get(
        normalize(value),
        ""
    )


# ============================================================
# ALL SAP SERVICES
# ============================================================

def get_all_sap_services():

    return list(
        dict.fromkeys(
            service
            for services in SAP_SERVICES.values()
            for service in services
        )
    )


# ============================================================
# DEPARTMENT CATEGORIES
# ============================================================

CATEGORIES = {
    "IT": IT_SERVICES,
    "HR": HR_SERVICES,
    "SAP": get_all_sap_services(),
}


# ============================================================
# GET DEPARTMENT SERVICES
# ============================================================

def get_department_services(
    department_code,
    sap_module=None,
):

    department_code = normalize_department(
        department_code
    )

    if department_code == "SAP":

        module = normalize_sap_module(
            sap_module
        )

        return SAP_SERVICES.get(
            module,
            []
        ).copy()

    return CATEGORIES.get(
        department_code,
        []
    ).copy()


# ============================================================
# GET ALL SERVICES
# ============================================================

def get_all_services():

    return list(
        dict.fromkeys(
            service
            for services in CATEGORIES.values()
            for service in services
        )
    )


# ============================================================
# IDENTIFY SAP MODULE FROM CATEGORY
# ============================================================

def get_sap_module_from_category(category):

    category = normalize(category)

    for module, services in SAP_SERVICES.items():

        if any(
            normalize(service) == category
            for service in services
        ):
            return module

    return ""


# ============================================================
# SAP EMAIL CATEGORY RULES
# ============================================================

SAP_CATEGORY_RULES = {

    "Project Creation": [
        "project creation",
        "create project",
        "cj20n",
    ],

    "WBS Elements": [
        "wbs",
        "work breakdown structure",
    ],

    "Project Budget": [
        "project budget",
        "budget allocation",
        "cj30",
    ],

    "Project Scheduling": [
        "project scheduling",
        "project schedule",
    ],

    "Project Settlement": [
        "project settlement",
        "cj88",
    ],

    "Project Reports": [
        "project report",
        "project progress report",
    ],

    "Purchase Requisition": [
        "purchase requisition",
        "me51n",
        "me52n",
        "me53n",
    ],

    "Purchase Order": [
        "purchase order",
        "me21n",
        "me22n",
        "me23n",
    ],

    "Material Master": [
        "material master",
        "material code",
        "mm01",
        "mm02",
    ],

    "Goods Receipt": [
        "goods receipt",
        "grn",
        "migo",
    ],

    "Inventory Management": [
        "inventory management",
        "stock transfer",
        "stock balance",
    ],

    "Vendor Management": [
        "vendor master",
        "vendor creation",
        "vendor management",
    ],

    "General Ledger": [
        "general ledger",
        "gl account",
        "fbl3n",
    ],

    "Accounts Payable": [
        "accounts payable",
        "vendor invoice",
        "fb60",
    ],

    "Accounts Receivable": [
        "accounts receivable",
        "customer invoice",
        "fb70",
    ],

    "Asset Accounting": [
        "asset accounting",
        "asset capitalization",
        "depreciation",
    ],

    "Payment Processing": [
        "payment processing",
        "vendor payment",
        "f110",
    ],

    "Financial Reports": [
        "financial report",
        "balance sheet",
        "trial balance",
    ],

    "Equipment Master": [
        "equipment master",
        "equipment creation",
        "ie01",
    ],

    "Maintenance Notification": [
        "maintenance notification",
        "iw21",
    ],

    "Maintenance Order": [
        "maintenance order",
        "iw31",
        "iw32",
    ],

    "Preventive Maintenance": [
        "preventive maintenance",
        "maintenance plan",
    ],

    "Breakdown Maintenance": [
        "breakdown maintenance",
        "equipment breakdown",
    ],

    "Maintenance Reports": [
        "maintenance report",
        "equipment report",
    ],
}


def identify_sap_category(subject, body):

    import re

    content = f"{subject or ''} {body or ''}".lower()

    matches = []

    for category, keywords in SAP_CATEGORY_RULES.items():

        if any(
            re.search(
                r"(?<!\w)" +
                re.escape(keyword.lower()) +
                r"(?!\w)",
                content
            )
            for keyword in keywords
        ):

            matches.append(category)

    # Avoid automatic routing when the email
    # matches multiple different services.

    if len(matches) == 1:
        return matches[0]

    return "Unclassified"
