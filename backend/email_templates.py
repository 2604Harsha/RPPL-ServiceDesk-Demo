import os

from html import escape
from html.parser import HTMLParser
from datetime import datetime
from urllib.parse import urlsplit


# ============================================================
# COMPANY CONFIGURATION
# ============================================================

COMPANY_NAME = "Rithwik Projects Pvt. Ltd."
PORTAL_NAME = "RPPL Service Desk"

SUPPORT_EMAIL = (
    os.getenv("SUPPORT_TICKET_EMAIL")
    or "supportticket@rithwikprojects.com"
)


# ============================================================
# PROFESSIONAL EMAIL COLOR PALETTE
# ============================================================

PRIMARY = "#172554"
SECONDARY = "#4f46e5"

NAVY = "#0f172a"
DARK_BLUE = "#172554"

BLUE = "#2563eb"
GREEN = "#047857"
PURPLE = "#4338ca"
ORANGE = "#b45309"
RED = "#b91c1c"
CYAN = "#0891b2"

HEADING = "#17233d"
TEXT = "#334155"
MUTED = "#64748b"

BACKGROUND = "#f1f5f9"
SURFACE = "#ffffff"
BORDER = "#e2e8f0"

FONT = "Arial, Helvetica, sans-serif"


# ============================================================
# STATUS COLORS
# ============================================================

STATUS_COLORS = {
    "new": ("#1d4ed8", "#eff6ff"),
    "assigned": ("#6d28d9", "#f5f3ff"),
    "in progress": ("#0e7490", "#ecfeff"),
    "pending user": ("#c2410c", "#fff7ed"),
    "on hold": ("#b45309", "#fffbeb"),
    "resolved": ("#047857", "#ecfdf5"),
    "closed": ("#475569", "#f1f5f9"),
    "reopened": ("#be123c", "#fff1f2"),
    "archived": ("#64748b", "#f1f5f9"),
    "active": ("#047857", "#ecfdf5"),
    "inactive": ("#64748b", "#f1f5f9"),
}


# ============================================================
# PRIORITY COLORS
# ============================================================

PRIORITY_COLORS = {
    "critical": ("#be123c", "#fff1f2"),
    "urgent": ("#b91c1c", "#fef2f2"),
    "high": ("#c2410c", "#fff7ed"),
    "medium": ("#b45309", "#fffbeb"),
    "normal": ("#4338ca", "#eef2ff"),
    "low": ("#047857", "#ecfdf5"),
}


# ============================================================
# SAFE HTML
# ============================================================

def safe(value):

    return escape(
        str(value if value is not None else ""),
        quote=True
    )


# ============================================================
# SAFE COLOR
# ============================================================

def safe_color(value, default=PRIMARY):

    value = str(value or "").strip()

    if (
        len(value) in (4, 7)
        and value.startswith("#")
        and all(
            character in "0123456789abcdefABCDEF"
            for character in value[1:]
        )
    ):
        return value

    return default


# ============================================================
# SAFE LINK
# ============================================================

def safe_link(link):

    if not link:
        return ""

    link = str(link).strip()

    try:

        parsed = urlsplit(link)

        if (
            parsed.scheme.lower() in ("http", "https")
            and parsed.hostname
            and not parsed.username
            and not parsed.password
        ):
            return link

    except ValueError:
        pass

    return ""


# ============================================================
# DISPLAY VALUE
# ============================================================

def display_value(value):

    if value is None or value == "":
        return "&mdash;"

    return safe(value)


# ============================================================
# COMMON PARAGRAPH
# ============================================================

def paragraph(content, margin="0 0 14px"):

    return f"""
    <p style="
        margin:{margin};
        font-family:{FONT};
        color:{TEXT};
        font-size:14px;
        line-height:23px;
        mso-line-height-rule:exactly;
    ">
        {content}
    </p>
    """


# ============================================================
# GREETING
# ============================================================

