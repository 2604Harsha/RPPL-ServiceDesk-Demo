import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  ArrowLeft,
  ClipboardCheck,
  Clock,
  CheckCircle,
  XCircle,
  Search,
  RefreshCw,
  ArrowRight,
  Eye,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "../components/ManagerApprovals.css";
/* =========================================
   CONFIGURATION
========================================= */

const PAGE_SIZE = 20;

const APPROVAL_TABS = [
  {
    name: "All",
    key: "total",
    label: "Total Requests",
    icon: ClipboardCheck,
    color: "blue",
  },
  {
    name: "Pending",
    key: "pending",
    label: "Pending Approvals",
    icon: Clock,
    color: "orange",
  },
  {
    name: "Approved",
    key: "approved",
    label: "Approved Requests",
    icon: CheckCircle,
    color: "green",
  },
  {
    name: "Rejected",
    key: "rejected",
    label: "Rejected Requests",
    icon: XCircle,
    color: "red",
  },
];

/* =========================================
   DATE FORMAT
========================================= */

function formatDate(value) {
  if (!value) return "—";

  const stamp = String(value).replace(" ", "T");

  const date = new Date(
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(stamp)
      ? stamp
      : `${stamp}Z`
  );

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function ManagerApprovals() {
  const [status, setStatus] = useState("Pending");

  const [search, setSearch] = useState("");

  const [priority, setPriority] = useState("");

  const [page, setPage] = useState(1);

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [selectedTicket, setSelectedTicket] =
    useState(null);

  const [remarks, setRemarks] = useState("");

  const [decisionError, setDecisionError] =
    useState("");

  const [saving, setSaving] = useState(false);

  const reviewRef = useRef(null);

  /* =======================================
     OPEN REVIEW AS A MODAL CARD
  ======================================= */

  useEffect(() => {
    if (!selectedTicket) return;

    const dialog = reviewRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedTicket]);

  function closeReview() {
    if (saving) return;

    reviewRef.current?.close();
    setSelectedTicket(null);
  }

  /* =======================================
     FETCH APPROVALS
  ======================================= */

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    setLoading(true);
    setError("");

    const timeout = window.setTimeout(
      async () => {
        try {
          const response = await api.get(
            "/manager/approvals",
            {
              signal: controller.signal,

              params: {
                status,
                search: search.trim(),
                priority,
                page,
                limit: PAGE_SIZE,
              },
            }
          );

          if (active) {
            setData(response.data);

            const lastPage = Math.max(
              1,
              Math.ceil(
                response.data.total / PAGE_SIZE
              )
            );

            if (page > lastPage) {
              setPage(lastPage);
            }
          }
        } catch (err) {
          if (active) {
            setData(null);
            setError(errorMessage(err));
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      },
      250
    );

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [
    status,
    search,
    priority,
    page,
    refreshCount,
  ]);

  /* =======================================
     TAB SELECTION
  ======================================= */

  function handleTabChange(value) {
    setStatus(value);
    setPage(1);
    setMessage("");
  }

  /* =======================================
     REVIEW TICKET
  ======================================= */

  function handleReview(ticket) {
    setSelectedTicket(ticket);
    setRemarks("");
    setDecisionError("");
    setMessage("");
  }

  /* =======================================
     APPROVE OR REJECT REQUEST
  ======================================= */

  async function handleDecision(decision) {
    if (
      saving ||
      !selectedTicket ||
      selectedTicket.approval_status !== "Pending"
    ) {
      return;
    }

    if (
      decision === "Rejected" &&
      !remarks.trim()
    ) {
      setDecisionError(
        "Please enter rejection remarks."
      );

      return;
    }

    setSaving(true);
    setDecisionError("");

    try {
      await api.post(
        `/manager/approvals/${selectedTicket.id}/decision`,
        {
          decision,
          remarks: remarks.trim(),
        }
      );

      reviewRef.current?.close();
      setSelectedTicket(null);

      setMessage(
        decision === "Approved"
          ? "Request approved successfully. Ticket is now eligible for agent assignment."
          : "Request rejected successfully."
      );

      setRefreshCount(
        (current) => current + 1
      );
    } catch (err) {
      setDecisionError(errorMessage(err));

      setRefreshCount(
        (current) => current + 1
      );
    } finally {
      setSaving(false);
    }
  }

  /* =======================================
     DASHBOARD DATA
  ======================================= */

  const summary = data?.summary;

  const totalPages = Math.max(
    1,
    Math.ceil(
      (data?.total || 0) / PAGE_SIZE
    )
  );

  /* =======================================
     RENDER
  ======================================= */

  return (
    <main className="ma-page">

      {/* PAGE HEADER */}

      <header className="ma-header">
        <div>
          <h1>
            <ClipboardCheck size={28} />
            Approvals
          </h1>

          <p>
            Review and manage departmental
            service request approvals.
          </p>
        </div>

        <Link
          to="/dashboard"
          className="ma-button ma-outline"
        >
          <ArrowLeft size={16} />

          Back to Dashboard
        </Link>
      </header>

      {/* STATISTIC CARDS */}

      <section className="ma-stats">
        {APPROVAL_TABS.map(
          ({
            name,
            key,
            label,
            icon: Icon,
            color,
          }) => (
            <button
              type="button"
              key={key}
              className={`
                ma-stat
                ma-${color}
                ${status === name
                  ? "ma-selected"
                  : ""}
              `}
              aria-pressed={status === name}
              onClick={() =>
                handleTabChange(name)
              }
            >
              <span>
                {label}

                <Icon size={21} />
              </span>

              <strong>
                {summary?.[key] ?? "—"}
              </strong>

              <small>
                View Requests

                <ArrowRight size={13} />
              </small>
            </button>
          )
        )}
      </section>

      {/* APPROVALS TABLE SECTION */}

      <section className="ma-panel">

        {/* STATUS TABS */}

        <div className="ma-tabs">
          {APPROVAL_TABS.map((tab) => (
            <button
              type="button"
              key={tab.key}
              aria-pressed={
                status === tab.name
              }
              onClick={() =>
                handleTabChange(tab.name)
              }
            >
              {tab.name}
            </button>
          ))}
        </div>

        {/* FILTERS */}

        <div className="ma-filters">
          <label className="ma-search">
            <Search size={18} />

            <input
              type="search"
              aria-label="Search approvals"
              placeholder="Search tickets..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <select
            aria-label="Priority"
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setPage(1);
            }}
          >
            <option value="">
              All Priorities
            </option>

            {[
              "Critical",
              "High",
              "Medium",
              "Low",
            ].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={loading}
            className="ma-button ma-outline"
            onClick={() =>
              setRefreshCount(
                (current) => current + 1
              )
            }
          >
            <RefreshCw size={16} />

            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {/* SUCCESS MESSAGE */}

        {message && (
          <p className="ma-notice" role="status">
            {message}
          </p>
        )}

        {/* ERROR MESSAGE */}

        {error && (
          <p className="ma-error" role="alert">
            {error}
          </p>
        )}

        {/* APPROVAL TABLE */}

        <div className="ma-table-wrap">
          <table className="ma-table">
            <thead>
              <tr>
                <th>Ticket ID / Subject</th>
                <th>Requester</th>
                <th>Service</th>
                <th>Priority</th>
                <th>Approval Status</th>
                <th>Created Date</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="ma-empty"
                  >
                    Loading approvals...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td
                    colSpan={7}
                    className="ma-empty"
                  >
                    Unable to load requests.
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td
                    colSpan={7}
                    className="ma-empty"
                  >
                    No matching approval
                    requests found.
                  </td>
                </tr>
              ) : (
                data.items.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <Link
                        to={`/tickets/${ticket.id}`}
                      >
                        {ticket.ticket_number}
                      </Link>

                      <div>{ticket.subject}</div>
                    </td>

                    <td>
                      {ticket.requester_name ||
                        ticket.requester_email ||
                        "—"}
                    </td>

                    <td>
                      {ticket.category || "—"}

                      {ticket.sub_department && (
                        <small>
                          {ticket.sub_department}
                        </small>
                      )}
                    </td>

                    <td>
                      <span
                        className={`
                          ma-pill
                          ma-priority-${String(
                            ticket.priority
                          ).toLowerCase()}
                        `}
                      >
                        {ticket.priority}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`
                          ma-pill
                          ma-status-${ticket.approval_status.toLowerCase()}
                        `}
                      >
                        {ticket.approval_status}
                      </span>
                    </td>

                    <td>
                      {formatDate(
                        ticket.created_at
                      )}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="
                          ma-button
                          ma-outline
                          ma-small
                        "
                        onClick={() =>
                          handleReview(ticket)
                        }
                      >
                        <Eye size={15} />

                        {ticket.approval_status ===
                        "Pending"
                          ? "Review"
                          : "View"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        <footer className="ma-pagination">
          <span>
            Total Requests: {data?.total ?? 0}
          </span>

          <button
            type="button"
            className="ma-button ma-outline"
            disabled={loading || page <= 1}
            onClick={() =>
              setPage((current) => current - 1)
            }
          >
            Previous
          </button>

          <span>
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            className="ma-button ma-outline"
            disabled={
              loading || page >= totalPages
            }
            onClick={() =>
              setPage((current) => current + 1)
            }
          >
            Next
          </button>
        </footer>
      </section>

      {/* REVIEW REQUEST MODAL CARD */}

      {selectedTicket && (
        <dialog
          ref={reviewRef}
          className="ma-review-dialog"
          aria-labelledby="ma-review-title"
          onCancel={(event) => {
            event.preventDefault();
            closeReview();
          }}
        >
          <section className="ma-panel ma-review">
            <header className="ma-header">
              <div>
                <h2 id="ma-review-title">Review Request</h2>

                <p>
                  {selectedTicket.ticket_number}
                  {" — "}
                  {selectedTicket.subject}
                </p>
              </div>

              <button
                type="button"
                className="ma-button ma-outline"
                disabled={saving}
                onClick={closeReview}
              >
                Close
              </button>
            </header>

            <div className="ma-detail-grid">
              <div>
                <small>Requester</small>

                <strong>
                  {selectedTicket.requester_name ||
                    selectedTicket.requester_email ||
                    "—"}
                </strong>
              </div>

              <div>
                <small>Service</small>

                <strong>
                  {selectedTicket.category}
                </strong>
              </div>

              <div>
                <small>Ticket Status</small>

                <strong>
                  {selectedTicket.status}
                </strong>
              </div>

              <div>
                <small>Approval Status</small>

                <strong>
                  {selectedTicket.approval_status}
                </strong>
              </div>
            </div>

            <p className="ma-description">
              {selectedTicket.description ||
                "No description available."}
            </p>

            {/* PENDING REQUEST ACTIONS */}

            {selectedTicket.approval_status ===
            "Pending" ? (
              <>
                <label className="ma-remarks">
                  Approval Remarks

                  <textarea
                    value={remarks}
                    maxLength={2000}
                    rows={2}
                    disabled={saving}
                    placeholder="Enter remarks (required for rejection)"
                    onChange={(event) =>
                      setRemarks(
                        event.target.value
                      )
                    }
                  />
                </label>

                {decisionError && (
                  <p className="ma-error">
                    {decisionError}
                  </p>
                )}

                <div className="ma-review-actions">
                  <button
                    type="button"
                    disabled={
                      saving || !remarks.trim()
                    }
                    className="
                      ma-button ma-reject
                    "
                    onClick={() =>
                      handleDecision("Rejected")
                    }
                  >
                    <XCircle size={16} />

                    Reject
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    className="
                      ma-button ma-approve
                    "
                    onClick={() =>
                      handleDecision("Approved")
                    }
                  >
                    <CheckCircle size={16} />

                    {saving
                      ? "Processing..."
                      : "Approve"}
                  </button>
                </div>
              </>
            ) : (
              <div className="ma-history">
                <strong>
                  Decision By:{" "}
                  {selectedTicket.approved_by ||
                    "—"}
                </strong>

                <span>
                  Decision Date:{" "}
                  {formatDate(
                    selectedTicket.decided_at
                  )}
                </span>

                <p>
                  Remarks:{" "}
                  {selectedTicket.approval_remarks ||
                    "No remarks provided."}
                </p>
              </div>
            )}
          </section>
        </dialog>
      )}
    </main>
  );
}