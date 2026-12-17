import logging
import os
import uuid
import base64
import time
import threading

from datetime import datetime, timedelta, timezone
from email.message import EmailMessage as SMTPMessage
from email.utils import formatdate

import requests

from dotenv import load_dotenv
from sqlalchemy import func

load_dotenv()

from models import (
    Department,
    SubDepartment,
    EmailMessage,
    EmailOutbox,
    FeedbackToken,
    PasswordToken,
    Ticket,
    TicketHistory,
    User,
)

from security import generate_token, hash_token

from email_templates import (
    ticket_created_template,
    ticket_resolved_template,
    account_activation_template,
    password_reset_template,
    html_to_text,
)


logger = logging.getLogger(__name__)


# ============================================================
# ENVIRONMENT CONFIGURATION
# ============================================================

MAILBOX = os.getenv(
    "MAILBOX", ""
).strip().lower()

EMAIL_PASSWORD = "".join(
    os.getenv("EMAIL_PASSWORD", "").split()
)

SMTP_HOST = os.getenv(
    "SMTP_HOST", "smtp.gmail.com"
).strip()

SMTP_PORT = int(
    os.getenv("SMTP_PORT", "587").strip()
)

EMAIL_FROM = (
    os.getenv("EMAIL_FROM") or MAILBOX
).strip()

EMAIL_PROVIDER = os.getenv(
    "EMAIL_PROVIDER", "gmail_api"
).strip().lower()

GMAIL_CLIENT_ID = os.getenv(
    "GMAIL_CLIENT_ID", ""
).strip()

GMAIL_CLIENT_SECRET = os.getenv(
    "GMAIL_CLIENT_SECRET", ""
).strip()

GMAIL_REFRESH_TOKEN = os.getenv(
    "GMAIL_REFRESH_TOKEN", ""
).strip()

FRONTEND_URL = (
    os.getenv("FRONTEND_URL")
    or "http://localhost:5173"
).strip().rstrip("/")

SUPPORT_TICKET_EMAIL = (
    os.getenv("SUPPORT_TICKET_EMAIL")
    or "supportticket@rithwikprojects.com"
).strip().lower()

IT_EMAIL = (
    os.getenv("IT_EMAIL")
    or "itsupport@rithwikprojects.com"
).strip().lower()

HR_EMAIL = (
    os.getenv("HR_EMAIL")
    or "hr@rithwikprojects.com"
).strip().lower()

ALLOW_ALL_SENDERS = (
    os.getenv("ALLOW_ALL_SENDERS", "false")
).strip().lower() == "true"

ALLOWED_DOMAINS = {
    domain.strip().lower()
    for domain in (
        os.getenv("ALLOWED_EMAIL_DOMAIN")
        or "rithwikprojects.com"
    ).split(",")
    if domain.strip()
}

ALLOWED_TEST_EMAILS = {
    address.strip().lower()
    for address in (
        os.getenv("ALLOWED_TEST_EMAILS") or ""
    ).split(",")
    if address.strip()
}


# ============================================================
# DEPARTMENT CATEGORIES
# ============================================================

from department_services import (CATEGORIES, normalize_department, normalize_sap_module, identify_sap_category, get_sap_module_from_category)

SAP_EMAIL = os.getenv("SAP_EMAIL", "").strip().lower()


# ============================================================
# GMAIL CUSTOM EXCEPTIONS
# ============================================================

class GmailOAuthError(RuntimeError):
    pass


class GmailAuthenticationError(GmailOAuthError):
    pass


# ============================================================
# GMAIL ACCESS TOKEN CACHE
# ============================================================

_gmail_access_token = None
_gmail_token_expires_at = 0.0
_gmail_token_lock = threading.Lock()


def invalidate_gmail_access_token(token=None):

    global _gmail_access_token
    global _gmail_token_expires_at

    with _gmail_token_lock:

        if token is None or token == _gmail_access_token:

            _gmail_access_token = None
            _gmail_token_expires_at = 0.0


# ============================================================
# DATE AND SENDER VALIDATION
# ============================================================