def greeting(name):

    return f"""
    <p style="
        margin:0 0 18px;
        font-family:{FONT};
        color:{HEADING};
        font-size:14px;
        line-height:22px;
    ">
        Dear <strong>{safe(name or "Employee")}</strong>,
    </p>
    """


# ============================================================
# OUTLOOK COMPATIBLE EMAIL BUTTON
# ============================================================

def email_button(label, link, color=BLUE):

    link = safe_link(link)

    if not link:
        return ""

    color = safe_color(color, BLUE)

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td align="center"
                style="padding:22px 0 18px;">

                <!--[if mso]>

                <v:roundrect
                    xmlns:v="urn:schemas-microsoft-com:vml"
                    xmlns:w="urn:schemas-microsoft-com:office:word"
                    href="{safe(link)}"
                    style="
                        height:48px;
                        v-text-anchor:middle;
                        width:260px;
                    "
                    arcsize="12%"
                    stroked="f"
                    fillcolor="{color}">

                    <w:anchorlock/>

                    <center style="
                        color:#ffffff;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:14px;
                        font-weight:bold;
                    ">
                        {safe(label)}
                    </center>

                </v:roundrect>

                <![endif]-->

                <!--[if !mso]><!-->

                <a href="{safe(link)}"
                   target="_blank"
                   rel="noopener noreferrer"
                   class="email-action-button"
                   style="
                       display:inline-block;
                       width:260px;
                       max-width:100%;
                       background-color:{color};
                       color:#ffffff;
                       border-radius:8px;
                       font-family:{FONT};
                       font-size:14px;
                       font-weight:bold;
                       line-height:48px;
                       text-align:center;
                       text-decoration:none;
                       -webkit-text-size-adjust:none;
                       mso-hide:all;
                   ">

                    {safe(label)}

                </a>

                <!--<![endif]-->

            </td>

        </tr>

    </table>
    """


# ============================================================
# LINK VALIDITY MESSAGE
# ============================================================

def validity_label(message, color=MUTED):

    color = safe_color(color, MUTED)

    return f"""
    <p style="
        margin:0 0 20px;
        color:{color};
        font-family:{FONT};
        font-size:12px;
        font-weight:bold;
        line-height:19px;
        text-align:center;
    ">
        {safe(message)}
    </p>
    """


# ============================================================
# FALLBACK LINK
# ============================================================

def fallback_link(link):

    link = safe_link(link)

    if not link:
        return ""

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td style="
                padding:10px 0 18px;
                font-family:{FONT};
                font-size:12px;
                line-height:19px;
                color:{MUTED};
            ">

                If the button does not work,
                <a href="{safe(link)}"
                   target="_blank"
                   style="
                       color:{BLUE};
                       font-weight:bold;
                       text-decoration:underline;
                   ">
                    open this link in your browser.
                </a>

            </td>

        </tr>

    </table>
    """


# ============================================================
# STATUS AND PRIORITY BADGES
# ============================================================

def email_badge(value, badge_type="status"):

    normalized = str(
        value or ""
    ).strip().lower()

    colors = (
        PRIORITY_COLORS
        if badge_type == "priority"
        else STATUS_COLORS
    )

    color, background = colors.get(
        normalized,
        ("#475569", "#f1f5f9")
    )

    return f"""
    <span style="
        background-color:{background};
        color:{color};
        font-family:{FONT};
        font-size:12px;
        font-weight:bold;
        line-height:20px;
        padding:4px 8px;
        border-radius:4px;
    ">
        {display_value(value)}
    </span>
    """


# ============================================================
# TICKET AND EMPLOYEE DETAILS TABLE
# ============================================================

