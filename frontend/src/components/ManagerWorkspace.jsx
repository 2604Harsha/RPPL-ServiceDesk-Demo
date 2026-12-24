import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CircleHelp,
  Clock,
  Gauge,
  History,
  ListChecks,
  Megaphone,
  RefreshCw,
  Search,
  Siren,
  Star,
  Users,
} from "lucide-react";

import api from "../api";

import "./ManagerWorkspace.css";

const PAGE_SIZE = 20;
const REFRESH_MS = 60000;

/* =========================================
   DATE AND NUMBER HELPERS
========================================= */

function dateRange() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(new Date());

  const get = (type) =>
    parts.find((item) => item.type === type)?.value;

  const end = `${get("year")}-${get("month")}-${get("day")}`;

  const start = new Date(`${end}T00:00:00Z`);

  start.setUTCDate(start.getUTCDate() - 29);

  return {
    date_from: start.toISOString().slice(0, 10),
    date_to: end,
  };
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

function numeric(value, suffix = "", decimals = 0) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }

  return (
    Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }) + suffix
  );
}

function apiError(error) {
  const detail = error?.response?.data?.detail;

  if (typeof detail === "string") {
    return detail;
  }

  return "Unable to load information. Please retry.";
}

/* =========================================
   COMMON PAGE HEADER
========================================= */

function PageHeader({
  title,
  description,
  icon: Icon,
  onRefresh,
  loading = false,
}) {
  return (
    <header className="mw-header">
      <div className="mw-title">
        <span className="mw-title-icon">
          <Icon size={24} />
        </span>

        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>

      <div className="mw-actions">
        <Link
          className="mw-button"
          to="/dashboard"
        >
          <ArrowLeft size={15} />
          Dashboard
        </Link>

        {onRefresh && (
          <button
            type="button"
            className="mw-button"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={15} />

            {loading ? "Refreshing..." : "Refresh"}
          </button>
        )}
      </div>
    </header>
  );
}

/* =========================================
   DEPARTMENT PERFORMANCE CARDS
========================================= */

export function ManagerPerformanceCards() {
  const [state, setState] = useState({
    team: null,
    tasks: null,
    error: "",
    loading: true,
  });

  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    let controller = null;

    async function load() {
      if (controller) return;

      controller = new AbortController();

      const options = {
        signal: controller.signal,
      };

      setState((previous) => ({
        ...previous,
        loading: true,
      }));

      try {
        const results = await Promise.allSettled([
          api.get("/manager/team/overview", {
            ...options,
            params: dateRange(),
          }),

          api.get("/manager/team/tasks", {
            ...options,
            params: {
              search: "",
              status: "All",
              page: 1,
              limit: PAGE_SIZE,
            },
          }),
        ]);

        if (!active) return;

        const [teamResult, taskResult] = results;

        const teamSummary =
          teamResult.status === "fulfilled"
            ? teamResult.value.data?.summary
            : null;

        const taskSummary =
          taskResult.status === "fulfilled"
            ? taskResult.value.data?.summary
            : null;

        setState({
          team: teamSummary || null,
          tasks: taskSummary || null,
          loading: false,

          error:
            !teamSummary || !taskSummary
              ? "Some performance metrics could not be loaded."
              : "",
        });
      } catch (error) {
        if (active) {
          setState((previous) => ({
            ...previous,
            loading: false,
            error: apiError(error),
          }));
        }
      } finally {
        controller = null;
      }
    }

    void load();

    const timer = setInterval(() => {
      if (!document.hidden) {
        void load();
      }
    }, REFRESH_MS);

    return () => {
      active = false;

      clearInterval(timer);

      controller?.abort();
    };
  }, [revision]);

  const team = state.team || {};
  const tasks = state.tasks || {};

  const pendingTasks =
    tasks.todo != null &&
    tasks.in_progress != null
      ? Number(tasks.todo) +
        Number(tasks.in_progress)
      : null;

  const cards = [
    {
      label: "SLA Compliance",
      value: numeric(team.sla_compliance, "%", 1),
      detail: "Last 30 days",
      icon: Gauge,
      to: "/dashboard?view=agent-performance",
      tone: "purple",
    },
    {
      label: "Average Resolution Time",
      value: numeric(
        team.average_resolution_hours,
        " hrs",
        1
      ),
      detail: "Last 30 days",
      icon: Clock,
      to: "/dashboard?view=agent-performance",
      tone: "orange",
    },
    {
      label: "Customer Satisfaction",
      value: numeric(team.rating, " / 5", 1),
      detail: "Last 30 days",
      icon: Star,
      to: "/feedback-results",
      tone: "blue",
    },
    {
      label: "Active Agents",
      value: numeric(team.active_agents),
      detail: "Active agent accounts",
      icon: Users,
      to: "/dashboard?view=department-agents",
      tone: "green",
    },
    {
      label: "Pending Tasks",
      value: numeric(pendingTasks),
      detail: "To Do + In Progress",
      icon: ListChecks,
      to: "/dashboard?view=task-management",
      tone: "purple",
    },
  ];

  return (
    <section
      className="mw-performance"
      aria-busy={state.loading}
    >
      <div className="mw-section-heading">
        <div>
          <h2>Department Performance</h2>

          <p>
            Ticket performance, active agents and
            pending tasks
          </p>
        </div>

        <button
          type="button"
          className="mw-button"
          disabled={state.loading}
          onClick={() =>
            setRevision((value) => value + 1)
          }
        >
          <RefreshCw size={15} />

          {state.loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {state.error && (
        <p className="mw-error" role="alert">
          {state.error} Please refresh.
        </p>
      )}

      <div className="mw-metric-grid">
        {cards.map(
          ({
            label,
            value,
            detail,
            icon: Icon,
            to,
            tone,
          }) => (
            <Link
              key={label}
              className={`mw-metric mw-${tone}`}
              to={to}
            >
              <span className="mw-metric-top">
                {label}

                <Icon size={19} />
              </span>

              <strong>{value}</strong>

              <small>
                {detail}

                <ArrowRight size={13} />
              </small>
            </Link>
          )
        )}
      </div>
    </section>
  );
}

