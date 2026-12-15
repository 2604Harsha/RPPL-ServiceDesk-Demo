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
} from "lucide-react";

import api, { errorMessage } from "../api";

import "../pages/EmployeeNotification.css";

const REFRESH_INTERVAL_MS = 15000;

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
   TICKET VERSION
========================================= */

function getTicketVersion(ticket) {
  return [
    ticket.status,
    ticket.updated_at ||
      ticket.created_at ||
      "",
    ticket.priority,
  ].join("|");
}

/* =========================================
   STAFF NOTIFICATION BELL
========================================= */

export default function StaffNotificationBell({
  user,
}) {
  const location = useLocation();

  const notificationRef = useRef(null);
  const bellRef = useRef(null);
  const activeRequest = useRef(null);

  const [open, setOpen] = useState(false);

  const [tickets, setTickets] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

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

  const storageKey =
    `rppl-staff-notifications-${user.id}`;

  const notificationLabel = isAdmin
    ? "All department ticket updates"
    : isAgent
    ? "My ticket updates"
    : "Department ticket updates";

  /* =====================================
     CLEARED NOTIFICATIONS
  ===================================== */

  const [cleared, setCleared] =
    useState(() => {
      try {
        const stored = JSON.parse(
          sessionStorage.getItem(storageKey) ||
            "{}"
        );

        return stored &&
          typeof stored === "object" &&
          !Array.isArray(stored)
          ? stored
          : {};
      } catch {
        return {};
      }
    });

  /* =====================================
     LOAD NOTIFICATIONS
  ===================================== */

  const loadNotifications = useCallback(
    async () => {
      if (activeRequest.current) return;

      const controller =
        new AbortController();

      activeRequest.current = controller;

      try {
        const { data } = await api.get(
          "/tickets",
          {
            signal: controller.signal,
            params: {
              page: 1,
              limit: 50,
            },
          }
        );

        if (controller.signal.aborted) {
          return;
        }

        const rows = Array.isArray(data)
          ? data
          : data?.items;

        if (!Array.isArray(rows)) {
          throw new Error(
            "Invalid ticket response."
          );
        }

        const sortedTickets = [...rows].sort(
          (a, b) =>
            new Date(
              b.updated_at ||
                b.created_at ||
                0
            ).getTime() -
            new Date(
              a.updated_at ||
                a.created_at ||
                0
            ).getTime()
        );

        setTickets(sortedTickets);
        setError("");

      } catch (err) {
        if (!controller.signal.aborted) {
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

          if (!controller.signal.aborted) {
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
    void loadNotifications();

    const interval = setInterval(() => {
      if (!document.hidden) {
        void loadNotifications();
      }
    }, REFRESH_INTERVAL_MS);

    return () => {
      clearInterval(interval);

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
     VISIBLE NOTIFICATIONS
  ===================================== */

  const notifications = tickets.filter(
    (ticket) =>
      cleared[String(ticket.id)] !==
      getTicketVersion(ticket)
  );

  const notificationCount =
    notifications.length;

  /* =====================================
     SAVE CLEARED NOTIFICATIONS
  ===================================== */

  function saveCleared(next) {
    setCleared(next);

    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify(next)
      );
    } catch (err) {
      console.error(
        "Unable to save notifications:",
        err
      );
    }
  }

  /* =====================================
     CLEAR ALL
  ===================================== */

  function clearAll() {
    const next = { ...cleared };

    notifications.forEach((ticket) => {
      next[String(ticket.id)] =
        getTicketVersion(ticket);
    });

    saveCleared(next);
  }

  /* =====================================
     MARK AS READ
  ===================================== */

  function markAsRead(ticket) {
    saveCleared({
      ...cleared,
      [String(ticket.id)]:
        getTicketVersion(ticket),
    });

    setOpen(false);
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
        aria-label={`Notifications, ${notificationCount} updates`}
        aria-expanded={open}
        aria-controls="staff-notification-popup"
      >

        <Bell size={22} />

        {notificationCount > 0 && (
          <span className="staff-bell-count">

            {notificationCount > 99
              ? "99+"
              : notificationCount}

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
                  {notificationCount} ticket updates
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

            <button
              type="button"
              className="staff-popup-clear"
              onClick={clearAll}
              disabled={
                notificationCount === 0
              }
            >
              Clear All
            </button>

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

          <div className="staff-popup-body">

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
                    ? "Unable to retrieve ticket updates."
                    : "You are all caught up."}
                </p>

              </div>

            ) : (

              <div className="staff-notification-list">

                {notifications.map((ticket) => (
                  <article
                    key={ticket.id}
                    className="staff-notification-item"
                  >

                    <div className="staff-notification-icon">
                      <Bell size={18} />
                    </div>

                    <div className="staff-notification-content">

                      <Link
                        className="staff-ticket-link"
                        to={`/tickets/${ticket.id}`}
                        onClick={() =>
                          markAsRead(ticket)
                        }
                      >

                        <strong>
                          {ticket.ticket_number}
                        </strong>

                        <span>
                          {ticket.subject}
                        </span>

                      </Link>

                      {/* STATUS AND PRIORITY */}

                      <div className="staff-ticket-badges">

                        <span className="staff-status-badge">

                          {ticket.status || "New"}

                        </span>

                        <span
                          className={`staff-priority-badge priority-${String(
                            ticket.priority || "Medium"
                          ).toLowerCase()}`}
                        >

                          {ticket.priority || "Medium"}

                        </span>

                      </div>

                      {/* REQUESTER */}

                      {ticket.requester_name && (
                        <p className="staff-requester">

                          Requester:{" "}
                          {ticket.requester_name}

                        </p>
                      )}

                      {/* UPDATED TIME */}

                      <small className="staff-notification-time">

                        {formatDate(
                          ticket.updated_at ||
                            ticket.created_at
                        )}{" "}
                        IST

                      </small>

                    </div>

                    <span
                      className="staff-unread-dot"
                      aria-label="Unread update"
                    />

                  </article>
                ))}

              </div>

            )}

          </div>

          {/* POPUP FOOTER */}

          <div className="staff-popup-footer">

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