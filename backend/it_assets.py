
from datetime import date
from io import BytesIO
from typing import Literal, Optional, get_args
from zipfile import ZipFile

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from openpyxl import load_workbook
from pydantic import BaseModel, EmailStr, Field, ValidationError
from sqlalchemy import Column, Date, Integer, String
from sqlalchemy.orm import Session

from database import Base, get_db
from models import Department
from security import get_current_user


# ==========================================
# ASSET TYPES
# ==========================================

AssetType = Literal[
    "Laptops",
    "Desktops",
    "Server",
    "Printers",
    "Copier",
    "Plotter",
    "Televisions",
    "UPS (3 KVA above)",
    "Biometric",
    "Conference Mic",
    "Conference Speaker",
    "Conference Camera",
    "NVR",
    "PTZ Cameras",
    "EPBX",
]

SITE_VALUES = [
    "Head Office",
    "RVNL - RPL",
    "RVNL - PMC",
    "Dhaulasidh",
    "Sunni Dam",
    "UP Water Works",
    "RMBR",
    "Bihar Road Work",
    "CBCMPL",
    "CMR House",
    "Gandhi Sagar Project",
    "Shyolar Dam Project",
    "Kasheli",
    "Kalyan Ring Road",
    "KTLR Project",
    "KTLR Project (PMC)",
    "Dongri Project",
    "Gandikota PSP",
    "Tarali",
    "RR Jets",
    "Kuppam",
    "Kadiri",
    "Future City - FCR",
    "K-Ride - Bangalore",
    "Kosi Cana - Bihar",
    "Tokisud",
    "Anakapalli",
]

SiteName = Literal[
    "Head Office", "RVNL - RPL", "RVNL - PMC",
    "Dhaulasidh", "Sunni Dam", "UP Water Works",
    "RMBR", "Bihar Road Work", "CBCMPL", "CMR House",
    "Gandhi Sagar Project", "Shyolar Dam Project",
    "Kasheli", "Kalyan Ring Road", "KTLR Project",
    "KTLR Project (PMC)", "Dongri Project",
    "Gandikota PSP", "Tarali", "RR Jets",
    "Kuppam", "Kadiri", "Future City - FCR",
    "K-Ride - Bangalore", "Kosi Cana - Bihar",
    "Tokisud", "Anakapalli",
]

ASSET_VALUES = get_args(AssetType)

COLUMNS = (
    "employee_id",
    "name",
    "mail",
    "asset",
    "site",
    "department",
    "role",
)


# ==========================================
# DATABASE MODEL
# ==========================================

class AssetIssue(Base):
    __tablename__ = "asset_issues"

    id = Column(Integer, primary_key=True, index=True)

    site = Column(String(100), nullable=False)

    # Supports multiple assets:
    # Example: Laptops, Printers
    asset = Column(String(500), nullable=False)

    employee_id = Column(String(120), nullable=False)

    username = Column(String(120), nullable=False)

    mail = Column(String(254), nullable=True)

    department = Column(String(120), nullable=False)

    role = Column(String(120), nullable=False)

    issue_date = Column(Date, nullable=False)

    # Asset return / end date
    end_date = Column(Date, nullable=True)


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class AssetCreate(BaseModel):
    employee_id: str = Field(min_length=1, max_length=120)

    name: str = Field(min_length=1, max_length=120)

    mail: EmailStr = Field(max_length=254)

    # Multiple asset names separated by commas
    asset: str = Field(min_length=1, max_length=500)

    site: SiteName

    department: str = Field(min_length=1, max_length=120)

    role: str = Field(min_length=1, max_length=120)

    issue_date: date = Field(default_factory=date.today)

    end_date: Optional[date] = None