def details_table(
    details,
    heading="TICKET INFORMATION",
    accent_color=PRIMARY
):

    accent_color = safe_color(accent_color)

    rows = []

    items = list(details.items())

    for index, (label, value) in enumerate(items):

        normalized_label = str(
            label
        ).strip().lower()

        background = (
            "#ffffff"
            if index % 2 == 0
            else "#f8fafc"
        )

        border_bottom = (
            "1px solid #e2e8f0"
            if index < len(items) - 1
            else "0"
        )

        if normalized_label == "status":

            formatted_value = email_badge(
                value,
                "status"
            )

        elif normalized_label == "priority":

            formatted_value = email_badge(
                value,
                "priority"
            )

        elif normalized_label in (
            "ticket id",
            "employee id"
        ):

            formatted_value = f"""
            <strong style="color:{accent_color};">
                {display_value(value)}
            </strong>
            """

        else:

            formatted_value = display_value(value)

        rows.append(f"""
        <tr>

            <td width="35%"
                valign="top"
                bgcolor="{background}"
                style="
                    width:35%;
                    padding:12px 14px;
                    background-color:{background};
                    border-bottom:{border_bottom};
                    font-family:{FONT};
                    color:{MUTED};
                    font-size:12px;
                    font-weight:bold;
                    line-height:19px;
                ">

                {safe(label)}

            </td>

            <td valign="top"
                bgcolor="{background}"
                style="
                    padding:12px 14px;
                    background-color:{background};
                    border-bottom:{border_bottom};
                    font-family:{FONT};
                    color:{HEADING};
                    font-size:13px;
                    font-weight:normal;
                    line-height:20px;
                    word-break:break-word;
                ">

                {formatted_value}

            </td>

        </tr>
        """)

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td style="padding:8px 0 20px;">

                <table width="100%"
                       cellspacing="0"
                       cellpadding="0"
                       border="0"
                       class="details-table"
                       style="
                           width:100%;
                           border:1px solid {BORDER};
                           border-collapse:collapse;
                       ">

                    <tr>

                        <th colspan="2"
                            align="left"
                            bgcolor="#eef2ff"
                            style="
                                padding:13px 14px;
                                background-color:#eef2ff;
                                border-bottom:1px solid #dbe3ef;
                                color:{accent_color};
                                font-family:{FONT};
                                font-size:11px;
                                font-weight:bold;
                                letter-spacing:0.7px;
                                line-height:18px;
                            ">

                            {safe(heading)}

                        </th>

                    </tr>

                    {"".join(rows)}

                </table>

            </td>

        </tr>

    </table>
    """


# ============================================================
# INFORMATION AND SECURITY BOX
# ============================================================

def information_box(
    title,
    message,
    color=BLUE,
    background="#eff6ff"
):

    color = safe_color(color, BLUE)

    background = safe_color(
        background,
        "#eff6ff"
    )

    formatted_message = safe(
        message
    ).replace("\n", "<br>")

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td style="padding:8px 0 18px;">

                <table role="presentation"
                       width="100%"
                       cellspacing="0"
                       cellpadding="0"
                       border="0">

                    <tr>

                        <td width="4"
                            bgcolor="{color}"
                            style="
                                width:4px;
                                background-color:{color};
                                font-size:1px;
                            ">

                            &nbsp;

                        </td>

                        <td bgcolor="{background}"
                            style="
                                background-color:{background};
                                padding:15px 17px;
                                font-family:{FONT};
                            ">

                            <p style="
                                margin:0 0 7px;
                                color:{color};
                                font-size:13px;
                                font-weight:bold;
                                line-height:20px;
                            ">

                                {safe(title)}

                            </p>

                            <p style="
                                margin:0;
                                color:{TEXT};
                                font-size:13px;
                                line-height:21px;
                            ">

                                {formatted_message}

                            </p>

                        </td>

                    </tr>

                </table>

            </td>

        </tr>

    </table>
    """


# ============================================================
# ACCOUNT FEATURES LIST
# ============================================================

