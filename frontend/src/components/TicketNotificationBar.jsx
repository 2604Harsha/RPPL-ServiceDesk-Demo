import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

import {
  ArrowRight,
  Bell,
  X,
  Trash2,
  BellOff,
} from "lucide-react";

import api from "../api";
import "./TicketNotificationBar.css";

const RECENT_TICKET_LIMIT = 10;
const REFRESH_INTERVAL_MS = 15_000;

const STORAGE_KEY = "rppl_cleared_ticket_notifications";

/* =========================================
   CLEARED NOTIFICATIONS STORAGE
========================================= */

function getClearedTickets() {
  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    return Array.isArray(stored)
      ? stored.map(String)
      : [];
  } catch {
    return [];
  }
}

/* =========================================
   TICKET NOTIFICATION BAR
========================================= */

export default function TicketNotificationBar() {
  const [bellHost, setBellHost] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [tickets, setTickets] = useState(null);
  const [loadError, setLoadError] = useState("");

  const [clearedTickets, setClearedTickets] =
    useState(getClearedTickets);

  const dialogRef = useRef(null);

  const dialogId = useId();
  const titleId = useId();

  /* =========================================
     FILTER CLEARED NOTIFICATIONS
  ========================================= */

  const visibleTickets =
    tickets === null
      ? null
      : tickets.filter(
          (ticket) =>
            !clearedTickets.includes(String(ticket.id))
        );

  /* =========================================
     PLACE NOTIFICATION BELL
  ========================================= */

  useLayoutEffect(() => {
    const topbar = document.querySelector(".topbar");

    if (!topbar) return;

    const host = document.createElement("span");

    host.className = "rppl-bell-host";

    const profile = topbar.querySelector(".profile");

    if (profile) {
      profile.before(host);
    } else {
      topbar.appendChild(host);
    }

    setBellHost(host);

    return () => {
      host.remove();
    };
  }, []);

  /* =========================================
     FETCH RECENT TICKETS
  ========================================= */

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();

    let refreshTimer;

    async function loadTickets() {
      try {
        const { data } = await api.get("/tickets", {
          params: {
            page: 1,
            limit: RECENT_TICKET_LIMIT,
          },
          signal: controller.signal,
        });

        if (!Array.isArray(data?.items)) {
          throw new Error("Invalid ticket response");
        }

        if (!controller.signal.aborted) {
          setTickets(data.items);
          setLoadError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(
            "Unable to refresh ticket notifications. Trying again shortly."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          refreshTimer = window.setTimeout(
            loadTickets,
            REFRESH_INTERVAL_MS
          );
        }
      }
    }

    void loadTickets();

    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
    };
  }, [isOpen]);

  /* =========================================
     SAVE CLEARED NOTIFICATIONS
  ========================================= */

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(clearedTickets)
      );
    } catch (error) {
      console.error(
        "Unable to save cleared notifications:",
        error
      );
    }
  }, [clearedTickets]);

  /* =========================================
     OPEN NOTIFICATIONS
  ========================================= */

  function openNotifications() {
    const dialog = dialogRef.current;

    if (!dialog || dialog.open) return;

    setTickets(null);
    setLoadError("");

    dialog.showModal();

    setIsOpen(true);
  }

  /* =========================================
     CLOSE NOTIFICATIONS
  ========================================= */

  function closeNotifications() {
    dialogRef.current?.close();
  }

  /* =========================================
     CLEAR ALL NOTIFICATIONS
  ========================================= */

  function clearAllNotifications() {
    if (!visibleTickets?.length) return;

    const ticketIds = visibleTickets.map(
      (ticket) => String(ticket.id)
    );

    setClearedTickets((previous) => [
      ...new Set([...previous, ...ticketIds]),
    ]);
  }

  if (!bellHost) return null;

  return (
    <>
      {/* NOTIFICATION BELL */}

      {createPortal(
        <button
          type="button"
          className="rppl-bell-button"
          title="Ticket notifications"
          aria-label="Open ticket notifications"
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
        </button>,
        bellHost
      )}

      {/* NOTIFICATION DRAWER */}

      <dialog
        ref={dialogRef}
        id={dialogId}
        className="rppl-ticket-drawer"
        aria-labelledby={titleId}
        onClose={() => setIsOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeNotifications();
          }
        }}
      >
        <div className="rppl-ticket-drawer-panel">

          {/* HEADER */}

          <header className="rppl-ticket-drawer-heading">
            <div>
              <h2 id={titleId}>
                Ticket notifications
              </h2>

              <p>Recently raised tickets</p>
            </div>

            <button
              type="button"
              className="rppl-drawer-close"
              aria-label="Close ticket notifications"
              onClick={closeNotifications}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>

          {/* NOTIFICATION ACTIONS */}

          <div className="rppl-notification-actions">
            <span
              className="rppl-notification-count"
              aria-live="polite"
            >
              {visibleTickets === null
                ? "Recent notifications"
                : `${visibleTickets.length} Notifications`}
            </span>

            <button
              type="button"
              className="rppl-clear-all-button"
              onClick={clearAllNotifications}
              disabled={!visibleTickets?.length}
              title="Clear all notifications"
            >
              <Trash2 size={15} />

              Clear All
            </button>
          </div>

          {/* NOTIFICATION BODY */}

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

            {/* LOADING */}

            {visibleTickets === null && !loadError && (
              <p
                className="rppl-drawer-message"
                role="status"
              >
                Loading recent tickets…
              </p>
            )}

            {/* EMPTY NOTIFICATIONS */}

            {visibleTickets?.length === 0 && (
              <div className="rppl-notification-empty">

                <div className="rppl-notification-empty-icon">
                  <BellOff
                    size={32}
                    strokeWidth={1.5}
                  />
                </div>

                <h3>You're all caught up!</h3>

                <p>
                  No new ticket notifications.
                </p>

                <span>
                  New tickets will appear here.
                </span>

              </div>
            )}

            {/* TICKET NOTIFICATION LIST */}

            {visibleTickets?.length > 0 && (
              <ul className="rppl-drawer-ticket-list">

                {visibleTickets.map((ticket) => (
                  <li key={ticket.id}>

                    <Link
                      className="rppl-drawer-ticket-link"
                      to={`/tickets/${ticket.id}`}
                      onClick={closeNotifications}
                    >
                      <span className="rppl-drawer-ticket-number">
                        {ticket.ticket_number}
                      </span>

                      <strong className="rppl-drawer-ticket-subject">
                        {ticket.subject ||
                          "Ticket without a subject"}
                      </strong>

                      {(ticket.department ||
                        ticket.status) && (
                        <span className="rppl-drawer-ticket-meta">
                          {[
                            ticket.department,
                            ticket.status,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}

                    </Link>

                  </li>
                ))}

              </ul>
            )}

          </div>

          {/* FOOTER */}

          <footer className="rppl-ticket-drawer-footer">
            <Link
              to="/tickets"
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

export {
  TicketNotificationBar as AdminTicketNotificationBar,
};