class AssetUpdate(BaseModel):
    employee_id: Optional[str] = Field(
        default=None, min_length=1, max_length=120
    )

    name: Optional[str] = Field(
        default=None, min_length=1, max_length=120
    )

    mail: Optional[EmailStr] = Field(
        default=None, max_length=254
    )

    asset: Optional[str] = Field(
        default=None, min_length=1, max_length=500
    )

    site: Optional[SiteName] = None

    department: Optional[str] = Field(
        default=None, min_length=1, max_length=120
    )

    role: Optional[str] = Field(
        default=None, min_length=1, max_length=120
    )

    issue_date: Optional[date] = None

    end_date: Optional[date] = None


# ==========================================
# HELPERS
# ==========================================

def normalize(value):
    return " ".join(
        str(value or "")
        .lower()
        .replace("_", " ")
        .replace("-", " ")
        .split()
    )


def validate_assets(value):
    if not isinstance(value, str):
        raise ValueError("Asset must be provided as text")

    assets = [
        item.strip()
        for item in value.split(",")
        if item.strip()
    ]

    if not assets:
        raise ValueError("Select at least one asset")

    if len(assets) != len(set(assets)):
        raise ValueError("Duplicate asset names are not allowed")

    invalid = [
        item for item in assets
        if item not in ASSET_VALUES
    ]

    if invalid:
        raise ValueError(
            "Invalid asset type(s): " + ", ".join(invalid)
        )

    return ", ".join(assets)


def validate_dates(issue_date, end_date):
    if issue_date and end_date and end_date < issue_date:
        raise ValueError(
            "End date cannot be earlier than issue date"
        )