def feature_list(features, color=BLUE):

    color = safe_color(color, BLUE)

    rows = []

    for feature in features:

        rows.append(f"""
        <tr>

            <td width="24"
                valign="top"
                style="
                    width:24px;
                    padding:6px 0;
                    color:{color};
                    font-size:14px;
                    font-weight:bold;
                    line-height:21px;
                ">

                &#10003;

            </td>

            <td style="
                padding:6px 0;
                color:{TEXT};
                font-family:{FONT};
                font-size:13px;
                line-height:21px;
            ">

                {safe(feature)}

            </td>

        </tr>
        """)

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td style="padding:0 0 18px;">

                <table role="presentation"
                       width="100%"
                       cellspacing="0"
                       cellpadding="0"
                       border="0"
                       bgcolor="#f8fafc"
                       style="
                           background-color:#f8fafc;
                           border:1px solid {BORDER};
                       ">

                    <tr>

                        <td style="padding:12px 16px;">

                            <table role="presentation"
                                   width="100%"
                                   cellspacing="0"
                                   cellpadding="0"
                                   border="0">

                                {"".join(rows)}

                            </table>

                        </td>

                    </tr>

                </table>

            </td>

        </tr>

    </table>
    """


# ============================================================
# PROFESSIONAL EMAIL SIGNATURE
# ============================================================

def email_signature():

    return f"""
    <table role="presentation"
           width="100%"
           cellspacing="0"
           cellpadding="0"
           border="0">

        <tr>

            <td style="padding-top:10px;">

                <table role="presentation"
                       width="100%"
                       cellspacing="0"
                       cellpadding="0"
                       border="0">

                    <tr>

                        <td style="
                            padding-top:18px;
                            border-top:1px solid {BORDER};
                            font-family:{FONT};
                        ">

                            <p style="
                                margin:0 0 5px;
                                color:{TEXT};
                                font-size:13px;
                                line-height:20px;
                            ">

                                Regards,

                            </p>

                            <p style="
                                margin:0;
                                color:{PRIMARY};
                                font-size:14px;
                                font-weight:bold;
                                line-height:22px;
                            ">

                                {safe(PORTAL_NAME)}

                            </p>

                            <p style="
                                margin:0;
                                color:{MUTED};
                                font-size:12px;
                                line-height:20px;
                            ">

                                {safe(COMPANY_NAME)}

                            </p>

                        </td>

                    </tr>

                </table>

            </td>

        </tr>

    </table>
    """


# ============================================================
# COMMON OUTLOOK COMPATIBLE EMAIL TEMPLATE
# ============================================================

def base_email_template(
    title,
    subtitle,
    content,
    accent_color=PRIMARY,
    theme=None
):

    year = datetime.now().year

    accent_color = safe_color(accent_color)

    return f"""
<!DOCTYPE html>

<html lang="en"
      xmlns:v="urn:schemas-microsoft-com:vml"
      xmlns:o="urn:schemas-microsoft-com:office:office">

<head>

    <meta charset="UTF-8">

    <meta name="viewport"
          content="width=device-width, initial-scale=1.0">

    <meta name="x-apple-disable-message-reformatting">

    <meta name="color-scheme" content="light">

    <meta name="supported-color-schemes" content="light">

    <title>{safe(title)}</title>


    <!-- OUTLOOK DISPLAY SETTINGS -->

    <!--[if mso]>

    <xml>

        <o:OfficeDocumentSettings>

            <o:AllowPNG/>

            <o:PixelsPerInch>96</o:PixelsPerInch>

        </o:OfficeDocumentSettings>

    </xml>

    <![endif]-->


    <!-- RESPONSIVE EMAIL CSS -->

    <style type="text/css">

        body {{
            margin:0 !important;
            padding:0 !important;
            width:100% !important;
            background-color:{BACKGROUND};
            font-family:{FONT};
            -webkit-text-size-adjust:100%;
            -ms-text-size-adjust:100%;
        }}

        table {{
            mso-table-lspace:0pt;
            mso-table-rspace:0pt;
        }}

        td {{
            mso-line-height-rule:exactly;
        }}

        a {{
            color:{BLUE};
        }}

        img {{
            border:0;
            outline:none;
            text-decoration:none;
        }}

        .email-action-button:hover {{
            opacity:0.90;
        }}

        @media only screen and (max-width:640px) {{

            .email-wrapper {{
                padding:12px 8px !important;
            }}

            .email-container {{
                width:100% !important;
                max-width:100% !important;
            }}

            .email-header {{
                padding:22px 20px !important;
            }}

            .email-title {{
                padding:22px 20px 15px !important;
            }}

            .email-content {{
                padding:15px 20px 24px !important;
            }}

            .brand-title {{
                font-size:22px !important;
                line-height:28px !important;
            }}

            .message-title {{
                font-size:20px !important;
                line-height:27px !important;
            }}

            .details-table td {{
                padding:10px 9px !important;
                font-size:12px !important;
            }}

            .email-footer {{
                padding:22px 15px !important;
            }}

            .email-action-button {{
                width:100% !important;
                max-width:260px !important;
            }}

        }}

    </style>