def now():

    return datetime.now(timezone.utc)


def is_allowed_sender(sender):

    address = (sender or "").strip().lower()

    local_part, separator, domain = address.rpartition("@")

    if not separator or not local_part or not domain:
        return False

    return (
        ALLOW_ALL_SENDERS
        or address in ALLOWED_TEST_EMAILS
        or domain in ALLOWED_DOMAINS
    )


# ============================================================
# GMAIL API - GET ACCESS TOKEN
# ============================================================

def get_gmail_access_token():

    global _gmail_access_token
    global _gmail_token_expires_at

    required_settings = {

        "MAILBOX": MAILBOX,

        "GMAIL_CLIENT_ID": GMAIL_CLIENT_ID,

        "GMAIL_CLIENT_SECRET": GMAIL_CLIENT_SECRET,

        "GMAIL_REFRESH_TOKEN": GMAIL_REFRESH_TOKEN,

    }

    missing_settings = [
        name
        for name, value in required_settings.items()
        if not value
    ]

    if missing_settings:

        raise GmailAuthenticationError(
            "Missing Gmail API environment variables: "
            + ", ".join(missing_settings)
        )

    with _gmail_token_lock:

        # Reuse cached access token

        if (
            _gmail_access_token
            and time.monotonic() < _gmail_token_expires_at
        ):

            return _gmail_access_token

        token_url = "https://oauth2.googleapis.com/token"

        payload = {

            "client_id": GMAIL_CLIENT_ID,

            "client_secret": GMAIL_CLIENT_SECRET,

            "refresh_token": GMAIL_REFRESH_TOKEN,

            "grant_type": "refresh_token",

        }

        try:

            response = requests.post(
                token_url,
                data=payload,
                timeout=30,
            )

        except requests.RequestException as exc:

            raise GmailOAuthError(
                "Unable to connect to Google OAuth service"
            ) from exc

        try:

            token_data = response.json()

        except ValueError as exc:

            raise GmailOAuthError(
                f"Invalid Google OAuth response. "
                f"HTTP {response.status_code}"
            ) from exc

        if not isinstance(token_data, dict):

            raise GmailOAuthError(
                "Unexpected Google OAuth response format"
            )

        if not response.ok:

            error_code = token_data.get(
                "error",
                "unknown_error"
            )

            if error_code in (

                "invalid_grant",
                "invalid_client",
                "unauthorized_client",
                "invalid_scope",

            ):

                _gmail_access_token = None
                _gmail_token_expires_at = 0.0

                raise GmailAuthenticationError(
                    f"Gmail OAuth authentication failed: "
                    f"{error_code}. "
                    "Check OAuth credentials and "
                    "generate a new refresh token."
                )

            raise GmailOAuthError(
                f"Gmail OAuth token error: "
                f"HTTP {response.status_code}, "
                f"Code={error_code}"
            )

        access_token = token_data.get("access_token")

        if not access_token:

            raise GmailOAuthError(
                "Google OAuth response did not "
                "contain an access token"
            )

        try:

            expires_in = int(
                token_data.get("expires_in", 3600)
            )

        except (ValueError, TypeError):

            expires_in = 3600

        _gmail_access_token = access_token

        # Refresh token before expiry

        _gmail_token_expires_at = (
            time.monotonic()
            + max(0, expires_in - 60)
        )

        logger.info(
            "Gmail OAuth access token refreshed successfully"
        )

        return _gmail_access_token


# ============================================================
# GMAIL API - SEND HTML AND PLAIN TEXT EMAIL
# ============================================================