def require_it_support(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    department = (
        db.get(Department, user.department_id)
        if user.department_id
        else None
    )

    if (
        not user.is_active
        or normalize(user.role) == "employee"
        or department is None
        or not any(
            normalize(value) in {"it", "it support"}
            for value in (department.code, department.name)
        )
    ):
        raise HTTPException(
            status_code=403,
            detail="IT Support staff access required",
        )


router = APIRouter(
    prefix="/it-assets",
    tags=["IT Assets"],
    dependencies=[Depends(require_it_support)],
)


# ==========================================
# SERIALIZE
# ==========================================

def serialize(row):
    return {
        "id": row.id,
        "employee_id": row.employee_id,
        "name": row.username,
        "username": row.username,
        "mail": row.mail,
        "asset": row.asset,
        "site": row.site,
        "department": row.department,
        "role": row.role,
        "issue_date": (
            row.issue_date.isoformat()
            if row.issue_date else None
        ),
        "end_date": (
            row.end_date.isoformat()
            if row.end_date else None
        ),
    }


# ==========================================
# CREATE ASSET
# ==========================================

def make_issue(body):
    values = {
        key: str(getattr(body, key)).strip()
        for key in COLUMNS
    }

    for key, value in values.items():
        if not value:
            raise ValueError(f"{key} is required")

    values["asset"] = validate_assets(values["asset"])

    values["username"] = values.pop("name")

    validate_dates(body.issue_date, body.end_date)

    return AssetIssue(
        **values,
        issue_date=body.issue_date,
        end_date=body.end_date,
    )


def save_rows(db, rows):
    try:
        db.add_all(rows)
        db.flush()

        records = [serialize(row) for row in rows]

        db.commit()

        return records

    except Exception:
        db.rollback()
        raise


# ==========================================
# GET ASSET REGISTER
# ==========================================

@router.get("")
def register(db: Session = Depends(get_db)):
    rows = (
        db.query(AssetIssue)
        .order_by(AssetIssue.id.desc())
        .all()
    )

    return {
        "sites": get_args(SiteName),
        "types": ASSET_VALUES,
        "records": [serialize(row) for row in rows],
    }


# ==========================================
# CREATE ASSET API
# ==========================================

@router.post("", status_code=201)
def create_asset(
    body: AssetCreate,
    db: Session = Depends(get_db),
):
    try:
        row = make_issue(body)

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    return save_rows(db, [row])[0]


# ==========================================
# EDIT / UPDATE ASSET API
# ==========================================

@router.patch("/{asset_id}")
def update_asset(
    asset_id: int,
    body: AssetUpdate,
    db: Session = Depends(get_db),
):
    row = db.get(AssetIssue, asset_id)

    if not row:
        raise HTTPException(
            status_code=404,
            detail="Asset record not found",
        )

    changes = body.dict(exclude_unset=True)

    if not changes:
        raise HTTPException(
            status_code=422,
            detail="No changes provided",
        )

    try:
        # Employee name maps to database username
        if "name" in changes:
            name = changes.pop("name")

            if name is None or not name.strip():
                raise ValueError("Employee name is required")

            row.username = name.strip()

        # Validate and update multiple assets
        if "asset" in changes:
            if changes["asset"] is None:
                raise ValueError("Asset is required")

            row.asset = validate_assets(changes.pop("asset"))

        # Update other fields
        mapping = {
            "employee_id": "employee_id",
            "mail": "mail",
            "site": "site",
            "department": "department",
            "role": "role",
            "issue_date": "issue_date",
            "end_date": "end_date",
        }

        for field, value in changes.items():
            if field not in mapping:
                continue

            if field != "end_date" and value is None:
                raise ValueError(f"{field} cannot be empty")

            if isinstance(value, str):
                value = value.strip()

                if not value:
                    raise ValueError(f"{field} cannot be empty")

            setattr(row, mapping[field], value)

        validate_dates(row.issue_date, row.end_date)

        db.commit()
        db.refresh(row)

        return serialize(row)

    except ValueError as exc:
        db.rollback()

        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    except Exception:
        db.rollback()
        raise


# ==========================================
# READ EXCEL
# ==========================================

def read_excel(content):
    with ZipFile(BytesIO(content)) as archive:
        expanded_size = sum(
            entry.file_size
            for entry in archive.infolist()
        )

        if expanded_size > 20_000_000:
            raise ValueError(
                "Workbook is too large after opening"
            )

    workbook = load_workbook(
        BytesIO(content),
        read_only=True,
        data_only=False,
    )

    try:
        sheet = workbook.worksheets[0]
        sheet.reset_dimensions()

        worksheet_rows = sheet.iter_rows(values_only=True)

        headers = [
            str(value or "").strip().lower()
            for value in next(worksheet_rows, ())
        ]

        if any(headers.count(key) != 1 for key in COLUMNS):
            raise ValueError(
                "Include each header exactly once: "
                + ", ".join(COLUMNS)
            )

        indexes = {
            key: headers.index(key)
            for key in COLUMNS
        }

        issues = []

        for number, cells in enumerate(
            worksheet_rows,
            start=2,
        ):
            if number > 5001:
                raise ValueError(
                    "Use at most 5,000 worksheet rows below the header"
                )

            if all(value is None for value in cells):
                continue

            values = {}

            for key, index in indexes.items():
                value = (
                    cells[index]
                    if index < len(cells)
                    else None
                )

                values[key] = (
                    ""
                    if value is None
                    else str(value).strip()
                )

            try:
                issues.append(
                    make_issue(AssetCreate(**values))
                )

            except ValidationError as exc:
                first = exc.errors()[0]
                field = first["loc"][0]

                raise ValueError(
                    f"Excel row {number}, {field}: {first['msg']}"
                ) from exc

            except ValueError as exc:
                raise ValueError(
                    f"Excel row {number}: {exc}"
                ) from exc

        if not issues:
            raise ValueError(
                "The first worksheet contains no asset rows"
            )

        return issues

    finally:
        workbook.close()


# ==========================================
# IMPORT EXCEL API
# ==========================================

@router.post("/import", status_code=201)
def import_assets(
    file: UploadFile,
    db: Session = Depends(get_db),
):
    if not (file.filename or "").lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=422,
            detail="Choose an .xlsx workbook",
        )

    content = file.file.read(5_000_001)

    if len(content) > 5_000_000:
        raise HTTPException(
            status_code=413,
            detail="Maximum upload size is 5 MB",
        )

    try:
        rows = read_excel(content)

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail="Unable to read the workbook. Upload a valid .xlsx file.",
        ) from exc

    return {
        "records": save_rows(db, rows)
    }
