from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from database import get_db
from security import get_current_user
from models import Notification, utc_now
from schemas import (
    NotificationListResponse,
    NotificationUnreadCount,
    NotificationActionResponse,
)
from notification_service import (
    notification_query,
    get_notifications,
    get_unread_count,
    clear_user_notifications,
)


# ============================================================
# NOTIFICATION API ROUTER
# ============================================================

def make_notification_router(scoped_tickets):
    router = APIRouter(
        prefix="/api/notifications",
        tags=["Notifications"],
    )

    def require_notification_user(
        user=Depends(get_current_user),
    ):
        if not user.is_active:
            raise HTTPException(
                status_code=403,
                detail="Inactive user",
            )
        return user

    # ========================================================
    # GET CURRENT USER NOTIFICATIONS
    # ========================================================

    @router.get("", response_model=NotificationListResponse)
    def list_notifications(
        response: Response,
        page: int = Query(1, ge=1),
        limit: int = Query(50, ge=1, le=100),
        user=Depends(require_notification_user),
        db: Session = Depends(get_db),
    ):
        # Always fetch current server state, including cleared records'
        # visibility, rather than reusing a cached notification list.
        response.headers["Cache-Control"] = "no-store"

        return get_notifications(
            db=db,
            user=user,
            scoped_tickets=scoped_tickets,
            limit=limit,
            offset=(page - 1) * limit,
        )

    # ========================================================
    # GET UNREAD NOTIFICATION COUNT
    # ========================================================

    @router.get(
        "/unread-count",
        response_model=NotificationUnreadCount,
    )
    def unread_notifications(
        response: Response,
        user=Depends(require_notification_user),
        db: Session = Depends(get_db),
    ):
        response.headers["Cache-Control"] = "no-store"

        return {
            "unread_count": get_unread_count(
                db, user, scoped_tickets
            )
        }

    # ========================================================
    # MARK ALL NOTIFICATIONS AS READ
    # ========================================================

    @router.patch(
        "/read-all",
        response_model=NotificationActionResponse,
    )
    def read_all_notifications(
        user=Depends(require_notification_user),
        db: Session = Depends(get_db),
    ):
        (
            notification_query(db, user, scoped_tickets)
            .filter(Notification.is_read.is_(False))
            .update(
                {
                    Notification.is_read: True,
                    Notification.read_at: utc_now(),
                },
                synchronize_session=False,
            )
        )

        db.commit()

        return {
            "message": "All notifications marked as read.",
            "unread_count": get_unread_count(
                db, user, scoped_tickets
            ),
        }

    # ========================================================
    # MARK SINGLE NOTIFICATION AS READ
    # ========================================================

    @router.patch(
        "/{notification_id}/read",
        response_model=NotificationActionResponse,
    )
    def read_notification(
        notification_id: int,
        user=Depends(require_notification_user),
        db: Session = Depends(get_db),
    ):
        notification = (
            notification_query(db, user, scoped_tickets)
            .filter(Notification.id == notification_id)
            .first()
        )

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found",
            )

        if not notification.is_read:
            notification.is_read = True
            notification.read_at = utc_now()
            db.commit()

        return {
            "message": "Notification marked as read.",
            "unread_count": get_unread_count(
                db, user, scoped_tickets
            ),
        }

    # ========================================================
    # CLEAR ALL NOTIFICATIONS FOR THE AUTHENTICATED USER
    # ========================================================

    @router.delete(
        "/clear-all",
        response_model=NotificationActionResponse,
    )
    def clear_all(
        user=Depends(require_notification_user),
        db: Session = Depends(get_db),
    ):
        # Soft-clear instead of deleting. The retained event identity
        # prevents the same notification from being inserted again.
        clear_user_notifications(db, user)
        db.commit()

        return {
            "message": "All notifications cleared successfully.",
            "unread_count": get_unread_count(
                db, user, scoped_tickets
            ),
        }

    return router