def send_gmail_api_email(
    recipient,
    subject,
    body,
):

    recipient = (recipient or "").strip()

    if not recipient:

        raise ValueError(
            "Email recipient is required"
        )

    if not MAILBOX:

        raise GmailAuthenticationError(
            "MAILBOX is not configured"
        )

    if not EMAIL_FROM:

        raise GmailAuthenticationError(
            "EMAIL_FROM is not configured"
        )

    message = SMTPMessage()

    message["From"] = EMAIL_FROM

    message["To"] = recipient

    message["Subject"] = (
        subject or "RPPL Service Desk Notification"
    )

    message["Date"] = formatdate(localtime=True)

    message["Auto-Submitted"] = "auto-generated"

    message["X-RPPL-System"] = "true"

    # ========================================================
    # HTML EMAIL SUPPORT
    # ========================================================

    email_body = body or ""

    is_html = email_body.lstrip().lower().startswith(
        ("<!doctype html", "<html")
    )

    if is_html:

        # Plain-text fallback

        message.set_content(
            html_to_text(email_body)
        )

        # Professional HTML email

        message.add_alternative(
            email_body,
            subtype="html"
        )

    else:

        # Support existing plain-text emails

        message.set_content(email_body)

    # ========================================================
    # ENCODE EMAIL
    # ========================================================

    encoded_message = base64.urlsafe_b64encode(
        message.as_bytes()
    ).decode("utf-8")

    gmail_send_url = (
        "https://gmail.googleapis.com/"
        "gmail/v1/users/me/messages/send"
    )

    payload = {
        "raw": encoded_message,
    }

    # Retry once if Gmail rejects access token

    for attempt in range(2):

        access_token = get_gmail_access_token()

        headers = {

            "Authorization": f"Bearer {access_token}",

            "Content-Type": "application/json",

        }

        try:

            response = requests.post(
                gmail_send_url,
                headers=headers,
                json=payload,
                timeout=30,
            )

        except requests.RequestException as exc:

            raise GmailOAuthError(
                "Gmail API connection failed"
            ) from exc

        if response.status_code == 401:

            invalidate_gmail_access_token(
                access_token
            )

            if attempt == 0:

                logger.warning(
                    "Gmail access token rejected. "
                    "Refreshing access token."
                )

                continue

            raise GmailAuthenticationError(
                "Gmail API rejected the refreshed access token"
            )

        if not response.ok:

            try:

                error_data = response.json()

                error_details = error_data.get(
                    "error", {}
                )

                reasons = {
                    item.get("reason")
                    for item in error_details.get(
                        "errors", []
                    )
                    if isinstance(item, dict)
                }

            except (
                ValueError,
                AttributeError,
                TypeError,
            ):

                reasons = set()

            if (
                response.status_code == 403
                and reasons.intersection({

                    "insufficientPermissions",
                    "authError",
                    "accessNotConfigured",

                })
            ):

                raise GmailAuthenticationError(
                    "Gmail API permission or configuration "
                    "error. Check Gmail API and OAuth scopes."
                )

            raise GmailOAuthError(
                f"Gmail API sending error: "
                f"HTTP {response.status_code}"
            )

        try:

            result = response.json()

        except ValueError:

            # Gmail accepted the request.
            # Do not resend because JSON parsing failed.

            result = {}

        if not isinstance(result, dict):

            result = {}

        logger.info(
            "Email sent successfully using Gmail API. "
            "Recipient=%s MessageID=%s",
            recipient,
            result.get("id"),
        )

        return result

    raise GmailAuthenticationError(
        "Gmail authentication failed"
    )


# ============================================================
# SEND EMAIL - WORKER COMPATIBILITY
# ============================================================

def send_smtp_email(recipient, subject, body):

    """
    Existing email_worker.py calls this function.

    Actual outgoing email delivery uses Gmail API HTTPS.
    Supports both HTML and plain-text emails.
    """

    if EMAIL_PROVIDER not in ("gmail_api", "gmail"):

        raise GmailAuthenticationError(
            f"Unsupported EMAIL_PROVIDER: {EMAIL_PROVIDER}. "
            "Configure EMAIL_PROVIDER=gmail_api."
        )

    return send_gmail_api_email(
        recipient=recipient,
        subject=subject,
        body=body,
    )


# ============================================================
# EMAIL OUTBOX
# ============================================================