</head>


<body style="
    margin:0;
    padding:0;
    background-color:{BACKGROUND};
    font-family:{FONT};
    color:{TEXT};
">


<!-- HIDDEN EMAIL PREVIEW -->

<div style="
    display:none;
    visibility:hidden;
    opacity:0;
    overflow:hidden;
    max-height:0;
    max-width:0;
    font-size:1px;
    line-height:1px;
    mso-hide:all;
">

    {safe(subtitle)}

</div>


<!-- OUTER EMAIL WRAPPER -->

<table role="presentation"
       width="100%"
       cellspacing="0"
       cellpadding="0"
       border="0"
       bgcolor="{BACKGROUND}"
       style="
           width:100%;
           background-color:{BACKGROUND};
       ">

    <tr>

        <td align="center"
            class="email-wrapper"
            style="padding:26px 12px;">


            <!-- OUTLOOK FIXED WIDTH CONTAINER -->

            <!--[if mso]>

            <table role="presentation"
                   width="600"
                   cellspacing="0"
                   cellpadding="0"
                   border="0"
                   align="center">

                <tr>
                    <td>

            <![endif]-->


            <!-- MAIN EMAIL CONTAINER -->

            <table role="presentation"
                   width="600"
                   cellspacing="0"
                   cellpadding="0"
                   border="0"
                   class="email-container"
                   bgcolor="#ffffff"
                   style="
                       width:100%;
                       max-width:600px;
                       background-color:#ffffff;
                       border:1px solid #dbe3ef;
                       border-collapse:collapse;
                   ">


                <!-- COMPANY HEADER -->

                <tr>

                    <td align="left"
                        class="email-header"
                        bgcolor="{PRIMARY}"
                        style="
                            padding:24px 28px;
                            background-color:{PRIMARY};
                        ">

                        <h1 class="brand-title"
                            style="
                                margin:0;
                                color:#ffffff;
                                font-family:{FONT};
                                font-size:25px;
                                font-weight:bold;
                                line-height:33px;
                            ">

                            RPPL Service Desk

                        </h1>

                        <p style="
                            margin:5px 0 0;
                            color:#dbeafe;
                            font-family:{FONT};
                            font-size:12px;
                            line-height:20px;
                        ">

                            {safe(COMPANY_NAME)}

                        </p>

                    </td>

                </tr>


                <!-- HEADER ACCENT STRIP -->

                <tr>

                    <td height="4"
                        bgcolor="{SECONDARY}"
                        style="
                            height:4px;
                            background-color:{SECONDARY};
                            font-size:1px;
                            line-height:4px;
                        ">

                        &nbsp;

                    </td>

                </tr>


                <!-- EMAIL TITLE -->

                <tr>

                    <td class="email-title"
                        style="
                            padding:26px 28px 18px;
                            background-color:#ffffff;
                        ">

                        <table role="presentation"
                               width="100%"
                               cellspacing="0"
                               cellpadding="0"
                               border="0">

                            <tr>

                                <td width="4"
                                    bgcolor="{accent_color}"
                                    style="
                                        width:4px;
                                        background-color:{accent_color};
                                        font-size:1px;
                                    ">

                                    &nbsp;

                                </td>

                                <td style="padding-left:13px;">

                                    <h2 class="message-title"
                                        style="
                                            margin:0 0 6px;
                                            color:{HEADING};
                                            font-family:{FONT};
                                            font-size:22px;
                                            font-weight:bold;
                                            line-height:29px;
                                        ">

                                        {safe(title)}

                                    </h2>

                                    <p style="
                                        margin:0;
                                        color:{MUTED};
                                        font-family:{FONT};
                                        font-size:13px;
                                        line-height:21px;
                                    ">

                                        {safe(subtitle)}

                                    </p>

                                </td>

                            </tr>

                        </table>

                    </td>

                </tr>


                <!-- TITLE DIVIDER -->

                <tr>

                    <td style="padding:0 28px;">

                        <table role="presentation"
                               width="100%"
                               cellspacing="0"
                               cellpadding="0"
                               border="0">

                            <tr>

                                <td height="1"
                                    bgcolor="{BORDER}"
                                    style="
                                        height:1px;
                                        background-color:{BORDER};
                                        font-size:1px;
                                        line-height:1px;
                                    ">

                                    &nbsp;

                                </td>

                            </tr>

                        </table>

                    </td>

                </tr>


                <!-- EMAIL CONTENT -->

                <tr>

                    <td class="email-content"
                        style="
                            padding:22px 28px 28px;
                            color:{TEXT};
                            font-family:{FONT};
                            font-size:14px;
                            line-height:23px;
                        ">

                        {content}

                        {email_signature()}

                    </td>

                </tr>


                <!-- EMAIL FOOTER -->

                <tr>

                    <td align="center"
                        class="email-footer"
                        bgcolor="#f8fafc"
                        style="
                            padding:22px 20px;
                            background-color:#f8fafc;
                            border-top:1px solid {BORDER};
                            font-family:{FONT};
                        ">

                        <p style="
                            margin:0 0 7px;
                            color:{HEADING};
                            font-size:13px;
                            font-weight:bold;
                            line-height:20px;
                        ">

                            Need assistance?

                        </p>

                        <p style="
                            margin:0 0 12px;
                            color:{MUTED};
                            font-size:12px;
                            line-height:19px;
                        ">

                            Contact our Service Desk team.

                        </p>

                        <a href="mailto:{safe(SUPPORT_EMAIL)}"
                           style="
                               color:{BLUE};
                               font-size:12px;
                               font-weight:bold;
                               line-height:20px;
                               text-decoration:underline;
                               word-break:break-word;
                           ">

                            {safe(SUPPORT_EMAIL)}

                        </a>

                        <p style="
                            margin:18px 0 5px;
                            color:{MUTED};
                            font-size:11px;
                            line-height:18px;
                        ">

                            This is an automated
                            system-generated email.

                        </p>

                        <p style="
                            margin:0;
                            color:{MUTED};
                            font-size:11px;
                            line-height:18px;
                        ">

                            &copy; {year}
                            {safe(COMPANY_NAME)}.
                            All rights reserved.

                        </p>

                    </td>

                </tr>

            </table>


            <!--[if mso]>

                    </td>
                </tr>

            </table>

            <![endif]-->


        </td>

    </tr>