/* =========================================
   ACTIVITY AND ESCALATION HISTORY
========================================= */

export function ManagerHistory({
  kind = "activity",
}) {
  const escalation = kind === "escalation";

  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const [state, setState] = useState({
    data: null,
    loading: true,
    error: "",
  });

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    setState({
      data: null,
      loading: true,
      error: "",
    });

    async function loadHistory() {
      try {
        const params = {
          kind,
          page,
          limit: PAGE_SIZE,
          search,
        };

        if (escalation && level) {
          params.level = Number(level);
        }

        const { data } = await api.get(
          "/manager/ticket-history",
          {
            params,
            signal: controller.signal,
          }
        );

        if (!active) return;

        if (!Array.isArray(data?.items)) {
          throw new Error("Invalid history response");
        }

        setState({
          data,
          loading: false,
          error: "",
        });
      } catch (error) {
        if (!active) return;

        setState({
          data: null,
          loading: false,
          error: apiError(error),
        });
      }
    }

    void loadHistory();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    kind,
    escalation,
    page,
    search,
    level,
    revision,
  ]);

  const { data, loading, error } = state;

  const currentPage = data?.page ?? page;

  const totalPages = Math.max(
    1,
    Math.ceil((data?.total ?? 0) / PAGE_SIZE)
  );

  const items = data?.items ?? [];

  function handleSearch(event) {
    event.preventDefault();

    setPage(1);
    setSearch(draft.trim());

    setRevision((value) => value + 1);
  }

  function clearFilters() {
    setDraft("");
    setSearch("");
    setLevel("");
    setPage(1);

    setRevision((value) => value + 1);
  }

  return (
    <section className="mw-page">
      <PageHeader
        title={
          escalation
            ? "Escalation History"
            : "Activity History"
        }
        description={
          escalation
            ? "Review recorded escalation notifications and previous SLA cycles."
            : "Monitor recorded ticket activities within your department."
        }
        icon={escalation ? Siren : Activity}
        loading={loading}
        onRefresh={() =>
          setRevision((value) => value + 1)
        }
      />

      <div className="mw-panel">
        {/* FILTERS */}

        <form
          className="mw-filters"
          onSubmit={handleSearch}
        >
          <label className="mw-field">
            Search

            <input
              type="search"
              value={draft}
              maxLength={100}
              onChange={(event) =>
                setDraft(event.target.value)
              }
              placeholder="Ticket, subject or user"
            />
          </label>

          {escalation && (
            <label className="mw-field">
              Escalation Level

              <select
                value={level}
                onChange={(event) => {
                  setLevel(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Levels</option>
                <option value="1">Level 1</option>
                <option value="2">Level 2</option>
                <option value="3">Level 3</option>
              </select>
            </label>
          )}

          <button
            type="submit"
            className="mw-button mw-primary"
          >
            <Search size={16} />
            Search
          </button>

          <button
            type="button"
            className="mw-button"
            onClick={clearFilters}
          >
            Clear
          </button>
        </form>

        {/* LOADING AND ERROR */}

        {loading && (
          <p role="status" className="mw-empty">
            Loading records...
          </p>
        )}

        {error && (
          <p role="alert" className="mw-error">
            {error}
          </p>
        )}

        {!loading &&
          !error &&
          items.length === 0 && (
            <p className="mw-empty">
              No records match your filters.
            </p>
          )}

        {/* HISTORY TABLE */}

        {!loading &&
          !error &&
          items.length > 0 && (
            <div className="mw-table-wrap">
              <table className="mw-table">
                <thead>
                  <tr>
                    <th>Ticket</th>

                    <th>
                      {escalation
                        ? "Level"
                        : "Activity"}
                    </th>

                    <th>
                      {escalation
                        ? "Recipient"
                        : "Performed By"}
                    </th>

                    <th>
                      {escalation
                        ? "Notification Queue"
                        : "Details"}
                    </th>

                    <th>Date (IST)</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      {/* TICKET */}

                      <td data-label="Ticket">
                        <Link
                          to={`/tickets/${item.ticket_id}`}
                        >
                          {item.ticket_number}
                        </Link>

                        <span className="mw-secondary">
                          {item.subject}
                        </span>
                      </td>

                      {/* ACTIVITY / ESCALATION LEVEL */}

                      <td
                        data-label={
                          escalation
                            ? "Level"
                            : "Activity"
                        }
                      >
                        <span
                          className={`mw-pill ${
                            escalation
                              ? `mw-level-${item.level}`
                              : ""
                          }`}
                        >
                          {escalation
                            ? `Level ${item.level}`
                            : item.activity_type}
                        </span>
                      </td>

                      {/* RECIPIENT / USER */}

                      <td
                        data-label={
                          escalation
                            ? "Recipient"
                            : "Performed By"
                        }
                      >
                        {item.person || "—"}

                        {escalation && (
                          <span className="mw-secondary">
                            {item.recipient_role || "—"}
                          </span>
                        )}
                      </td>

                      {/* DETAILS */}

                      <td
                        data-label={
                          escalation
                            ? "Notification Queue"
                            : "Details"
                        }
                      >
                        {escalation ? (
                          <>
                            <span>
                              In-app:{" "}
                              {item.in_app_queued
                                ? "Queued"
                                : "Not queued"}
                            </span>

                            <span className="mw-secondary">
                              Email:{" "}
                              {item.email_queued
                                ? "Queued"
                                : "Not queued"}
                            </span>

                            <span className="mw-secondary">
                              SLA Cycle:{" "}
                              {formatDate(
                                item.cycle_started_at
                              )}
                            </span>
                          </>
                        ) : (
                          <>
                            {item.old_status !==
                              item.new_status && (
                              <span>
                                {item.old_status || "—"}
                                {" → "}
                                {item.new_status || "—"}
                              </span>
                            )}

                            <span className="mw-secondary mw-remarks">
                              {item.remarks || "—"}
                            </span>
                          </>
                        )}
                      </td>

                      {/* DATE */}

                      <td data-label="Date (IST)">
                        {formatDate(item.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        {/* PAGINATION */}

        {data && (
          <div className="mw-pagination">
            <span>
              {data.total} Records · Page{" "}
              {currentPage} of {totalPages}
            </span>

            <div className="mw-actions">
              <button
                type="button"
                className="mw-button"
                disabled={
                  loading || currentPage <= 1
                }
                onClick={() =>
                  setPage(currentPage - 1)
                }
              >
                <ArrowLeft size={14} />
                Previous
              </button>

              <button
                type="button"
                className="mw-button"
                disabled={
                  loading ||
                  currentPage >= totalPages
                }
                onClick={() =>
                  setPage(currentPage + 1)
                }
              >
                Next
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {escalation && (
        <p className="mw-note">
          Each record represents one escalation
          notification recipient. Queued does not
          confirm successful email delivery.
        </p>
      )}
    </section>
  );
}

/* =========================================
   HELP AND SUPPORT
========================================= */

export function ManagerHelp() {
  const resources = [
    {
      title: "Knowledge Base",
      detail:
        "Find technical documentation and troubleshooting guides.",
      to: "/manager/knowledge-base",
      icon: BookOpen,
    },
    {
      title: "Announcements",
      detail:
        "Review service and maintenance announcements.",
      to: "/manager/announcements",
      icon: Megaphone,
    },
    {
      title: "Activity History",
      detail:
        "Review recorded department ticket activities.",
      to: "/dashboard?view=activity-history",
      icon: History,
    },
    {
      title: "Escalation History",
      detail:
        "Review previous escalation notifications.",
      to: "/dashboard?view=escalation-history",
      icon: Siren,
    },
  ];

  return (
    <section className="mw-page">
      <PageHeader
        title="Help & Support"
        description="Find information and assistance for your manager workspace."
        icon={CircleHelp}
      />

      <div className="mw-help-grid">
        {resources.map(
          ({
            title,
            detail,
            to,
            icon: Icon,
          }) => (
            <Link
              key={title}
              to={to}
              className="mw-help-card"
            >
              <span className="mw-title-icon">
                <Icon size={23} />
              </span>

              <h2>{title}</h2>

              <p>{detail}</p>

              <span className="mw-help-open">
                Open
                <ArrowRight size={15} />
              </span>
            </Link>
          )
        )}
      </div>

      <article className="mw-panel mw-support">
        <h2>Report a Service Desk Issue</h2>

        <p>
          Contact your RPPL Service Desk administrator
          through your organization's approved support
          channel.
        </p>

        <p>
          Include the ticket number, error message,
          date and time, and steps to reproduce the issue.
          Never share passwords or access tokens.
        </p>
      </article>
    </section>
  );
}

/* =========================================
   DEFAULT AND NAMED EXPORT SUPPORT
========================================= */

const ManagerWorkspace = {
  ManagerPerformanceCards,
  ManagerHistory,
  ManagerHelp,
};

export default ManagerWorkspace;