def queue_email(
    db,
    recipient,
    subject,
    body,
    ticket_id=None,
):

    if not recipient:

        raise ValueError(
            "Email recipient is required"
        )

    item = EmailOutbox(

        recipient=recipient,

        subject=subject,

        body=body,

        ticket_id=ticket_id,

        status="Pending",

        attempts=0,

    )

    db.add(item)

    return item


# ============================================================
# DEPARTMENT IDENTIFICATION
# ============================================================

def identify_department(db, recipients):

    addresses = {
        address.strip().lower()
        for address in recipients
        if address
    }

    department_codes = set()

    if IT_EMAIL in addresses:

        department_codes.add("IT")

    if HR_EMAIL in addresses:

        department_codes.add("HR")

    if SAP_EMAIL and SAP_EMAIL in addresses:
        department_codes.add("SAP")

    departments = (
        db.query(Department)
        .filter_by(is_active=True)
        .all()
    )

    matches = [
        department
        for department in departments
        if normalize_department(department.code) in department_codes
        or (
            department.email
            and department.email.strip().lower() in addresses
        )
    ]

    if len(matches) == 1:

        return matches[0]

    logger.info(
        "Routing to triage: matched %d active departments",
        len(matches)
    )

    return None


# ============================================================
# AUTOMATIC CATEGORY IDENTIFICATION
# ============================================================

def identify_category(
    department_code,
    subject,
    body
):

    department_code = normalize_department(department_code)
    if department_code == "SAP":
        return identify_sap_category(subject, body)
    content = f"{subject} {body}".lower()

    rules = {

        "IT": [

            (
                "Network & Wi-Fi",
                [
                    "wifi",
                    "wi-fi",
                    "network",
                    "internet",
                    "vpn",
                    "connection",
                ],
            ),

            (
                "Outlook & Email",
                [
                    "outlook",
                    "gmail",
                    "mailbox",
                    "email",
                ],
            ),

            (
                "Access & Password",
                [
                    "password",
                    "access",
                    "login",
                    "locked",
                    "credentials",
                ],
            ),

            (
                "Software Support",
                [
                    "software",
                    "installation",
                    "license",
                    "application",
                    "sap",
                ],
            ),

            (
                "Hardware Support",
                [
                    "laptop",
                    "printer",
                    "desktop",
                    "monitor",
                    "keyboard",
                    "mouse",
                    "computer",
                ],
            ),

            (
                "IT Assets",
                [
                    "asset",
                    "equipment",
                ],
            ),

            (
                "System Errors",
                [
                    "system error",
                    "crash",
                    "system failure",
                    "error",
                ],
            ),

        ],

        "HR": [

            (
                "Payroll & Payslips",
                [
                    "salary",
                    "payroll",
                    "payslip",
                    "salary slip",
                ],
            ),

            (
                "Attendance",
                [
                    "attendance",
                    "punch",
                    "biometric",
                    "regularization",
                ],
            ),

            (
                "Leave Requests",
                [
                    "leave",
                    "vacation",
                    "holiday",
                ],
            ),

            (
                "HR Letters",
                [
                    "letter",
                    "certificate",
                    "experience letter",
                ],
            ),

            (
                "Onboarding",
                [
                    "joining",
                    "onboarding",
                    "new employee",
                ],
            ),

            (
                "Employee Master",
                [
                    "employee details",
                    "employee master",
                    "employee id",
                ],
            ),

            (
                "Exit Clearance",
                [
                    "resignation",
                    "relieving",
                    "exit clearance",
                ],
            ),

        ],

    }

    for category, keywords in rules.get(
        department_code, []
    ):

        if any(
            keyword in content
            for keyword in keywords
        ):

            return category

    return "Unclassified"


# ============================================================
# PRIORITY AND SLA CALCULATION
# ============================================================

def calculate_priority(impact, urgency):

    values = {

        "Low": 1,

        "Medium": 2,

        "High": 3,

    }

    score = (
        values.get(impact, 2)
        * values.get(urgency, 2)
    )

    if score == 9:

        return "Critical"

    if score >= 6:

        return "High"

    if score >= 3:

        return "Medium"

    return "Low"


