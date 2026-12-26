import React, {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCircle2,
  CheckCheck,
  ClipboardCheck,
  Clock,
  LoaderCircle,
  PauseCircle,
  RefreshCw,
  Ticket,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "./TicketNotificationBar.css";

const NOTIFICATION_LIMIT = 50;

/* =========================================
   NOTIFICATION TYPE CONFIGURATION
========================================= */

const NOTIFICATION_TYPES = {

  APPROVAL_REQUIRED: {
    icon: ClipboardCheck,
    color: "blue",
  },

  TICKET_APPROVED: {
    icon: CheckCircle2,
    color: "green",
  },

  TICKET_REJECTED: {
    icon: XCircle,
    color: "red",
  },

  TICKET_ASSIGNED: {
    icon: Ticket,
    color: "purple",
  },

  TICKET_IN_PROGRESS: {
    icon: LoaderCircle,
    color: "blue",
  },

  TICKET_PENDING_USER: {
    icon: Clock,
    color: "orange",
  },

  TICKET_ON_HOLD: {
    icon: PauseCircle,
    color: "orange",
  },

  TICKET_RESOLVED: {
    icon: CheckCircle2,
    color: "green",
  },

  TICKET_REOPENED: {
    icon: RefreshCw,
    color: "red",
  },

};

/* =========================================
   ALLOWED NOTIFICATION ROLES
========================================= */

const ALLOWED_ROLES = [
  "employee",
  "manager",
  "agent",
];

/* =========================================
   REMOVE DUPLICATE NOTIFICATIONS
========================================= */

function removeDuplicateNotifications(items) {

  if (!Array.isArray(items)) {
    return [];
  }

  const uniqueNotifications = new Map();

  items.forEach((item) => {

    if (item?.id == null) return;

    const id = String(item.id);

    if (!uniqueNotifications.has(id)) {

      uniqueNotifications.set(id, item);

    }

  });

  return Array.from(
    uniqueNotifications.values()
  );

}

/* =========================================
   FORMAT NOTIFICATION TIME
========================================= */

function formatNotificationTime(value) {

  if (!value) return "";

  const timestamp = new Date(value).getTime();

  if (!Number.isFinite(timestamp)) {
    return "";
  }

  const difference = Math.max(
    0,
    Math.floor(
      (Date.now() - timestamp) / 1000
    )
  );

  if (difference < 60) {

    return "Just now";

  }

  if (difference < 3600) {

    return `${Math.floor(
      difference / 60
    )}m ago`;

  }

  if (difference < 86400) {

    return `${Math.floor(
      difference / 3600
    )}h ago`;

  }

  if (difference < 604800) {

    return `${Math.floor(
      difference / 86400
    )}d ago`;

  }

  return new Date(value).toLocaleString(
    "en-IN",
    {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }
  );

}

/* =========================================
   TICKET NOTIFICATION BAR
========================================= */

export default function TicketNotificationBar({
  user,
  approvalPath,
}) {

  /* =========================================
     STATE
  ========================================= */

  const [notifications, setNotifications] =
    useState([]);

  const [unreadCount, setUnreadCount] =
    useState(0);

  const [total, setTotal] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [isOpen, setIsOpen] =
    useState(false);

  const [loadError, setLoadError] =
    useState("");

  const [processing, setProcessing] =
    useState(false);

  /* =========================================
     REFERENCES
  ========================================= */

  const dialogRef = useRef(null);

  const mountedRef = useRef(false);

  const actionRef = useRef(false);

  const fetchingRef = useRef(false);

  const refreshRef = useRef(null);

  const sessionRef = useRef(0);

  const dialogId = useId();

  const titleId = useId();

  /* =========================================
     CURRENT USER
  ========================================= */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const userId = user?.id;

  const canAccessNotifications =
    Boolean(userId) &&
    ALLOWED_ROLES.includes(role);

  /* =========================================
     FETCH NOTIFICATIONS ON LOGIN OR DRAWER OPEN

     NO SETINTERVAL
     NO AUTOMATIC POLLING
     ONE REQUEST AT A TIME
  ========================================= */

  useEffect(() => {

    mountedRef.current = true;

    const session = ++sessionRef.current;

    const controller = new AbortController();

    actionRef.current = false;
    fetchingRef.current = false;
    refreshRef.current = null;

    setProcessing(false);

    setNotifications([]);
    setUnreadCount(0);
    setTotal(0);
    setLoadError("");

    if (!canAccessNotifications) {

      setLoading(false);

      return () => {

        mountedRef.current = false;

        controller.abort();

      };

    }

    setLoading(true);

    async function loadNotifications() {

      if (
        controller.signal.aborted ||
        fetchingRef.current ||
        actionRef.current
      ) {
        return;
      }

      fetchingRef.current = true;
      setLoading(true);
      setLoadError("");

      try {

        const { data } = await api.get(
          "/notifications",
          {
            params: {
              page: 1,
              limit: NOTIFICATION_LIMIT,
            },

            signal: controller.signal,
          }
        );

        if (
          controller.signal.aborted ||
          !mountedRef.current ||
          session !== sessionRef.current
        ) {

          return;

        }

        const uniqueNotifications =
          removeDuplicateNotifications(
            data?.items
          );

        const fallbackUnread =
          uniqueNotifications.filter(
            (item) => !item.is_read
          ).length;

        const serverUnread =
          Number(data?.unread_count);

        const serverTotal =
          Number(data?.total);

        setNotifications(
          uniqueNotifications
        );

        setUnreadCount(
          data?.unread_count != null &&
          Number.isFinite(serverUnread)
            ? Math.max(0, serverUnread)
            : fallbackUnread
        );

        setTotal(
          data?.total != null &&
          Number.isFinite(serverTotal)
            ? Math.max(0, serverTotal)
            : uniqueNotifications.length
        );

        setLoadError("");

      } catch (error) {

        if (
          controller.signal.aborted ||
          !mountedRef.current ||
          session !== sessionRef.current
        ) {

          return;

        }

        setLoadError(
          errorMessage(error)
        );

      } finally {

        if (
          !controller.signal.aborted &&
          mountedRef.current &&
          session === sessionRef.current
        ) {

          fetchingRef.current = false;
          setLoading(false);

        }

      }

    }

    refreshRef.current = loadNotifications;

    /*
      Prevent the extra initial request caused
      by React Strict Mode's development effect.
    */

    const timer = window.setTimeout(() => {

      void loadNotifications();

    }, 0);

    return () => {

      mountedRef.current = false;

      controller.abort();

      window.clearTimeout(timer);
      refreshRef.current = null;

    };

  }, [userId, canAccessNotifications]);

  /* =========================================
     OPEN NOTIFICATION DRAWER
  ========================================= */

  function openNotifications() {

    const dialog = dialogRef.current;

    if (!dialog || dialog.open) {

      return;

    }

    dialog.showModal();

    setIsOpen(true);

    // Refresh once on each open. Reuse the initial request
    // if it is still loading and prevent overlapping fetches.
    if (!loading && !actionRef.current) {
      void refreshRef.current?.();
    }

  }

  /* =========================================
     CLOSE NOTIFICATION DRAWER
  ========================================= */

  function closeNotifications() {

    dialogRef.current?.close();

    setIsOpen(false);

  }

  /* =========================================
     UPDATE UNREAD COUNT
  ========================================= */

  function updateUnreadCount(data, fallback) {

    const count = Number(
      data?.unread_count
    );

    if (
      data?.unread_count != null &&
      Number.isFinite(count)
    ) {

      setUnreadCount(
        Math.max(0, count)
      );

    } else {

      setUnreadCount(fallback);

    }

  }

  /* =========================================
     COMMON NOTIFICATION ACTION

     NO GET REQUEST AFTER ACTION
  ========================================= */

  async function runAction(
    action,
    onSuccess
  ) {

    if (
      actionRef.current ||
      fetchingRef.current ||
      !mountedRef.current
    ) {

      return;

    }

    const currentSession =
      sessionRef.current;

    actionRef.current = true;

    setProcessing(true);

    setLoadError("");

    try {

      const response = await action();

      if (
        !mountedRef.current ||
        currentSession !== sessionRef.current
      ) {

        return;

      }

      onSuccess(response?.data);

    } catch (error) {

      if (
        mountedRef.current &&
        currentSession === sessionRef.current
      ) {

        setLoadError(
          errorMessage(error)
        );

      }

    } finally {

      if (
        mountedRef.current &&
        currentSession === sessionRef.current
      ) {

        actionRef.current = false;

        setProcessing(false);

      }

    }

  }

  /* =========================================
     MARK SINGLE NOTIFICATION AS READ
  ========================================= */

  function markAsRead(item) {

    if (
      !item ||
      item.is_read ||
      actionRef.current
    ) {

      return;

    }

    void runAction(

      () =>
        api.patch(
          `/notifications/${item.id}/read`
        ),

      (data) => {

        setNotifications((previous) =>

          previous.map((notification) =>

            String(notification.id) ===
            String(item.id)

              ? {
                  ...notification,
                  is_read: true,
                }

              : notification

          )

        );

        updateUnreadCount(
          data,
          (previous) =>
            Math.max(0, previous - 1)
        );

      }

    );

  }

  /* =========================================
     MARK ALL NOTIFICATIONS AS READ
  ========================================= */

  function markAllAsRead() {

    if (
      !unreadCount ||
      actionRef.current
    ) {

      return;

    }

    void runAction(

      () =>
        api.patch(
          "/notifications/read-all"
        ),

      (data) => {

        setNotifications((previous) =>

          previous.map((notification) => ({
            ...notification,
            is_read: true,
          }))

        );

        updateUnreadCount(data, 0);

      }

    );

  }

  /* =========================================
     CLEAR ALL NOTIFICATIONS
  ========================================= */

  function clearAllNotifications() {

    if (
      !total ||
      actionRef.current
    ) {

      return;

    }

    const confirmed = window.confirm(

      "Are you sure you want to clear all notifications? This will not delete any tickets."

    );

    if (!confirmed) {

      return;

    }

    void runAction(

      () =>
        api.delete(
          "/notifications/clear-all"
        ),

      () => {

        setNotifications([]);

        setUnreadCount(0);

        setTotal(0);

      }

    );

  }

  /* =========================================
     ROLE-BASED TICKET REDIRECTION
  ========================================= */

  function getTicketPath(item) {

    if (role === "employee") {

      return "/employee/tickets";

    }

    if (
      role === "manager" &&
      item.notification_type ===
        "APPROVAL_REQUIRED" &&
      approvalPath
    ) {

      return approvalPath;

    }

    return `/tickets/${item.ticket_id}`;

  }

  /* =========================================
     VIEW ALL TICKETS ROUTE
  ========================================= */

  const allTicketsPath =

    role === "employee"

      ? "/employee/tickets"

      : "/tickets";

  /* =========================================
     ROLE PERMISSION
  ========================================= */

  if (!canAccessNotifications) {

    return null;

  }

  return (

    <>

      {/* =====================================
          NOTIFICATION BELL
      ===================================== */}

      <span className="rppl-bell-host rppl-notification-host">

        <button
          type="button"
          className="rppl-bell-button"
          title="Ticket notifications"
          aria-label={
            `Notifications, ${unreadCount} unread`
          }
          aria-haspopup="dialog"
          aria-controls={dialogId}
          aria-expanded={isOpen}
          onClick={openNotifications}
        >

          <Bell
            size={21}
            strokeWidth={1.8}
            aria-hidden="true"
          />

          {unreadCount > 0 && (

            <span className="rppl-bell-count">

              {unreadCount > 99

                ? "99+"

                : unreadCount}

            </span>

          )}

        </button>

      </span>

      {/* =====================================
          NOTIFICATION DRAWER
      ===================================== */}

      <dialog
        ref={dialogRef}
        id={dialogId}
        className="rppl-ticket-drawer"
        aria-labelledby={titleId}
        onClose={() => setIsOpen(false)}
        onClick={(event) => {

          if (
            event.target ===
            event.currentTarget
          ) {

            closeNotifications();

          }

        }}
      >

        <div className="rppl-ticket-drawer-panel">

          {/* =================================
              DRAWER HEADER
          ================================= */}

          <header className="rppl-ticket-drawer-heading">

            <div>

              <h2 id={titleId}>
                Notifications
              </h2>

              <p>

                {unreadCount} unread ticket updates

              </p>

            </div>

            <button
              type="button"
              className="rppl-drawer-close"
              aria-label="Close notifications"
              onClick={closeNotifications}
            >

              <X
                size={19}
                aria-hidden="true"
              />

            </button>

          </header>

          {/* =================================
              NOTIFICATION ACTIONS
          ================================= */}

          <div className="rppl-notification-actions">

            <span
              className="rppl-notification-count"
              aria-live="polite"
            >

              {total} Notifications

            </span>

            <div className="rppl-action-buttons">

              {/* MARK ALL AS READ */}

              <button
                type="button"
                className="rppl-mark-read-button"
                onClick={markAllAsRead}
                disabled={
                  loading ||
                  processing ||
                  !unreadCount
                }
                title="Mark all notifications as read"
              >

                <CheckCheck size={16} />

                Read All

              </button>

              {/* CLEAR ALL */}

              <button
                type="button"
                className="rppl-clear-all-button"
                onClick={clearAllNotifications}
                disabled={
                  loading ||
                  processing ||
                  !total
                }
                title="Clear all notifications"
              >

                <Trash2 size={15} />

                Clear All

              </button>

            </div>

          </div>

          {/* =================================
              NOTIFICATION BODY
          ================================= */}

          <div className="rppl-ticket-drawer-body">

            {/* ERROR MESSAGE */}

            {loadError && (

              <p
                className="rppl-drawer-error"
                role="status"
              >

                {loadError}

              </p>

            )}

            {/* LOADING STATE */}

            {loading && (

              <div
                className="rppl-notification-loading"
                role="status"
              >

                <LoaderCircle
                  size={28}
                  className="rppl-notification-spinner"
                />

                <p>
                  Loading notifications...
                </p>

              </div>

            )}

            {/* EMPTY NOTIFICATIONS */}

            {!loading &&
              !loadError &&
              notifications.length === 0 && (

                <div className="rppl-notification-empty">

                  <div className="rppl-notification-empty-icon">

                    <BellOff
                      size={32}
                      strokeWidth={1.5}
                    />

                  </div>

                  <h3>
                    You're all caught up!
                  </h3>

                  <p>
                    No new notifications.
                  </p>

                  <span>
                    Ticket updates will appear here.
                  </span>

                </div>

            )}

            {/* =================================
                NOTIFICATION LIST
            ================================= */}

            {!loading &&
              notifications.length > 0 && (

                <ul className="rppl-drawer-ticket-list">

                  {notifications.map((item) => {

                    const config =

                      NOTIFICATION_TYPES[
                        item.notification_type
                      ] || {

                        icon: Bell,
                        color: "blue",

                      };

                    const EventIcon = config.icon;

                    return (

                      <li
                        key={item.id}
                        className={

                          `rppl-event-item ${

                            !item.is_read

                              ? "rppl-event-unread"

                              : ""

                          }`

                        }
                      >

                        <Link
                          className="rppl-drawer-ticket-link"
                          to={getTicketPath(item)}
                          onClick={() => {

                            markAsRead(item);

                            closeNotifications();

                          }}
                        >

                          <div className="rppl-event-layout">

                            {/* EVENT ICON */}

                            <div
                              className={

                                `rppl-event-icon rppl-event-${config.color}`

                              }
                            >

                              <EventIcon
                                size={21}
                                aria-hidden="true"
                              />

                            </div>

                            {/* EVENT CONTENT */}

                            <div className="rppl-event-content">

                              {/* EVENT HEADER */}

                              <div className="rppl-event-top">

                                <span
                                  className={

                                    `rppl-event-title rppl-text-${config.color}`

                                  }
                                >

                                  {item.title ||
                                    "Ticket Notification"}

                                </span>

                                {!item.is_read && (

                                  <span
                                    className="rppl-unread-dot"
                                    aria-label="Unread notification"
                                  />

                                )}

                              </div>

                              {/* TICKET NUMBER */}

                              <span className="rppl-drawer-ticket-number">

                                {item.ticket_number ||
                                  "Ticket"}

                              </span>

                              {/* TICKET SUBJECT */}

                              <strong className="rppl-drawer-ticket-subject">

                                {item.subject ||
                                  "Ticket without a subject"}

                              </strong>

                              {/* NOTIFICATION MESSAGE */}

                              <p className="rppl-event-message">

                                {item.message}

                              </p>

                              {/* NOTIFICATION FOOTER */}

                              <div className="rppl-event-bottom">

                                <time
                                  className="rppl-event-time"
                                  dateTime={item.created_at}
                                >

                                  {formatNotificationTime(
                                    item.created_at
                                  )}

                                </time>

                                <span className="rppl-event-view">

                                  View Ticket

                                  <ArrowRight
                                    size={14}
                                    aria-hidden="true"
                                  />

                                </span>

                              </div>

                            </div>

                          </div>

                        </Link>

                      </li>

                    );

                  })}

                </ul>

            )}

          </div>

          {/* =================================
              NOTIFICATION DRAWER FOOTER
          ================================= */}

          <footer className="rppl-ticket-drawer-footer">

            <Link
              to={allTicketsPath}
              onClick={closeNotifications}
            >

              View all tickets

              <ArrowRight
                size={17}
                aria-hidden="true"
              />

            </Link>

          </footer>

        </div>

      </dialog>

    </>

  );

}

/* =========================================
   COMPATIBILITY EXPORT
========================================= */

export {
  TicketNotificationBar as AdminTicketNotificationBar,
};