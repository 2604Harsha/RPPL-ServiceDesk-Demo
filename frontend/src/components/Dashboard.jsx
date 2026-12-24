import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  useSearchParams,
} from "react-router-dom";

import {
  Ticket,
  Clock,
  CheckCircle,
  PauseCircle,
  RefreshCw,
  AlertCircle,
  CalendarDays,
  ClipboardCheck,
  ArrowRight,
  ArrowLeft,
  Activity,
  Eye,
  BarChart3,
  Monitor,
  Siren,
  Search,
  UserX,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";

import api, { errorMessage } from "../api";

import ITAssets, {
  isITSupport,
} from "../pages/ITAssets";

import ManagerApprovals from "../components/ManagerApprovals";

import TeamManagement from "../components/TeamManagement";
import {
  ManagerPerformanceCards,
  ManagerHistory,
  ManagerHelp,
} from "../components/ManagerWorkspace";

import "../components/ManagerEscalation.css";

/* =========================================
   CONFIGURATION
========================================= */

const REFRESH_INTERVAL_MS = 15000;

const SLA_PAGE_SIZE = 50;

const PRIORITIES = [
  "All",
  "Critical",
  "High",
  "Medium",
  "Low",
];

const TEAM_MANAGEMENT_VIEWS = [
  "department-agents",
  "agent-performance",
  "workload-management",
  "task-management",
];

/* =========================================
   ROLE BASED PERMISSIONS
========================================= */

function getUserRole(user) {
  return String(user?.role || "")
    .trim()
    .toLowerCase();
}

function isDepartmentManager(user) {
  return (
    getUserRole(user) === "manager" &&
    user?.is_active !== false
  );
}

function canViewSLAAlerts(user) {
  return (
    user?.is_active !== false &&
    ["admin", "manager"].includes(
      getUserRole(user)
    )
  );
}

function canViewITAssets(user) {
  return (
    isDepartmentManager(user) &&
    isITSupport(user)
  );
}

/* =========================================
   TICKET STATUS CARDS
========================================= */

const cards = [
  {
    key: "new",
    label: "New Tickets",
    color: "blue",
    icon: Ticket,
  },
  {
    key: "assigned",
    label: "Assigned",
    color: "purple",
    icon: Activity,
  },
  {
    key: "in_progress",
    label: "In Progress",
    color: "cyan",
    icon: Clock,
  },
  {
    key: "pending_user",
    label: "Pending User",
    color: "orange",
    icon: AlertCircle,
  },
  {
    key: "on_hold",
    label: "On Hold",
    color: "yellow",
    icon: PauseCircle,
  },
  {
    key: "resolved",
    label: "Resolved",
    color: "green",
    icon: CheckCircle,
  },
  {
    key: "closed",
    label: "Closed",
    color: "gray",
    icon: CheckCircle,
  },
  {
    key: "reopened",
    label: "Reopened",
    color: "red",
    icon: RefreshCw,
  },
];

const statusLabels = {
  new: "New",
  assigned: "Assigned",
  in_progress: "In Progress",
  pending_user: "Pending User",
  on_hold: "On Hold",
  resolved: "Resolved",
  closed: "Closed",
  reopened: "Reopened",
};

/* =========================================
   DATE FORMAT
========================================= */

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
  });
}

/* =========================================
   DATE AND TIME FORMAT
========================================= */

function formatDateTime(value) {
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

function getEscalationLevel(ticket) {
  const value = String(
    ticket?.escalation_level ?? ""
  )
    .trim()
    .toUpperCase()
    .replace(/^LEVEL\s*/, "")
    .replace(/^L/, "");

  const level = Number(value);

  return [1, 2, 3].includes(level)
    ? level
    : null;
}

/* =========================================
   ESCALATION RECIPIENT
========================================= */

function getEscalationRecipient(ticket) {
  const role = String(
    ticket?.escalate_to_role || ""
  )
    .trim()
    .toLowerCase();

  const labels = {
    agent: "Assigned Agent",
    manager: "Department Manager",
    admin: "Admin",
    admin_manager: "Admin & Manager",
  };

  return labels[role] || "—";
}

/* =========================================
   SLA BREACH CHECK
========================================= */

function isSLABreached(ticket) {
  if (typeof ticket?.sla_breached === "boolean") {
    return ticket.sla_breached;
  }

  if (!ticket?.sla_deadline) {
    return false;
  }

  const deadline = new Date(
    ticket.sla_deadline
  ).getTime();

  if (Number.isNaN(deadline)) {
    return false;
  }

  return Date.now() >= deadline;
}

/* =========================================
   SLA OVERDUE DURATION
========================================= */

function getOverdueDuration(ticket) {
  if (!ticket?.sla_deadline) {
    return "—";
  }

  if (!isSLABreached(ticket)) {
    return "Not overdue";
  }

  let totalMinutes;

  if (
    ticket.overdue_minutes != null &&
    Number.isFinite(
      Number(ticket.overdue_minutes)
    )
  ) {
    totalMinutes = Math.max(
      0,
      Math.floor(
        Number(ticket.overdue_minutes)
      )
    );
  } else {
    const deadline = new Date(
      ticket.sla_deadline
    ).getTime();

    if (Number.isNaN(deadline)) {
      return "—";
    }

    totalMinutes = Math.max(
      0,
      Math.floor(
        (Date.now() - deadline) / 60000
      )
    );
  }

  const days = Math.floor(
    totalMinutes / 1440
  );

  const hours = Math.floor(
    (totalMinutes % 1440) / 60
  );

  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}

/* =========================================
   ESCALATION BADGE
========================================= */

function EscalationBadge({ ticket }) {
  const level = getEscalationLevel(ticket);

  if (!level) {
    return <span>—</span>;
  }

  const colors = {
    1: {
      color: "#92400e",
      background: "#fef3c7",
      border: "#fde68a",
    },
    2: {
      color: "#c2410c",
      background: "#fff7ed",
      border: "#fed7aa",
    },
    3: {
      color: "#b91c1c",
      background: "#fef2f2",
      border: "#fecaca",
    },
  };

  const Icon =
    level === 3
      ? ShieldAlert
      : AlertTriangle;

  const style = colors[level];

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "5px",
      }}
    >
      <span
        className="manager-escalation-badge"
        style={{
          color: style.color,
          background: style.background,
          border: `1px solid ${style.border}`,
          whiteSpace: "nowrap",
        }}
      >
        <Icon size={14} />

        Level {level}
      </span>

      <small>
        {getEscalationRecipient(ticket)}
      </small>
    </div>
  );
}

