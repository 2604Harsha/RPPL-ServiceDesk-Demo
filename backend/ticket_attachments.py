"""Shared ticket attachment storage, including optional email intake support."""
import logging
from pathlib import PurePosixPath

from fastapi import HTTPException
from models import TicketAttachment

logger = logging.getLogger(__name__)
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
MAX_ATTACHMENTS_PER_TICKET = 10
ALLOWED_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp",
    ".txt", ".csv", ".xls", ".xlsx", ".doc", ".docx",
    ".ppt", ".pptx", ".log",
}


def add_ticket_attachment(db, ticket_id, filename, content, *, content_type=None,
                          source="Portal", uploaded_by=None):
    """Store a single attachment. The caller authorizes the ticket and commits."""
    name = str(filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    name = "".join(char for char in name if char.isprintable()).strip()
    if not name or len(name) > 255:
        raise HTTPException(400, "Invalid attachment filename")
    if PurePosixPath(name).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(415, "Unsupported attachment type")
    if not content:
        raise HTTPException(400, "Attachment is empty")
    if len(content) > MAX_ATTACHMENT_BYTES:
        raise HTTPException(413, "Attachment exceeds the 10 MB limit")

    count = db.query(TicketAttachment.id).filter_by(ticket_id=ticket_id).count()
    if count >= MAX_ATTACHMENTS_PER_TICKET:
        raise HTTPException(400, "Maximum 10 attachments per ticket")

    media_type = str(content_type or "application/octet-stream").split(";", 1)[0]
    media_type = media_type.strip().lower()[:150] or "application/octet-stream"
    attachment = TicketAttachment(
        ticket_id=ticket_id, filename=name, content=content,
        content_type=media_type, size_bytes=len(content),
        source=source, uploaded_by=uploaded_by,
    )
    db.add(attachment)
    db.flush()
    return attachment


def add_email_attachments(db, ticket_id, parsed_message):
    """Call once on a newly created SAP email ticket, before the ticket commit.

    parsed_message must be the original email.message.Message / EmailMessage
    containing the MIME attachment parts, not just the extracted body string.
    Decide SAP applicability in the caller. Returns number of stored files.
    """
    stored = 0
    for part in parsed_message.walk():
        filename = part.get_filename()
        if part.is_multipart() or not filename:
            continue
        content = part.get_payload(decode=True)
        if not isinstance(content, bytes):
            continue
        try:
            add_ticket_attachment(
                db, ticket_id, filename, content,
                content_type=part.get_content_type(), source="Email",
            )
            stored += 1
        except HTTPException as exc:
            # Do not lose an entire email ticket because an attachment exceeds
            # the configured limits or has an unsupported extension.
            logger.warning("Email attachment skipped on ticket %s: %s", ticket_id, exc.detail)
    return stored