def calculate_deadline(priority, start=None):

    hours = {

        "Critical": 4,

        "High": 8,

        "Medium": 48,

        "Low": 120,

    }

    return (
        start or now()
    ) + timedelta(
        hours=hours.get(priority, 48)
    )


# ============================================================
# CREATE TICKET FROM EMAIL
# ============================================================

def create_ticket_from_email(
    db,
    sender,
    sender_name,
    recipients,
    cc,
    subject,
    body,
    message_id,
):

    sender = (sender or "").strip().lower()

    recipients = [
        address.strip().lower()
        for address in (recipients or [])
        if address
    ]

    cc = [
        address.strip().lower()
        for address in (cc or [])
        if address
    ]

    subject = (
        (subject or "").strip()
        or "No subject"
    )

    body = body or ""

    # ========================================================
    # VALIDATE SUPPORT EMAIL
    # ========================================================

    if not SUPPORT_TICKET_EMAIL:

        logger.error(
            "SUPPORT_TICKET_EMAIL is not configured"
        )

        return None

    if SUPPORT_TICKET_EMAIL not in recipients + cc:

        logger.info(
            "Support email not found in To or CC"
        )

        return None

    # ========================================================
    # VALIDATE SENDER
    # ========================================================

    if not is_allowed_sender(sender):

        logger.warning(
            "Unauthorized email sender: %s",
            sender
        )

        return None

    # ========================================================
    # PREVENT DUPLICATE TICKETS
    # ========================================================

    existing = (
        db.query(EmailMessage)
        .filter_by(message_id=message_id)
        .first()
    )

    if existing:

        return db.get(
            Ticket,
            existing.ticket_id
        )

    # ========================================================
    # FIND DEPARTMENT
    # ========================================================

    department = identify_department(
        db,
        recipients + cc
    )

    # ========================================================
    # FIND EMPLOYEE
    # ========================================================

    requester = (
        db.query(User)
        .filter(
            func.lower(User.email) == sender
        )
        .first()
    )

    if requester and not requester.is_active:

        department = None

    elif (
        not requester
        and not ALLOW_ALL_SENDERS
        and sender not in ALLOWED_TEST_EMAILS
    ):

        department = None

    code = (
        department.code
        if department
        else "TRIAGE"
    )

    # ========================================================
    # GENERATE TICKET NUMBER
    # ========================================================

    ticket_number = (
        f"RPPL-{code}-"
        f"{uuid.uuid4().hex[:12].upper()}"
    )

    # ========================================================
    # EMPLOYEE DEPARTMENT
    # ========================================================

    employee_department = None

    if requester and requester.department_id:

        employee_dept = db.get(
            Department,
            requester.department_id
        )

        if employee_dept:

            employee_department = employee_dept.name

    # ========================================================
    # CREATE TICKET
    # ========================================================

    category = identify_category(code, subject, body)
    module_id = None
    if department and normalize_department(code) == "SAP":
        module_code = get_sap_module_from_category(category)
        matches = [item for item in db.query(SubDepartment).filter_by(department_id=department.id, is_active=True).all() if module_code and normalize_sap_module(item.name) == module_code]
        if len(matches) == 1:
            module_id = matches[0].id
        else:
            category = "Unclassified"

    ticket = Ticket(
        sub_department_id=module_id,

        ticket_number=ticket_number,

        requester_id=(
            requester.id if requester else None
        ),

        requester_name=(
            requester.full_name
            if requester
            else sender_name or sender
        ),

        requester_email=sender,

        employee_id=(
            requester.employee_id
            if requester
            else None
        ),

        employee_department=employee_department,

        department_id=(
            department.id
            if department
            else None
        ),

        subject=subject[:500],

        description=body,

        category=category,

        confidential=code in ("HR", "TRIAGE"),

        status="New",

        priority="Medium",

        sla_deadline=calculate_deadline("Medium"),

    )

    db.add(ticket)

    db.flush()

    # ========================================================
    # SAVE EMAIL RECORD
    # ========================================================

    db.add(

        EmailMessage(

            ticket_id=ticket.id,

            message_id=message_id,

            sender=sender,

            recipients=", ".join(recipients),

            cc=", ".join(cc),

            subject=ticket.subject,

            body=body,

        )

    )

    # ========================================================
    # SAVE TICKET HISTORY
    # ========================================================

    db.add(

        TicketHistory(

            ticket_id=ticket.id,

            new_status="New",

            remarks="Ticket created from Gmail",

        )

    )

    # ========================================================
    # HTML TICKET CREATION ACKNOWLEDGEMENT
    # ========================================================

    if department:

        acknowledgement = ticket_created_template(

            ticket=ticket,

            department_name=department.name,

            ticket_link=FRONTEND_URL,

        )

        queue_email(

            db,

            recipient=sender,

            subject=(
                f"[{ticket_number}] "
                "Ticket Created Successfully"
            ),

            body=acknowledgement,

            ticket_id=ticket.id,

        )

    # ========================================================
    # COMMIT DATABASE
    # ========================================================

    db.commit()

    db.refresh(ticket)

    logger.info(
        "Created ticket %s for %s",
        ticket.ticket_number,
        code
    )

    return ticket


