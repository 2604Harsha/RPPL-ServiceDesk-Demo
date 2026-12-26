import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import {
  Bell,
  X,
  RefreshCw,
  ArrowRight,
  CheckCircle,
  ClipboardCheck,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "./StaffNotificationBell.css";

const REFRESH_INTERVAL_MS = 15000;
const NOTIFICATION_LIMIT = 50;

/* =========================================
   DATE FORMAT
========================================= */

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/* =========================================
   ESCALATION LEVEL
========================================= */

function getEscalationLevel(notification) {
  const type = String(
    notification?.notification_type || ""
  ).toUpperCase();

  switch (type) {
    case "SLA_ESCALATION_L1":
      return 1;

    case "SLA_ESCALATION_L2":
      return 2;

    case "SLA_ESCALATION_L3":
      return 3;

    default:
      return null;
  }
}

/* =========================================
   NOTIFICATION TYPE LABEL
========================================= */

function getNotificationLabel(notification) {
  const level = getEscalationLevel(notification);

  if (level) {
    return `SLA Escalation - Level ${level}`;
  }

  const type = String(
    notification?.notification_type || ""
  ).toUpperCase();

  const labels = {
    APPROVAL_REQUIRED: "Approval Required",
    TICKET_CREATED: "New Ticket",
    TICKET_ASSIGNED: "Ticket Assigned",
    TICKET_UPDATED: "Ticket Updated",
    STATUS_CHANGED: "Status Changed",
    TICKET_STATUS_CHANGED: "Status Changed",
    TICKET_RESOLVED: "Ticket Resolved",
    TICKET_CLOSED: "Ticket Closed",
    TICKET_REOPENED: "Ticket Reopened",
    SLA_WARNING: "SLA Warning",
    SLA_BREACHED: "SLA Breached",
  };

  return labels[type] || "Ticket Update";
}

/* =========================================
   NOTIFICATION DESTINATION
========================================= */

function getNotificationPath(notification, role) {
  const type = String(notification?.notification_type || "")
    .trim()
    .toUpperCase();

  if (role === "manager" && type === "APPROVAL_REQUIRED") {
    return "/dashboard?view=approvals";
  }

  return `/tickets/${notification.ticket_id}`;
}

/* =========================================
   NOTIFICATION ICON
========================================= */

function NotificationIcon({ notification }) {
  if (
    String(notification?.notification_type || "").trim().toUpperCase()
      === "APPROVAL_REQUIRED"
  ) {
    return <ClipboardCheck size={19} />;
  }

  const level = getEscalationLevel(notification);

  if (level === 3) {
    return (
      <ShieldAlert
        size={19}
        color="#dc2626"
      />
    );
  }

  if (level === 2) {
    return (
      <AlertTriangle
        size={19}
        color="#ea580c"
      />
    );
  }

  if (level === 1) {
    return (
      <AlertTriangle
        size={19}
        color="#d97706"
      />
    );
  }

  return <Bell size={18} />;
}

/* =========================================
   REMOVE DUPLICATE NOTIFICATIONS
========================================= */

function uniqueNotifications(items) {
  const notifications = new Map();

  for (const item of items) {
    if (item?.id == null) continue;

    notifications.set(item.id, item);
  }

  return Array.from(
    notifications.values()
  ).sort((a, b) => {
    return (
      new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime() ||
      Number(b.id) - Number(a.id)
    );
  });
}

/* =========================================
   STAFF NOTIFICATION BELL
========================================= */

export default function StaffNotificationBell({
  user,
}) {
  if (!user?.id) {
    return null;
  }

  return (
    <StaffNotificationContent
      key={`${user.id}-${user.role}`}
      user={user}
    />
  );
}

/* =========================================
   STAFF NOTIFICATION CONTENT
========================================= */

function StaffNotificationContent({ user }) {
  const location = useLocation();

  const notificationRef = useRef(null);
  const bellRef = useRef(null);

  const activeRequest = useRef(null);
  const actionInProgress = useRef(false);
  const mountedRef = useRef(false);

  const [open, setOpen] = useState(false);

  const [notifications, setNotifications] =
    useState([]);

  const [unreadCount, setUnreadCount] =
    useState(0);

  const [total, setTotal] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [processing, setProcessing] =
    useState(false);

  const [error, setError] =
    useState("");

  /* =====================================
     USER ROLE
  ===================================== */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isAdmin = role === "admin";

  const isAgent = role === "agent";

  const notificationLabel = isAdmin
    ? "All department notifications"
    : isAgent
    ? "My tickets and SLA alerts"
    : "Department tickets and SLA alerts";

  /* =====================================
     LOAD NOTIFICATIONS FROM BACKEND
  ===================================== */

  const loadNotifications = useCallback(
    async () => {
      if (
        activeRequest.current ||
        actionInProgress.current ||
        !mountedRef.current
      ) {
        return;
      }

      const controller =
        new AbortController();

      activeRequest.current = controller;

      try {
        const { data } = await api.get(
          "/notifications",
          {
            signal: controller.signal,

            params: {
              page: 1,
              limit: NOTIFICATION_LIMIT,
            },
          }
        );

        if (
          controller.signal.aborted ||
          !mountedRef.current
        ) {
          return;
        }

        if (!Array.isArray(data?.items)) {
          throw new Error(
            "Invalid notification response."
          );
        }

        const rows = uniqueNotifications(
          data.items
        );

        setNotifications(rows);

        setUnreadCount(
          Number(data.unread_count ?? 0)
        );

        setTotal(
          Number(data.total ?? rows.length)
        );

        setError("");

      } catch (err) {
        if (
          !controller.signal.aborted &&
          mountedRef.current
        ) {
          setError(
            errorMessage(err) ||
              "Unable to load notifications."
          );
        }
      } finally {
        if (
          activeRequest.current === controller
        ) {
          activeRequest.current = null;

          if (
            !controller.signal.aborted &&
            mountedRef.current
          ) {
            setLoading(false);
          }
        }
      }
    },
    []
  );

  /* =====================================
     AUTOMATIC REFRESH
  ===================================== */

  useEffect(() => {
    mountedRef.current = true;

    void loadNotifications();

    const interval = setInterval(() => {
      if (!document.hidden) {
        void loadNotifications();
      }
    }, REFRESH_INTERVAL_MS);

    function handleVisibilityChange() {
      if (!document.hidden) {
        void loadNotifications();
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      mountedRef.current = false;

      clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [loadNotifications]);

  /* =====================================
     CLOSE ON ROUTE CHANGE
  ===================================== */

  useEffect(() => {
    setOpen(false);
  }, [
    location.pathname,
    location.search,
  ]);

  /* =====================================
     CLOSE WHEN CLICKING OUTSIDE
  ===================================== */

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  /* =====================================
     CANCEL ACTIVE FETCH
  ===================================== */

  function cancelActiveRequest() {
    activeRequest.current?.abort();
    activeRequest.current = null;
  }

  /* =====================================
     CLEAR ALL NOTIFICATIONS
     PERMANENT DATABASE UPDATE
  ===================================== */

  async function clearAll() {
    if (
      actionInProgress.current ||
      total === 0
    ) {
      return;
    }

    actionInProgress.current = true;

    cancelActiveRequest();

    setProcessing(true);
    setError("");

    try {
      const { data } = await api.delete(
        "/notifications/clear-all"
      );

      if (!mountedRef.current) return;

      setNotifications([]);
      setUnreadCount(
        Number(data?.unread_count ?? 0)
      );
      setTotal(0);
      setLoading(false);

    } catch (err) {
      if (mountedRef.current) {
        setError(
          errorMessage(err) ||
            "Unable to clear notifications."
        );
      }
    } finally {
      actionInProgress.current = false;

      if (mountedRef.current) {
        setProcessing(false);
      }
    }
  }

  /* =====================================
     MARK ALL NOTIFICATIONS AS READ
  ===================================== */

  async function markAllAsRead() {
    if (
      actionInProgress.current ||
      unreadCount === 0
    ) {
      return;
    }

    actionInProgress.current = true;

    cancelActiveRequest();

    setProcessing(true);
    setError("");

    try {
      const { data } = await api.patch(
        "/notifications/read-all"
      );

      if (!mountedRef.current) return;

      setNotifications((previous) =>
        previous.map((notification) => ({
          ...notification,
          is_read: true,
        }))
      );

      setUnreadCount(
        Number(data?.unread_count ?? 0)
      );

    } catch (err) {
      if (mountedRef.current) {
        setError(
          errorMessage(err) ||
            "Unable to mark notifications as read."
        );
      }
    } finally {
      actionInProgress.current = false;

      if (mountedRef.current) {
        setProcessing(false);
      }
    }
  }

  /* =====================================
     MARK SINGLE NOTIFICATION AS READ
  ===================================== */

  async function markAsRead(notification) {
    setOpen(false);

    if (
      notification.is_read ||
      actionInProgress.current
    ) {
      return;
    }

    actionInProgress.current = true;

    cancelActiveRequest();

    setProcessing(true);

    try {
      const { data } = await api.patch(
        `/notifications/${notification.id}/read`
      );

      if (!mountedRef.current) return;

      setNotifications((previous) =>
        previous.map((item) =>
          item.id === notification.id
            ? {
                ...item,
                is_read: true,
              }
            : item
        )
      );

      setUnreadCount(
        Number(data?.unread_count ?? 0)
      );

      setError("");

    } catch (err) {
      if (mountedRef.current) {
        setError(
          errorMessage(err) ||
            "Unable to update notification."
        );
      }
    } finally {
      actionInProgress.current = false;

      if (mountedRef.current) {
        setProcessing(false);
      }
    }
  }

  /* =====================================
     TOGGLE NOTIFICATIONS
  ===================================== */

  function toggleNotifications() {
    if (!open) {
      void loadNotifications();
    }

    setOpen((previous) => !previous);
  }

  function closeNotifications() {
    setOpen(false);
    bellRef.current?.focus();
  }

  /* =====================================
     RENDER NOTIFICATION BELL
  ===================================== */

  return (
    <div
      className="staff-notification-wrapper"
      ref={notificationRef}
    >

      {/* NOTIFICATION BELL */}

      <button
        ref={bellRef}
        type="button"
        className={`staff-top-bell ${
          open ? "staff-bell-active" : ""
        }`}
        onClick={toggleNotifications}
        title="Notifications"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        aria-controls="staff-notification-popup"
      >

        <Bell size={22} />

        {unreadCount > 0 && (
          <span className="staff-bell-count">
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}

      </button>

      {/* NOTIFICATION POPUP */}

      {open && (
        <section
          id="staff-notification-popup"
          className="staff-notification-popup"
          aria-label="Ticket notifications"
        >

          {/* POPUP HEADER */}

          <div className="staff-popup-header">

            <div className="staff-popup-title">

              <div className="staff-popup-bell">
                <Bell size={22} />
              </div>

              <div>
                <h3>Notifications</h3>

                <p>
                  {unreadCount} unread notification
                  {unreadCount !== 1 ? "s" : ""}
                </p>
              </div>

            </div>

            <button
              type="button"
              className="staff-popup-close"
              onClick={closeNotifications}
              title="Close notifications"
              aria-label="Close notifications"
            >
              <X size={20} />
            </button>

          </div>

          {/* POPUP TOOLBAR */}

          <div className="staff-popup-toolbar">

            <span>
              {notificationLabel}
            </span>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >

              <button
                type="button"
                className="staff-popup-clear"
                onClick={markAllAsRead}
                disabled={
                  unreadCount === 0 ||
                  processing
                }
              >
                Read All
              </button>

              <button
                type="button"
                className="staff-popup-clear"
                onClick={clearAll}
                disabled={
                  total === 0 ||
                  processing
                }
              >
                Clear All
              </button>

            </div>

          </div>

          {/* ERROR MESSAGE */}

          {error && (
            <div
              className="staff-popup-error"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* NOTIFICATION BODY */}

          <div
            className="staff-popup-body"
            aria-busy={loading || processing}
          >

            {loading ? (

              <div
                className="staff-popup-empty"
                role="status"
              >

                <RefreshCw
                  size={30}
                  className="staff-loading-icon"
                />

                <h3>Loading notifications</h3>

                <p>Please wait...</p>

              </div>

            ) : notifications.length === 0 ? (

              <div className="staff-popup-empty">

                <div className="staff-empty-icon">
                  <CheckCircle size={32} />
                </div>

                <h3>
                  {error
                    ? "Notifications unavailable"
                    : "No notifications"}
                </h3>

                <p>
                  {error
                    ? "Unable to retrieve notifications."
                    : "You are all caught up."}
                </p>

              </div>

            ) : (

              <div className="staff-notification-list">

                {notifications.map((notification) => {

                  const escalationLevel =
                    getEscalationLevel(notification);

                  const priorityClass =
                    escalationLevel === 3
                      ? "critical"
                      : escalationLevel === 2
                      ? "high"
                      : "medium";

                  return (
                    <article
                      key={notification.id}
                      className="staff-notification-item"
                      style={{
                        borderLeft: escalationLevel
                          ? `3px solid ${
                              escalationLevel === 3
                                ? "#dc2626"
                                : escalationLevel === 2
                                ? "#ea580c"
                                : "#d97706"
                            }`
                          : undefined,
                      }}
                    >

                      {/* NOTIFICATION ICON */}

                      <div className="staff-notification-icon">

                        <NotificationIcon
                          notification={notification}
                        />

                      </div>

                      {/* NOTIFICATION CONTENT */}

                      <div className="staff-notification-content">

                        {/* OPEN APPROVALS OR TICKET DETAILS */}

                        <Link
                          className="staff-ticket-link"
                          to={getNotificationPath(notification, role)}
                          onClick={() =>
                            void markAsRead(notification)
                          }
                        >

                          <strong>
                            {notification.ticket_number}
                          </strong>

                          <span>
                            {notification.subject}
                          </span>

                        </Link>

                        {/* NOTIFICATION TYPE */}

                        <div className="staff-ticket-badges">

                          <span className="staff-status-badge">

                            {getNotificationLabel(
                              notification
                            )}

                          </span>

                          {escalationLevel && (
                            <span
                              className={`staff-priority-badge priority-${priorityClass}`}
                            >
                              Level {escalationLevel}
                            </span>
                          )}

                        </div>

                        {/* NOTIFICATION TITLE */}

                        {notification.title && (
                          <p
                            className="staff-requester"
                            style={{
                              fontWeight: 600,
                              marginTop: "8px",
                            }}
                          >
                            {notification.title}
                          </p>
                        )}

                        {/* NOTIFICATION MESSAGE */}

                        {notification.message && (
                          <p
                            className="staff-requester"
                            style={{
                              whiteSpace: "normal",
                              overflowWrap: "anywhere",
                              lineHeight: 1.5,
                            }}
                          >
                            {notification.message}
                          </p>
                        )}

                        {/* NOTIFICATION TIME */}

                        <small className="staff-notification-time">

                          {formatDate(
                            notification.created_at
                          )}{" "}
                          IST

                        </small>

                      </div>

                      {/* UNREAD INDICATOR */}

                      {!notification.is_read && (
                        <span
                          className="staff-unread-dot"
                          aria-label="Unread notification"
                        />
                      )}

                    </article>
                  );
                })}

              </div>

            )}

          </div>

          {/* POPUP FOOTER */}

          <div className="staff-popup-footer">

            {total > NOTIFICATION_LIMIT && (
              <small>
                Showing latest {NOTIFICATION_LIMIT} of {total}
              </small>
            )}

            <Link
              to="/tickets"
              onClick={() => setOpen(false)}
            >

              View All Tickets

              <ArrowRight size={17} />

            </Link>

          </div>

        </section>
      )}

    </div>
  );
}