/* =========================================
   SLA PROGRESS BAR
========================================= */

function SLAProgress({ ticket }) {
  const rawPercentage =
    ticket?.sla_percentage;

  const hasPercentage =
    rawPercentage != null &&
    rawPercentage !== "" &&
    Number.isFinite(Number(rawPercentage));

  const percentage = hasPercentage
    ? Math.max(0, Number(rawPercentage))
    : null;

  const breached = isSLABreached(ticket);

  const status =
    ticket.sla_status ||
    (breached ? "Breached" : percentage != null && percentage >= 75 ? "At Risk" : "Within SLA");

  const color = breached
    ? "#dc2626"
    : getEscalationLevel(ticket) === 2
      ? "#ea580c"
      : "#d97706";

  return (
    <div
      style={{
        minWidth: "120px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          marginBottom: "6px",
        }}
      >
        <strong
          style={{
            color,
            fontSize: "13px",
          }}
        >
          {hasPercentage
            ? `${percentage.toFixed(1)}%`
            : "—"}
        </strong>
      </div>

      {hasPercentage && (
        <div
          className="agent-progress-track"
          role="progressbar"
          aria-label="SLA duration consumed"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(
            100,
            percentage
          )}
          aria-valuetext={`${percentage.toFixed(
            1
          )}% of SLA consumed`}
        >
          <div
            style={{
              width: `${Math.min(
                100,
                percentage
              )}%`,
              background: color,
            }}
          />
        </div>
      )}

      <small
        style={{
          display: "block",
          color,
          marginTop: "5px",
          fontWeight: 600,
        }}
      >
        {status}
      </small>
    </div>
  );
}

/* =========================================
   PRIORITY BADGE
========================================= */

function PriorityBadge({ priority }) {
  return (
    <span
      className={`agent-priority ${String(
        priority || ""
      ).toLowerCase()}`}
    >
      {priority || "—"}
    </span>
  );
}

/* =========================================
   STATISTICS CARD
========================================= */

function StatCard({
  label,
  value,
  color,
  icon: Icon,
  description,
  to,
  extraClass = "",
}) {
  const className =
    `agent-stat-card ${color || ""} ${extraClass}`.trim();

  const content = (
    <>
      <div className="agent-stat-top">
        <span>{label}</span>
        <Icon size={21} />
      </div>

      <strong>
        {value ?? "—"}
      </strong>

      <small>
        {description}

        {to && <ArrowRight size={12} />}
      </small>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <div className={className}>
      {content}
    </div>
  );
}

/* =========================================
   QUICK ACCESS LINK
========================================= */

function QuickAccessLink({
  to,
  icon: Icon,
  color,
  title,
  description,
}) {
  return (
    <Link to={to}>
      <span className={`quick-icon ${color}`}>
        <Icon />
      </span>

      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>

      <ArrowRight size={17} />
    </Link>
  );
}

/* =========================================
   REFRESH BUTTON
========================================= */

function RefreshButton({
  refreshing,
  onRefresh,
}) {
  return (
    <button
      type="button"
      className="manager-refresh-button"
      onClick={onRefresh}
      disabled={refreshing}
    >
      <RefreshCw
        size={15}
        className={
          refreshing
            ? "manager-spinning"
            : ""
        }
      />

      {refreshing
        ? "Refreshing..."
        : "Refresh"}
    </button>
  );
}

/* =========================================
   BACK TO DASHBOARD
========================================= */

function BackToDashboard() {
  return (
    <Link
      to="/dashboard"
      className="agent-text-link"
    >
      <ArrowLeft size={16} />
      Back to Dashboard
    </Link>
  );
}

/* =========================================
   ACCESS DENIED
========================================= */

function AccessDenied({ message }) {
  return (
    <div className="glass panel">
      <p className="error" role="alert">
        {message}
      </p>

      <BackToDashboard />
    </div>
  );
}

/* =========================================
   REUSABLE API AUTO REFRESH HOOK
========================================= */