# ============================================================
# RESOLUTION EMAIL AND FEEDBACK TOKEN
# ============================================================

def queue_resolution_email(db, ticket):

    # Invalidate previous feedback tokens

    db.query(FeedbackToken).filter_by(

        ticket_id=ticket.id,

        used=False,

    ).update(

        {"used": True}

    )

    # Generate new feedback token

    token = generate_token()

    db.add(

        FeedbackToken(

            ticket_id=ticket.id,

            token_hash=hash_token(token),

            expires_at=now() + timedelta(days=7),

        )

    )

    # Generate feedback link

    link = (
        f"{FRONTEND_URL}/feedback?token={token}"
    )

    # ========================================================
    # GENERATE HTML RESOLUTION EMAIL
    # ========================================================

    body = ticket_resolved_template(

        ticket=ticket,

        feedback_link=link,

    )

    # ========================================================
    # QUEUE RESOLUTION EMAIL
    # ========================================================

    queue_email(

        db,

        recipient=ticket.requester_email,

        subject=(
            f"[{ticket.ticket_number}] "
            "Ticket Resolved - Feedback Requested"
        ),

        body=body,

        ticket_id=ticket.id,

    )


# ============================================================
# PASSWORD ACTIVATION AND RESET EMAIL
# ============================================================

def queue_password_link(db, user, purpose):

    # Invalidate previous password tokens

    db.query(PasswordToken).filter_by(

        user_id=user.id,

        used=False,

    ).update(

        {"used": True}

    )

    # Generate secure token

    token = generate_token()

    # ========================================================
    # ACCOUNT ACTIVATION
    # ========================================================

    if purpose == "activation":

        expiry = timedelta(hours=24)

        subject = (
            "Welcome to RPPL Service Desk - "
            "Activate Your Account"
        )

    # ========================================================
    # PASSWORD RESET
    # ========================================================

    else:

        expiry = timedelta(minutes=15)

        subject = (
            "RPPL Service Desk - Password Reset Request"
        )

    # ========================================================
    # SAVE PASSWORD TOKEN
    # ========================================================

    db.add(

        PasswordToken(

            user_id=user.id,

            token_hash=hash_token(token),

            purpose=purpose,

            expires_at=now() + expiry,

        )

    )

    # ========================================================
    # GENERATE SECURE PASSWORD LINK
    # ========================================================

    link = (
        f"{FRONTEND_URL}/reset-password?token={token}"
    )

    # ========================================================
    # SELECT HTML EMAIL TEMPLATE
    # ========================================================

    if purpose == "activation":

        body = account_activation_template(

            user=user,

            activation_link=link,

        )

    else:

        body = password_reset_template(

            user=user,

            reset_link=link,

        )

    # ========================================================
    # QUEUE PASSWORD EMAIL
    # ========================================================

    queue_email(

        db,

        recipient=user.email,

        subject=subject,

        body=body,

    )