</table>

</body>

</html>
"""


# ============================================================
# 1. TICKET CREATED EMAIL
# ============================================================

def ticket_created_template(
    ticket,
    department_name,
    ticket_link=None
):

    details = details_table(

        {
            "Ticket ID": ticket.ticket_number,
            "Department": department_name,
            "Subject": ticket.subject,
            "Category": ticket.category,
            "Status": ticket.status,
            "Priority": ticket.priority,
        },

        heading="TICKET INFORMATION",

        accent_color=BLUE

    )

    content = f"""

        {greeting(ticket.requester_name)}

        {paragraph(
            "Thank you for contacting "
            "<strong>RPPL Service Desk.</strong>"
        )}

        {paragraph(
            "Your support request has been successfully "
            "registered. Please find your ticket "
            "information below."
        )}

        {details}

        {information_box(
            "What happens next?",
            "Our support team will review your request "
            "and provide an update at the earliest "
            "opportunity.",
            BLUE,
            "#eff6ff"
        )}

        {email_button(
            "Open Service Desk",
            ticket_link,
            BLUE
        )}

        {fallback_link(ticket_link)}

        {paragraph(
            "Please retain your Ticket ID for future "
            "reference when communicating with our "
            "support team."
        )}

    """

    return base_email_template(

        title="Ticket Created Successfully",

        subtitle=(
            "Your support request has been registered."
        ),

        content=content,

        accent_color=BLUE,

        theme="created",

    )


# ============================================================
# 2. TICKET RESOLVED EMAIL
# ============================================================

def ticket_resolved_template(
    ticket,
    feedback_link
):

    details = details_table(

        {
            "Ticket ID": ticket.ticket_number,
            "Subject": ticket.subject,
            "Category": ticket.category,
            "Status": "Resolved",
            "Priority": ticket.priority,
        },

        heading="RESOLVED TICKET INFORMATION",

        accent_color=GREEN

    )

    resolution = (
        ticket.resolution_notes
        or "Your support request has been resolved."
    )

    content = f"""

        {greeting(ticket.requester_name)}

        {paragraph(
            "We are pleased to inform you that your "
            "support ticket has been "
            "<strong>successfully resolved.</strong>"
        )}

        {details}

        {information_box(
            "Resolution Details",
            resolution,
            GREEN,
            "#ecfdf5"
        )}

        {paragraph(
            "Your feedback helps us improve our support "
            "services. Please confirm whether your "
            "issue has been resolved and share "
            "your experience."
        )}

        {email_button(
            "Submit Feedback",
            feedback_link,
            GREEN
        )}

        {validity_label(
            "This feedback link is valid for 7 days."
        )}

        {fallback_link(feedback_link)}

        {paragraph(
            "Thank you for using RPPL Service Desk."
        )}

    """

    return base_email_template(

        title="Ticket Resolved Successfully",

        subtitle=(
            "Your support request has been resolved."
        ),

        content=content,

        accent_color=GREEN,

        theme="resolved",

    )


# ============================================================
# 3. ACCOUNT ACTIVATION EMAIL
# ============================================================

def account_activation_template(
    user,
    activation_link
):

    details = details_table(

        {
            "Employee Name": user.full_name,

            "Employee ID": getattr(
                user,
                "employee_id",
                ""
            ),

            "Email Address": user.email,
        },

        heading="YOUR ACCOUNT INFORMATION",

        accent_color=BLUE

    )

    features = feature_list(

        [
            "Raise IT and HR support requests.",

            "Track your ticket status.",

            "Receive ticket updates and notifications.",

            "Submit feedback on support services.",
        ],

        BLUE

    )

    content = f"""

        {greeting(user.full_name)}

        {paragraph(
            "Welcome to "
            "<strong>RPPL Service Desk</strong>, "
            "the centralized support platform of "
            "Rithwik Projects Pvt. Ltd."
        )}

        {paragraph(
            "Your account has been successfully created. "
            "Please activate your account to start "
            "accessing our support services."
        )}

        {details}

        <h3 style="
            margin:4px 0 12px;
            color:{HEADING};
            font-family:{FONT};
            font-size:14px;
            font-weight:bold;
            line-height:22px;
        ">

            What you can do with RPPL Service Desk

        </h3>

        {features}

        {paragraph(
            "Click the button below to create your "
            "password and activate your account."
        )}

        {email_button(
            "Activate Your Account",
            activation_link,
            BLUE
        )}

        {validity_label(
            "Activation link expires in 24 hours."
        )}

        {fallback_link(activation_link)}

        {information_box(
            "Account Security",
            "Create a strong password and never share "
            "your activation link or login credentials "
            "with anyone.",
            BLUE,
            "#eff6ff"
        )}

        {paragraph(
            "For any assistance, please contact IT Support."
        )}

    """

    return base_email_template(

        title="Welcome to RPPL Service Desk",

        subtitle=(
            "Activate your account to get started."
        ),

        content=content,

        accent_color=BLUE,

        theme="activation",

    )


# ============================================================
# 4. PASSWORD RESET EMAIL
# ============================================================

def password_reset_template(
    user,
    reset_link
):

    content = f"""

        {greeting(user.full_name)}

        {paragraph(
            "We received a request to reset your "
            "RPPL Service Desk account password."
        )}

        {paragraph(
            "Click the button below to create "
            "a new password for your account."
        )}

        {email_button(
            "Reset Password",
            reset_link,
            BLUE
        )}

        {validity_label(
            "This password reset link expires in 15 minutes."
        )}

        {information_box(
            "Security Notice",
            "Never share your password or password "
            "reset link with anyone.",
            ORANGE,
            "#fff7ed"
        )}

        {fallback_link(reset_link)}

        {paragraph(
            "If you did not request a password reset, "
            "please ignore this email. Contact IT Support "
            "if you notice any suspicious activity."
        )}

    """

    return base_email_template(

        title="Password Reset Request",

        subtitle=(
            "Securely reset your Service Desk password."
        ),

        content=content,

        accent_color=BLUE,

        theme="reset",

    )


# ============================================================
# HTML TO PLAIN TEXT FALLBACK
# ============================================================

class EmailTextParser(HTMLParser):

    def __init__(self):

        super().__init__(
            convert_charrefs=True
        )

        self.parts = []

        self.skip = 0

        self.links = []

        self.hidden_depth = 0


    def handle_starttag(self, tag, attrs):

        attributes = dict(attrs)

        if tag in (
            "head",
            "style",
            "script"
        ):

            self.skip += 1

        if self.skip:
            return

        style = (
            attributes.get("style") or ""
        ).replace(" ", "").lower()

        if tag == "div":

            if self.hidden_depth:

                self.hidden_depth += 1

            elif (
                "display:none" in style
                or "visibility:hidden" in style
            ):

                self.hidden_depth = 1

        if self.hidden_depth:
            return

        if tag in (
            "p",
            "br",
            "tr",
            "li",
            "h1",
            "h2",
            "h3",
        ):

            self.parts.append("\n")

        if tag == "li":

            self.parts.append("- ")

        if tag == "a":

            self.links.append(

                attributes.get(
                    "href",
                    ""
                )

            )


    def handle_endtag(self, tag):

        if tag in (
            "head",
            "style",
            "script"
        ):

            self.skip = max(
                0,
                self.skip - 1
            )

            return

        if self.skip:
            return

        if self.hidden_depth:

            if tag == "div":

                self.hidden_depth = max(
                    0,
                    self.hidden_depth - 1
                )

            return

        if tag == "a" and self.links:

            link = self.links.pop()

            if link:

                self.parts.append(
                    f"\n{link}\n"
                )

        if tag in (
            "p",
            "tr",
            "li",
            "h1",
            "h2",
            "h3",
        ):

            self.parts.append("\n")

        if tag in (
            "td",
            "th"
        ):

            self.parts.append(" | ")


    def handle_data(self, data):

        if (
            not self.skip
            and not self.hidden_depth
            and data.strip()
        ):

            self.parts.append(
                data.strip() + " "
            )


# ============================================================
# CONVERT HTML EMAIL TO PLAIN TEXT
# ============================================================

def html_to_text(html_body):

    parser = EmailTextParser()

    parser.feed(html_body or "")

    parser.close()

    return "\n".join(

        line.strip(" |")

        for line in "".join(
            parser.parts
        ).splitlines()

        if line.strip(" |")

    )