function useDashboardRequest(
  endpoint,
  page = null
) {
  const requestRef = useRef(null);

  const requestKey =
    `${endpoint}:${page ?? ""}`;

  const [state, setState] = useState({
    key: requestKey,
    data: null,
    error: "",
    loading: true,
    refreshing: false,
    lastUpdated: "",
  });

  /* =====================================
     LOAD DATA
  ===================================== */

  const loadData = useCallback(
    async () => {
      if (requestRef.current) {
        return;
      }

      const controller =
        new AbortController();

      requestRef.current = controller;

      setState((previous) => {
        if (previous.key !== requestKey) {
          return {
            key: requestKey,
            data: null,
            error: "",
            loading: true,
            refreshing: true,
            lastUpdated: "",
          };
        }

        return {
          ...previous,
          refreshing: true,
        };
      });

      try {
        const params =
          page == null
            ? {
                _t: Date.now(),
              }
            : {
                page,
                limit: SLA_PAGE_SIZE,
                _t: Date.now(),
              };

        const response = await api.get(
          endpoint,
          {
            params,
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) {
          return;
        }

        if (
          !response.data ||
          typeof response.data !== "object"
        ) {
          throw new Error(
            "Invalid dashboard response."
          );
        }

        setState({
          key: requestKey,
          data: response.data,
          error: "",
          loading: false,
          refreshing: false,
          lastUpdated: formatDateTime(
            new Date()
          ),
        });

      } catch (err) {
        if (!controller.signal.aborted) {
          setState((previous) => ({
            ...previous,
            key: requestKey,
            loading: false,
            refreshing: false,
            error:
              errorMessage(err) ||
              "Unable to load dashboard data.",
          }));
        }
      } finally {
        if (
          requestRef.current === controller
        ) {
          requestRef.current = null;
        }
      }
    },
    [
      endpoint,
      page,
      requestKey,
    ]
  );

  /* =====================================
     AUTOMATIC REFRESH
  ===================================== */

  useEffect(() => {
    void loadData();

    const interval = setInterval(() => {
      if (!document.hidden) {
        void loadData();
      }
    }, REFRESH_INTERVAL_MS);

    function handleVisibilityChange() {
      if (!document.hidden) {
        void loadData();
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      requestRef.current?.abort();
      requestRef.current = null;
    };

  }, [loadData]);

  const currentState =
    state.key === requestKey
      ? state
      : {
          data: null,
          loading: true,
          refreshing: true,
          error: "",
          lastUpdated: "",
        };

  return {
    ...currentState,
    refresh: loadData,
  };
}

/* =========================================
   ESCALATION AND SLA TICKETS TABLE
========================================= */

function EscalationTable({
  tickets = [],
  title,
  description,
  isAlertView = false,
  loading = false,
}) {
  const [search, setSearch] =
    useState("");

  const [priority, setPriority] =
    useState("All");

  const [level, setLevel] =
    useState("All");

  const [slaStatus, setSLAStatus] =
    useState("All");

  /* =====================================
     APPLY FILTERS
  ===================================== */

  const filteredTickets = tickets.filter(
    (ticket) => {
      const searchValue = search
        .trim()
        .toLowerCase();

      const searchableText = [
        ticket.ticket_number,
        ticket.subject,
        ticket.requester_name,
        ticket.assigned_to_name,
        ticket.agent_name,
        ticket.category,
        ticket.status,
        ticket.escalation_rule_name,
        ticket.escalation_reason,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !searchValue ||
        searchableText.includes(
          searchValue
        );

      const matchesPriority =
        priority === "All" ||
        String(ticket.priority || "")
          .toLowerCase() ===
          priority.toLowerCase();

      const ticketLevel =
        getEscalationLevel(ticket);

      const matchesLevel =
        level === "All" ||
        (
          level === "None"
            ? ticketLevel === null
            : ticketLevel === Number(level)
        );

      const breached =
        isSLABreached(ticket);

      const matchesSLA =
        slaStatus === "All" ||
        (
          slaStatus === "Breached" &&
          breached
        ) ||
        (
          slaStatus === "At Risk" &&
          !breached
        );

      return (
        matchesSearch &&
        matchesPriority &&
        matchesLevel &&
        matchesSLA
      );
    }
  );

  /* =====================================
     CLEAR FILTERS
  ===================================== */

  function clearFilters() {
    setSearch("");
    setPriority("All");
    setLevel("All");
    setSLAStatus("All");
  }

  return (
    <section className="agent-panel manager-escalation-panel">

      {/* TABLE HEADER */}

      <div className="agent-panel-heading">

        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>

        <span className="manager-escalation-count">
          {filteredTickets.length} Tickets
          {isAlertView ? " on this page" : ""}
        </span>

      </div>

      {/* SEARCH AND FILTERS */}

      <div
        className="manager-escalation-filters"
        style={{
          flexWrap: "wrap",
        }}
      >

        <div className="manager-escalation-search">

          <Search size={18} />

          <input
            type="search"
            aria-label="Search tickets"
            placeholder="Search ticket ID, subject or agent..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

        </div>

        {/* PRIORITY FILTER */}

        <select
          aria-label="Filter by priority"
          value={priority}
          onChange={(event) =>
            setPriority(event.target.value)
          }
        >
          {PRIORITIES.map((item) => (
            <option
              key={item}
              value={item}
            >
              {item === "All"
                ? "All Priorities"
                : item}
            </option>
          ))}
        </select>

        {/* ESCALATION LEVEL FILTER */}

        <select
          aria-label="Filter by escalation level"
          value={level}
          onChange={(event) =>
            setLevel(event.target.value)
          }
        >
          <option value="All">
            All Levels
          </option>

          <option value="1">
            Level 1
          </option>

          <option value="2">
            Level 2
          </option>

          <option value="3">
            Level 3
          </option>

          {isAlertView && (
            <option value="None">
              No Matching Rule
            </option>
          )}
        </select>

        {/* SLA STATUS FILTER */}

        <select
          aria-label="Filter by SLA status"
          value={slaStatus}
          onChange={(event) =>
            setSLAStatus(event.target.value)
          }
        >
          <option value="All">
            All SLA Statuses
          </option>

          <option value="At Risk">
            At Risk
          </option>

          <option value="Breached">
            Breached
          </option>
        </select>

        <button
          type="button"
          className="secondary-button"
          onClick={clearFilters}
        >
          Clear Filters
        </button>

      </div>

      {/* ESCALATION TABLE */}

      <div className="agent-table-wrap">

        <table className="agent-table manager-escalation-table">

          <thead>
            <tr>
              <th>Ticket ID</th>
              <th>Subject</th>
              <th>Requester</th>
              <th>Assigned Agent</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Escalation Level</th>
              <th>Escalation Reason</th>
              <th>SLA Progress</th>
              <th>SLA Deadline (IST)</th>
              <th>Overdue</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {filteredTickets.map((ticket) => (
              <tr key={ticket.id}>

                {/* TICKET NUMBER */}

                <td className="agent-ticket-number">
                  {ticket.ticket_number}
                </td>

                {/* SUBJECT */}

                <td>
                  {ticket.subject}
                </td>

                {/* REQUESTER */}

                <td>
                  {ticket.requester_name ||
                    "—"}
                </td>

                {/* ASSIGNED AGENT */}

                <td>
                  {ticket.assigned_to_name ||
                    ticket.agent_name ||
                    "Unassigned"}
                </td>

                {/* PRIORITY */}

                <td>
                  <PriorityBadge
                    priority={ticket.priority}
                  />
                </td>

                {/* STATUS */}

                <td>
                  <span className="agent-status">
                    {ticket.status || "—"}
                  </span>
                </td>

                {/* ESCALATION LEVEL */}

                <td>
                  <EscalationBadge
                    ticket={ticket}
                  />
                </td>

                {/* ESCALATION REASON */}

                <td>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "5px",
                    }}
                  >

                    <span className="manager-escalation-badge">

                      <AlertCircle size={13} />

                      {ticket.escalation_reason ||
                        (
                          isSLABreached(ticket)
                            ? "SLA Breached"
                            : "—"
                        )}

                    </span>

                    {ticket.escalation_rule_name && (
                      <small>
                        {ticket.escalation_rule_name}
                      </small>
                    )}

                    {ticket.escalated_at && (
                      <small>
                        Escalation eligible:{" "}
                        {formatDateTime(
                          ticket.escalated_at
                        )}
                      </small>
                    )}

                  </div>

                </td>

                {/* SLA PROGRESS */}

                <td>
                  <SLAProgress
                    ticket={ticket}
                  />
                </td>

                {/* SLA DEADLINE */}

                <td>
                  {formatDateTime(
                    ticket.sla_deadline
                  )}
                </td>

                {/* OVERDUE DURATION */}

                <td>
                  <span
                    className={
                      isSLABreached(ticket)
                        ? "manager-overdue-text"
                        : ""
                    }
                  >
                    {getOverdueDuration(
                      ticket
                    )}
                  </span>
                </td>

                {/* VIEW TICKET */}

                <td>
                  <Link
                    to={`/tickets/${ticket.id}`}
                    className="agent-view-link"
                  >
                    <Eye size={15} />
                    View
                  </Link>
                </td>

              </tr>
            ))}

            {/* EMPTY STATE */}

            {filteredTickets.length === 0 && (
              <tr>
                <td
                  colSpan={12}
                  className="agent-empty"
                >
                  {loading
                    ? "Loading tickets..."
                    : tickets.length === 0
                    ? "No tickets available."
                    : "No tickets match your filters."}
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </div>

    </section>
  );
}

/* =========================================
   ESCALATED DEPARTMENT TICKETS
   MANAGER ONLY
========================================= */

function EscalatedTicketsView({
  data,
  refreshing,
  lastUpdated,
  error,
  onRefresh,
}) {
  const hasEscalationData =
    Array.isArray(
      data?.escalated_tickets
    );

  const tickets = hasEscalationData
    ? data.escalated_tickets
    : [];

  const summary =
    data?.escalation_summary || {};

  function countPriority(priority) {
    return tickets.filter(
      (ticket) =>
        String(ticket.priority || "")
          .toLowerCase() ===
        priority.toLowerCase()
    ).length;
  }

  const totalEscalated =
    summary.total ??
    data?.escalated ??
    (
      hasEscalationData
        ? tickets.length
        : "—"
    );

  const breachedCount =
    summary.sla_breached ??
    (
      hasEscalationData
        ? tickets.filter(
            isSLABreached
          ).length
        : "—"
    );

  return (
    <div className="agent-dashboard department-manager-dashboard">

      {/* PAGE HEADER */}

      <div className="agent-section-heading">

        <div>
          <h2>Escalated Tickets</h2>

          <p>
            Monitor department tickets
            requiring escalation attention.
          </p>

          {lastUpdated && (
            <small className="manager-last-updated">
              Last updated: {lastUpdated} IST
            </small>
          )}
        </div>

        <div className="manager-heading-actions">

          <RefreshButton
            refreshing={refreshing}
            onRefresh={onRefresh}
          />

          <Link
            to="/dashboard?view=sla-alerts"
            className="agent-text-link"
          >
            <Clock size={16} />
            SLA Alerts
          </Link>

          <BackToDashboard />

        </div>

      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <div
          className="error"
          role="alert"
        >
          {error}
        </div>
      )}

      {!hasEscalationData && (
        <div
          className="error"
          role="alert"
        >
          Escalation data is unavailable.
          Check the dashboard backend API.
        </div>
      )}

      {/* ESCALATION STATISTICS */}

      <section className="agent-stat-grid">

        <StatCard
          label="Total Escalated"
          value={totalEscalated}
          color="red"
          icon={Siren}
          description="Requires escalation attention"
        />

        <StatCard
          label="SLA Breached"
          value={breachedCount}
          color="orange"
          icon={Clock}
          description="Resolution deadline exceeded"
        />

        <StatCard
          label="Critical Tickets"
          value={
            summary.critical ??
            (
              hasEscalationData
                ? countPriority("Critical")
                : "—"
            )
          }
          color="red"
          icon={AlertCircle}
          description="Immediate action required"
        />

        <StatCard
          label="High Priority"
          value={
            summary.high ??
            (
              hasEscalationData
                ? countPriority("High")
                : "—"
            )
          }
          color="orange"
          icon={Activity}
          description="High priority escalations"
        />

        <StatCard
          label="Medium Priority"
          value={
            summary.medium ??
            (
              hasEscalationData
                ? countPriority("Medium")
                : "—"
            )
          }
          color="blue"
          icon={Clock}
          description="Medium priority escalations"
        />

        <StatCard
          label="Low Priority"
          value={
            summary.low ??
            (
              hasEscalationData
                ? countPriority("Low")
                : "—"
            )
          }
          color="green"
          icon={Ticket}
          description="Low priority escalations"
        />

      </section>

      {/* ESCALATED TICKETS */}

      <EscalationTable
        tickets={tickets}
        title="Escalated Department Tickets"
        description="Review escalation levels, SLA progress and overdue department tickets."
      />

    </div>
  );
}

/* =========================================
   SLA ALERTS VIEW
   ADMIN / MANAGER
========================================= */

function SLAAlertsView({ user }) {
  const [page, setPage] =
    useState(1);

  const {
    data,
    loading,
    refreshing,
    error,
    lastUpdated,
    refresh,
  } = useDashboardRequest(
    "/sla/alerts",
    page
  );

  const role = getUserRole(user);

  const validResponse =
    Array.isArray(data?.items);

  const tickets = validResponse
    ? data.items
    : [];

  const total = validResponse
    ? Number(data.total ?? tickets.length)
    : null;

  const breachedCount = validResponse
    ? Number(data.sla_breached ?? 0)
    : null;

  const atRiskCount = validResponse
    ? Math.max(0, total - breachedCount)
    : null;

  const totalPages = Math.max(
    1,
    Math.ceil(
      (total ?? 0) / SLA_PAGE_SIZE
    )
  );

  /* =====================================
     CORRECT PAGE AFTER TICKET RESOLUTION
  ===================================== */

  useEffect(() => {
    if (
      validResponse &&
      page > totalPages
    ) {
      setPage(totalPages);
    }
  }, [
    validResponse,
    page,
    totalPages,
  ]);

  const description =
    role === "admin"
      ? "Monitor SLA alerts across all accessible departments."
      : role === "manager"
      ? "Monitor SLA alerts and escalations in your department."
      : "Monitor SLA alerts for your assigned tickets.";

  return (
    <div className="agent-dashboard department-manager-dashboard">

      {/* SLA PAGE HEADER */}

      <div className="agent-section-heading">

        <div>

          <h2>SLA Alerts</h2>

          <p>{description}</p>

          {lastUpdated && (
            <small className="manager-last-updated">
              Last updated: {lastUpdated} IST
            </small>
          )}

        </div>

        <div className="manager-heading-actions">

          <RefreshButton
            refreshing={refreshing}
            onRefresh={refresh}
          />

          <BackToDashboard />

        </div>

      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <div
          className="error"
          role="alert"
        >
          {error}
        </div>
      )}

      {data && !validResponse && (
        <div
          className="error"
          role="alert"
        >
          Invalid SLA alerts response.
          Check the /api/sla/alerts endpoint.
        </div>
      )}

      {/* SLA ALERT STATISTICS */}

      <section className="agent-stat-grid">

        <StatCard
          label="Total SLA Alerts"
          value={total}
          color="blue"
          icon={Siren}
          description="Active SLA alerts"
        />

        <StatCard
          label="At Risk"
          value={atRiskCount}
          color="orange"
          icon={AlertTriangle}
          description="75% or more of resolution SLA consumed"
        />

        <StatCard
          label="SLA Breached"
          value={breachedCount}
          color="red"
          icon={ShieldAlert}
          description="SLA deadline reached or exceeded"
        />

      </section>

      {/* SLA ALERT TICKETS */}

      <EscalationTable
        tickets={tickets}
        title="SLA Alert Tickets"
        description="Review SLA deadlines and escalation rules matching your role. Filters apply to the current page."
        isAlertView={true}
        loading={loading}
      />

      {/* PAGINATION */}

      {validResponse && total > SLA_PAGE_SIZE && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            padding: "16px 0",
          }}
        >

          <span>
            Page {page} of {totalPages}
            {" • "}
            {total} alerts
          </span>

          <div
            style={{
              display: "flex",
              gap: "10px",
            }}
          >

            <button
              type="button"
              className="secondary-button"
              disabled={
                page <= 1 ||
                loading
              }
              onClick={() =>
                setPage((previous) =>
                  Math.max(1, previous - 1)
                )
              }
            >
              <ArrowLeft size={15} />
              Previous
            </button>

            <button
              type="button"
              className="secondary-button"
              disabled={
                page >= totalPages ||
                loading
              }
              onClick={() =>
                setPage((previous) =>
                  Math.min(
                    totalPages,
                    previous + 1
                  )
                )
              }
            >
              Next
              <ArrowRight size={15} />
            </button>

          </div>

        </div>
      )}

    </div>
  );
}

/* =========================================
   RECENT TICKETS TABLE
========================================= */

function RecentTickets({
  tickets,
  scopeLabel,
}) {
  return (
    <div className="agent-panel">

      <div className="agent-panel-heading">

        <div>
          <h3>
            Recent {scopeLabel} Tickets
          </h3>

          <p>
            Latest accessible tickets
          </p>
        </div>

        <Link to="/tickets">
          View All Tickets
        </Link>

      </div>

      <div className="agent-table-wrap">

        <table className="agent-table">

          <thead>
            <tr>
              <th>Ticket ID</th>
              <th>Subject</th>
              <th>Requester</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Created</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {tickets.map((ticket) => (
              <tr key={ticket.id}>

                <td className="agent-ticket-number">
                  {ticket.ticket_number}
                </td>

                <td>
                  {ticket.subject}
                </td>

                <td>
                  {ticket.requester_name ||
                    "—"}
                </td>

                <td>
                  <PriorityBadge
                    priority={ticket.priority}
                  />
                </td>

                <td>
                  <span className="agent-status">
                    {ticket.status || "—"}
                  </span>
                </td>

                <td>
                  {formatDate(
                    ticket.created_at
                  )}
                </td>

                <td>
                  <Link
                    to={`/tickets/${ticket.id}`}
                    className="agent-view-link"
                  >
                    <Eye size={15} />
                    View
                  </Link>
                </td>

              </tr>
            ))}

            {tickets.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="agent-empty"
                >
                  No tickets received yet.
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </div>

    </div>
  );
}

/* =========================================
   DEPARTMENT DASHBOARD OVERVIEW
========================================= */

function DashboardOverview({
  title,
  subtitle,
  user,
  currentView,
}) {
  const {
    data,
    loading,
    error,
    refreshing,
    lastUpdated,
    refresh,
  } = useDashboardRequest(
    "/dashboard"
  );

  const role = getUserRole(user);

  const isManager =
    isDepartmentManager(user);

  const showITAssets =
    canViewITAssets(user);

  const showSLAAlerts =
    canViewSLAAlerts(user);

  /* =====================================
     LOADING STATE
  ===================================== */

  if (loading && !data) {
    return (
      <div className="agent-loading">
        Loading dashboard...
      </div>
    );
  }

  /* =====================================
     ERROR STATE
  ===================================== */

  if (!data) {
    return (
      <div className="glass panel">

        <p
          className="error"
          role="alert"
        >
          {error ||
            "Unable to load dashboard."}
        </p>

        <button
          type="button"
          className="secondary-button"
          onClick={refresh}
          disabled={refreshing}
        >
          <RefreshCw size={16} />
          Retry
        </button>

      </div>
    );
  }

  /* =====================================
     ESCALATED TICKETS VIEW
  ===================================== */

  if (currentView === "escalated") {
    return (
      <EscalatedTicketsView
        data={data}
        refreshing={refreshing}
        lastUpdated={lastUpdated}
        error={error}
        onRefresh={refresh}
      />
    );
  }

  /* =====================================
     DASHBOARD DATA
  ===================================== */

  const recentTickets =
    Array.isArray(data.recent_tickets)
      ? data.recent_tickets
      : [];

  const statusChart =
    Array.isArray(data.status_chart)
      ? data.status_chart
      : [];

  const unassignedCount =
    data.unassigned ?? "—";

  const approvalsPendingCount =
    data.approvals_pending ?? "—";

  const escalatedCount =
    data.escalated ??
    (
      Array.isArray(data.escalated_tickets)
        ? data.escalated_tickets.length
        : "—"
    );

  const firstName =
    user?.full_name
      ?.trim()
      .split(/\s+/)[0] ||
    (
      isManager
        ? "Manager"
        : "User"
    );

  const scopeLabel =
    isManager
      ? "Department"
      : role === "agent"
      ? "Assigned"
      : "All";

  const workspaceLabel =
    isManager
      ? "DEPARTMENT MANAGER WORKSPACE"
      : role === "admin"
      ? "ADMIN WORKSPACE"
      : "AGENT WORKSPACE";

  /* =====================================
     MAIN DASHBOARD UI
  ===================================== */

  return (
    <div className="agent-dashboard department-manager-dashboard">

      {/* =================================
          WELCOME SECTION
      ================================= */}

      <section className="agent-welcome">

        <div>

          <span className="agent-eyebrow">
            {workspaceLabel}
          </span>

          <h1>
            Welcome, {firstName}!
          </h1>

          <p>
            {subtitle ||
              (
                isManager
                  ? "Monitor department tickets, track team performance, manage progress, and monitor service-level targets."
                  : "Monitor tickets, track progress and manage service-level targets."
              )}
          </p>

          <div className="agent-welcome-meta">

            <span>
              {user?.department ||
                title ||
                "Department"}
            </span>

          </div>

          {lastUpdated && (
            <small className="manager-last-updated">
              Last updated: {lastUpdated} IST
            </small>
          )}

        </div>

      </section>

      {/* =================================
          TICKET OVERVIEW HEADER
      ================================= */}

      <div className="agent-section-heading">

        <div>
          <h2>
            {scopeLabel} Ticket Overview
          </h2>

          <p>
            Statistics of all accessible tickets
          </p>
        </div>

        <div className="manager-heading-actions">

          <RefreshButton
            refreshing={refreshing}
            onRefresh={refresh}
          />

          <Link
            to="/tickets"
            className="agent-text-link"
          >
            View {scopeLabel} Tickets
            <ArrowRight size={16} />
          </Link>

        </div>

      </div>

      {/* ERROR NOTIFICATION */}

      {error && (
        <div
          className="error"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* =================================
          DASHBOARD STATISTICS
      ================================= */}

      <section className="agent-stat-grid">

        {/* TOTAL TICKETS */}

        <StatCard
          label={`Total ${scopeLabel} Tickets`}
          value={data.total ?? 0}
          color="total-card"
          icon={Ticket}
          description="All accessible tickets"
          to="/tickets"
        />

        {/* UNASSIGNED TICKETS */}

        {isManager && (
          <StatCard
            label="Unassigned Tickets"
            value={unassignedCount}
            color="orange"
            icon={UserX}
            description="Awaiting agent assignment"
            to="/tickets?assignment=unassigned"
          />
        )}

        {/* EXISTING TICKET STATUS CARDS */}

        {cards.map((card) => (
          <StatCard
            key={card.key}
            label={card.label}
            value={data[card.key] ?? 0}
            color={card.color}
            icon={card.icon}
            description={`View ${scopeLabel.toLowerCase()} tickets`}
            to={`/tickets?status=${encodeURIComponent(
              statusLabels[card.key]
            )}`}
          />
        ))}

        {/* PENDING APPROVALS */}

        {isManager && (
          <StatCard
            label="Pending Approvals"
            value={approvalsPendingCount}
            color="purple"
            icon={ClipboardCheck}
            description="Awaiting manager approval"
            to="/dashboard?view=approvals"
          />
        )}

        {/* ESCALATED TICKETS */}

        {showSLAAlerts && (
          <StatCard
            label="Escalated Tickets"
            value={escalatedCount}
            color="red"
            icon={Siren}
            description="Requires escalation attention"
            to="/dashboard?view=escalated"
            extraClass="manager-escalated-card"
          />
        )}

        {/* SLA BREACHED TICKETS */}

        {showSLAAlerts && (
          <StatCard
            label="SLA Breached"
            value={data.sla_breached ?? 0}
            color="red"
            icon={ShieldAlert}
            description="View active SLA alerts"
            to="/dashboard?view=sla-alerts"
          />
        )}

      </section>

      {isManager && <ManagerPerformanceCards />}

      {/* =================================
          ESCALATION ALERT
      ================================= */}

      {showSLAAlerts &&
        Number(escalatedCount) > 0 && (
          <section
            className="manager-escalation-alert"
            role="status"
          >

            <div className="manager-escalation-alert-icon">
              <Siren size={25} />
            </div>

            <div className="manager-escalation-alert-content">

              <h3>
                Escalated Tickets Require Attention
              </h3>

              <p>
                You have {escalatedCount}{" "}
                escalated ticket
                {Number(escalatedCount) !== 1
                  ? "s"
                  : ""}{" "}
                in your department.

                Review their escalation levels
                and SLA deadlines.
              </p>

            </div>

            <Link
              to="/dashboard?view=escalated"
              className="manager-escalation-alert-link"
            >
              View Escalated Tickets

              <ArrowRight size={16} />
            </Link>

          </section>
        )}

      {/* =================================
          SLA BREACH ALERT
      ================================= */}

      {showSLAAlerts &&
        Number(data.sla_breached) > 0 && (
          <section
            className="manager-escalation-alert"
            role="status"
          >

            <div className="manager-escalation-alert-icon">
              <ShieldAlert size={25} />
            </div>

            <div className="manager-escalation-alert-content">

              <h3>
                SLA Breached Tickets
              </h3>

              <p>
                {data.sla_breached} active ticket
                {Number(data.sla_breached) !== 1
                  ? "s have"
                  : " has"}{" "}
                exceeded the configured SLA deadline.
              </p>

            </div>

            <Link
              to="/dashboard?view=sla-alerts"
              className="manager-escalation-alert-link"
            >
              View SLA Alerts

              <ArrowRight size={16} />
            </Link>

          </section>
        )}

      {/* =================================
          RECENT TICKETS AND QUICK ACCESS
      ================================= */}

      <section className="agent-content-grid">

        {/* RECENT TICKETS */}

        <RecentTickets
          tickets={recentTickets}
          scopeLabel={scopeLabel}
        />

        {/* QUICK ACCESS */}

        <div className="agent-panel agent-quick-panel">

          <h3>Quick Access</h3>

          <p>
            Frequently used workspace tools
          </p>

          {/* IT ASSET REGISTER */}

          {showITAssets && (
            <QuickAccessLink
              to="/dashboard?view=register"
              icon={Monitor}
              color="blue"
              title="View Asset Register"
              description="View site-wise IT assets and employee allocations"
            />
          )}

          {/* ALL TICKETS */}

          <QuickAccessLink
            to="/tickets"
            icon={Ticket}
            color="blue"
            title={`All ${scopeLabel} Tickets`}
            description="View and monitor tickets"
          />

          {/* UNASSIGNED TICKETS */}

          {isManager && (
            <QuickAccessLink
              to="/tickets?assignment=unassigned"
              icon={UserX}
              color="orange"
              title="Unassigned Tickets"
              description="View tickets awaiting agent assignment"
            />
          )}

          {/* APPROVALS */}

          {isManager && (
            <QuickAccessLink
              to="/dashboard?view=approvals"
              icon={ClipboardCheck}
              color="purple"
              title="Approvals"
              description="Review and manage approval requests"
            />
          )}

          {/* ESCALATED TICKETS */}

          {showSLAAlerts && (
            <QuickAccessLink
              to="/dashboard?view=escalated"
              icon={Siren}
              color="manager-escalation-quick-icon"
              title="Escalated Tickets"
              description="Monitor tickets requiring escalation attention"
            />
          )}

          {/* SLA ALERTS */}

          {showSLAAlerts && (
            <QuickAccessLink
              to="/dashboard?view=sla-alerts"
              icon={AlertTriangle}
              color="orange"
              title="SLA Alerts"
              description="Monitor SLA risks, breaches and escalation levels"
            />
          )}

          {/* TICKET CALENDAR */}

          <QuickAccessLink
            to="/ticket-calendar"
            icon={CalendarDays}
            color="purple"
            title="Ticket Calendar"
            description="View ticket schedules"
          />

          {/* REPORTS */}

          <QuickAccessLink
            to="/reports"
            icon={BarChart3}
            color="green"
            title={
              isManager
                ? "Department Reports"
                : "Reports"
            }
            description="Monitor ticket performance"
          />

          {/* SLA MEASUREMENT */}

          <QuickAccessLink
            to="/sla-measurement"
            icon={Clock}
            color="orange"
            title="SLA Measurement"
            description="Monitor service-level targets"
          />

        </div>

      </section>

      {/* =================================
          STATUS SUMMARY AND SLA MONITORING
      ================================= */}

      <section className="agent-bottom-grid">

        {/* TICKET STATUS SUMMARY */}

        <div className="agent-panel">

          <h3>
            {scopeLabel} Ticket Status Summary
          </h3>

          <p>
            Distribution of tickets by status
          </p>

          {statusChart.map((item) => {
            const percentage = data.total
              ? Math.round(
                  (
                    Number(item.value) /
                    Number(data.total)
                  ) * 100
                )
              : 0;

            return (
              <div
                key={item.name}
                className="agent-progress-item"
              >

                <div>
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>

                <div className="agent-progress-track">

                  <div
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          percentage
                        )
                      )}%`,
                    }}
                  />

                </div>

              </div>
            );
          })}

          {statusChart.length === 0 && (
            <p>
              No ticket status information
              available.
            </p>
          )}

        </div>

        {/* SLA MONITORING */}

        {showSLAAlerts && (<div className="agent-panel agent-sla-panel">

          <div className="agent-sla-icon">
            <Clock size={26} />
          </div>

          <h3>
            {isManager
              ? "Department SLA Monitoring"
              : "SLA Monitoring"}
          </h3>

          <p>
            Tickets currently beyond their
            configured SLA deadline
          </p>

          <strong>
            {data.sla_breached ?? 0}
          </strong>

          <span>
            Breached tickets
          </span>
          <p>Response SLA breached: {data.response_sla_breached ?? 0}</p>

          {showSLAAlerts && (
            <Link to="/dashboard?view=sla-alerts">
              View SLA Alerts
              <ArrowRight size={15} />
            </Link>
          )}

          <Link to="/sla-measurement">
            View SLA Measurement
            <ArrowRight size={15} />
          </Link>

        </div>)}

      </section>

    </div>
  );
}

/* =========================================
   IT ASSET REGISTER VIEW
========================================= */

function AssetRegisterView() {
  return (
    <div className="agent-dashboard department-manager-dashboard">

      <div className="agent-section-heading">

        <div>

          <h2>
            IT Asset Register
          </h2>

          <p>
            View site-wise IT assets and
            employee allocation details.
          </p>

        </div>

        <div className="manager-heading-actions">
          <BackToDashboard />
        </div>

      </div>

      <ITAssets readOnly={true} />

    </div>
  );
}

/* =========================================
   MAIN DASHBOARD COMPONENT
========================================= */

export default function Dashboard({
  title,
  subtitle,
  departmentCode,
  user,
}) {
  const [searchParams] =
    useSearchParams();

  const currentView =
    searchParams.get("view");

  const isManager =
    isDepartmentManager(user);

  const userScopeKey = [
    user?.id,
    user?.role,
    user?.department_id,
    user?.sub_department_id,
    departmentCode,
  ].join("-");

  if (["activity-history", "escalation-history", "help-support"].includes(currentView)) {
    if (!isManager) return <AccessDenied message="Department manager access required." />;
    if (currentView === "help-support") return <ManagerHelp key={userScopeKey} />;
    return <ManagerHistory key={`${userScopeKey}-${currentView}`}
      kind={currentView === "escalation-history" ? "escalation" : "activity"} />;
  }

  /* =====================================
     TEAM MANAGEMENT
  ===================================== */

  if (
    TEAM_MANAGEMENT_VIEWS.includes(
      currentView
    )
  ) {
    if (!isManager) {
      return (
        <AccessDenied
          message="Access denied. Only department managers can access Team Management."
        />
      );
    }

    return (
      <TeamManagement
        key={`${userScopeKey}-${currentView}`}
        view={currentView}
      />
    );
  }

  /* =====================================
     APPROVALS VIEW
  ===================================== */

  if (currentView === "approvals") {
    if (!isManager) {
      return (
        <AccessDenied
          message="Access denied. Only department managers can access approvals."
        />
      );
    }

    return (
      <ManagerApprovals
        key={userScopeKey}
      />
    );
  }

  /* =====================================
     IT ASSET REGISTER
  ===================================== */

  if (currentView === "register") {
    if (!canViewITAssets(user)) {
      return (
        <AccessDenied
          message="Access denied. Only IT department managers can access this asset register."
        />
      );
    }

    return (
      <AssetRegisterView
        key={userScopeKey}
      />
    );
  }

  /* =====================================
     SLA ALERTS
     ADMIN / MANAGER
  ===================================== */

  if (currentView === "sla-alerts") {
    if (!canViewSLAAlerts(user)) {
      return (
        <AccessDenied
          message="Access denied. Only admins and department managers can access SLA alerts."
        />
      );
    }

    return (
      <SLAAlertsView
        key={userScopeKey}
        user={user}
      />
    );
  }

  /* =====================================
     ESCALATED TICKETS PERMISSION
  ===================================== */

  if (
    currentView === "escalated" &&
    !canViewSLAAlerts(user)
  ) {
    return (
      <AccessDenied
        message="Access denied. Only admins and department managers can access this escalated tickets view."
      />
    );
  }

  /* =====================================
     MAIN DASHBOARD
  ===================================== */

  return (
    <DashboardOverview
      key={userScopeKey}
      title={title}
      subtitle={subtitle}
      user={user}
      currentView={currentView}
    />
  );
}