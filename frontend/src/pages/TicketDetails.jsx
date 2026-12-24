import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";

import { useParams, Link } from "react-router-dom";

import {
  Clock,
  AlertTriangle,
  ShieldAlert,
  CheckCircle,
  RefreshCw,
  Bell,
  Mail,
  History,
} from "lucide-react";

import api, { errorMessage } from "../api";
import { ResolutionTemplatePicker } from "./ResolutionTemplates";

/* ==========================================================
   TICKET STATUS CONFIGURATION
========================================================== */

const TRANSITIONS = {
  New: ["Assigned", "In Progress"],
  Assigned: ["In Progress", "Pending User", "On Hold"],
  "In Progress": ["Pending User", "On Hold", "Resolved"],
  "Pending User": ["In Progress"],
  "On Hold": ["In Progress"],
  Resolved: ["Reopened"],
  Reopened: ["Assigned", "In Progress"],
  Closed: [],
};

const TERMINAL_STATUSES = new Set([
  "resolved",
  "closed",
  "archived",
  "rejected",
  "cancelled",
  "canceled",
]);

const SLA_REFRESH_INTERVAL = 15000;

/* ==========================================================
   DATE AND TIME HELPERS
========================================================== */

function getTimestamp(value) {
  if (!value) return null;

  let normalized = value;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
    !/(Z|[+-]\d{2}:?\d{2})$/i.test(value)
  ) {
    normalized = `${value}Z`;
  }

  const timestamp = new Date(normalized).getTime();

  return Number.isFinite(timestamp)
    ? timestamp
    : null;
}

function formatDateTime(value) {
  const timestamp = getTimestamp(value);

  if (timestamp === null) {
    return "—";
  }

  return new Date(timestamp).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/* ==========================================================
   FORMAT SLA DURATION
========================================================== */

function formatDuration(milliseconds) {
  if (
    milliseconds == null ||
    !Number.isFinite(milliseconds)
  ) {
    return "—";
  }

  const minutes = Math.max(
    0,
    milliseconds / 60000
  );

  if (minutes > 0 && minutes < 1) {
    return "<1m";
  }

  const whole = Math.floor(minutes);
  const hours = Math.floor(whole / 60);
  const mins = whole % 60;

  return hours
    ? `${hours}h ${String(mins).padStart(2, "0")}m`
    : `${mins}m`;
}

/* ==========================================================
   ESCALATION LEVEL HELPER
========================================================== */

function normalizeEscalationLevel(value) {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/^LEVEL\s*/, "")
    .replace(/^L/, "");

  const level = Number(normalized);

  return [1, 2, 3].includes(level)
    ? level
    : null;
}

/* ==========================================================
   SLA NUMBER HELPERS
========================================================== */

function nonnegativeSlaNumber(value) {
  if (
    value == null ||
    value === "" ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) && number >= 0
    ? number
    : null;
}

function formatSlaPercentage(value) {
  const number = nonnegativeSlaNumber(value);

  if (number === null) {
    return "—";
  }

  const display =
    number < 100
      ? Math.min(
          99.99,
          Math.floor(number * 100 + 1e-8) / 100
        )
      : Math.round(number * 100) / 100;

  return `${display
    .toFixed(2)
    .replace(/\.?0+$/, "")}%`;
}

/* ==========================================================
   CALENDAR-AWARE SLA CALCULATION

   Uses backend SLA values only.

   Supports:
   - Working hours
   - Holidays
   - Second Saturday holidays
   - Pending User pause
   - On Hold pause
   - Resolution SLA
   - Reopened SLA cycles
========================================================== */

function calculateSLAProgress(ticket) {
  const start = getTimestamp(
    ticket.sla_started_at
  );

  const deadline = getTimestamp(
    ticket.sla_deadline
  );

  const status = String(
    ticket.status || ""
  )
    .trim()
    .toLowerCase();

  const completed =
    TERMINAL_STATUSES.has(status);

  const paused =
    !completed &&
    ticket.sla_paused === true;

  const target = nonnegativeSlaNumber(
    ticket.sla_resolution_target_minutes
  );

  const spent = nonnegativeSlaNumber(
    ticket.sla_elapsed_minutes
  );

  const left = nonnegativeSlaNumber(
    ticket.sla_remaining_minutes
  );

  const late = nonnegativeSlaNumber(
    ticket.sla_overdue_minutes
  );

  const percentage = nonnegativeSlaNumber(
    ticket.sla_percentage
  );

  const available =
    target !== null &&
    spent !== null &&
    percentage !== null;

  const breached =
    typeof ticket.sla_breached === "boolean"
      ? ticket.sla_breached
      : percentage !== null &&
        percentage >= 100;

  const ms = (number) =>
    number === null
      ? null
      : number * 60000;

  let completionTime = null;

  /* ========================================================
     COMPLETED TICKET SLA
  ======================================================== */

  if (completed) {
    const times = [
      getTimestamp(ticket.resolved_at),
      getTimestamp(ticket.closed_at),
    ];

    for (const history of ticket.history || []) {
      const oldStatus = String(
        history.old_status || ""
      )
        .trim()
        .toLowerCase();

      const newStatus = String(
        history.new_status || ""
      )
        .trim()
        .toLowerCase();

      if (
        oldStatus !== newStatus &&
        TERMINAL_STATUSES.has(newStatus)
      ) {
        times.push(
          getTimestamp(history.created_at)
        );
      }
    }

    const valid = times.filter(
      (timestamp) =>
        timestamp !== null &&
        (start === null || timestamp >= start)
    );

    if (valid.length) {
      completionTime = Math.min(...valid);
    }
  }

  /* ========================================================
     SLA STATUS
  ======================================================== */

  let label = completed
    ? "Historical SLA"
    : ticket.sla_status === "Not Started"
    ? "SLA Not Started"
    : "SLA Data Unavailable";

  let color = "#64748b";
  let background = "#f1f5f9";

  if (available) {
    if (breached) {
      label = completed
        ? "Stopped · Breached"
        : paused
        ? "Breached · Paused"
        : "SLA Breached";

      color = "#dc2626";
      background = "#fef2f2";
    } else if (completed) {
      label = "Stopped · Within SLA";
      color = "#15803d";
      background = "#f0fdf4";
    } else if (paused) {
      label = "SLA Paused";
      color = "#7c3aed";
      background = "#f5f3ff";
    } else if (percentage >= 75) {
      label = "SLA At Risk";
      color = "#b45309";
      background = "#fffbeb";
    } else {
      label = "Within SLA";
      color = "#15803d";
      background = "#f0fdf4";
    }
  }

  return {
    available,
    start,
    deadline,
    duration: ms(target),
    elapsed: ms(spent),
    remaining: ms(left),
    overdue: ms(late),
    percentage,
    completed,
    completionTime,
    paused,
    breached,
    label,
    color,
    background,
  };
}

/* ==========================================================
   ESCALATION LEVEL BADGE
========================================================== */

function EscalationLevelBadge({ level }) {
  const normalized =
    normalizeEscalationLevel(level);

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

  if (!normalized) {
    return <span>—</span>;
  }

  const style = colors[normalized];

  const Icon =
    normalized === 3
      ? ShieldAlert
      : AlertTriangle;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "5px 10px",
        borderRadius: "6px",
        fontSize: "12px",
        fontWeight: 600,
        whiteSpace: "nowrap",
        color: style.color,
        background: style.background,
        border: `1px solid ${style.border}`,
      }}
    >
      <Icon size={14} />

      Level {normalized}
    </span>
  );
}

/* ==========================================================
   NOTIFICATION QUEUE BADGE
========================================================== */

function QueueBadge({
  queued,
  icon: Icon,
  label,
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        color: queued ? "#15803d" : "#64748b",
        background: queued ? "#f0fdf4" : "#f1f5f9",
        borderRadius: "6px",
        padding: "5px 9px",
        fontSize: "12px",
        fontWeight: 500,
      }}
    >
      <Icon size={14} />

      {label}:{" "}

      {queued ? "Queued" : "Not queued"}
    </span>
  );
}

/* ==========================================================
   SLA MONITORING AND ESCALATION HISTORY
========================================================== */

function TicketSLAMonitoring({
  ticket: initialTicket,
  user,
}) {
  const [snapshot, setSnapshot] =
    useState(null);

  const [slaRefreshError, setSlaRefreshError] =
    useState("");

  const slaRequestRef = useRef(null);

  const ticket =
    snapshot?.source === initialTicket
      ? {
          ...initialTicket,
          ...snapshot.data,
        }
      : initialTicket;

  const [escalations, setEscalations] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [historyFilter, setHistoryFilter] =
    useState("all");

  const requestRef = useRef(null);

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const canChangeSLACycle =
    user?.is_active !== false &&
    ["admin", "manager"].includes(role);

  const canViewHistory =
    user?.is_active !== false &&
    ["admin", "manager", "agent"].includes(role);

  /* ========================================================
     REFRESH SLA FROM BACKEND
  ======================================================== */

  const refreshSla = useCallback(async () => {
    if (
      !initialTicket.id ||
      slaRequestRef.current
    ) {
      return;
    }

    const controller =
      new AbortController();

    slaRequestRef.current = controller;

    try {
      const { data } = await api.get(
        `/tickets/${initialTicket.id}/sla`,
        {
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted) {
        return;
      }

      if (
        !data ||
        Number(data.id) !== Number(initialTicket.id)
      ) {
        throw new Error(
          "Invalid SLA clock response."
        );
      }

      setSnapshot({
        source: initialTicket,
        data,
      });

      setSlaRefreshError("");
    } catch (err) {
      if (!controller.signal.aborted) {
        setSlaRefreshError(
          errorMessage(err) ||
            "Unable to refresh SLA."
        );
      }
    } finally {
      if (
        slaRequestRef.current === controller
      ) {
        slaRequestRef.current = null;
      }
    }
  }, [initialTicket]);

  /* ========================================================
     LOAD ESCALATION HISTORY
  ======================================================== */

  const loadEscalations = useCallback(async () => {
    if (
      !canViewHistory ||
      !ticket.id ||
      requestRef.current
    ) {
      return;
    }

    const controller =
      new AbortController();

    requestRef.current = controller;

    setRefreshing(true);

    try {
      const { data } = await api.get(
        `/tickets/${ticket.id}/escalations`,
        {
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted) {
        return;
      }

      if (!Array.isArray(data)) {
        throw new Error(
          "Invalid escalation history response."
        );
      }

      const uniqueRows = Array.from(
        new Map(
          data.map((item) => [
            item.id,
            item,
          ])
        ).values()
      );

      uniqueRows.sort((a, b) => {
        return (
          (getTimestamp(b.triggered_at) ?? 0) -
            (getTimestamp(a.triggered_at) ?? 0) ||
          Number(b.id) - Number(a.id)
        );
      });

      setEscalations(uniqueRows);
      setError("");
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          errorMessage(err) ||
            "Unable to load escalation history."
        );
      }
    } finally {
      if (
        requestRef.current === controller
      ) {
        requestRef.current = null;

        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
  }, [ticket.id, canViewHistory]);

  /* ========================================================
     AUTOMATIC REFRESH EVERY 15 SECONDS
  ======================================================== */

  useEffect(() => {
    setSlaRefreshError("");

    void refreshSla();

    if (canViewHistory) {
      void loadEscalations();
    } else {
      setLoading(false);
    }

    const refresh = () => {
      if (document.hidden) {
        return;
      }

      void refreshSla();

      if (canViewHistory) {
        void loadEscalations();
      }
    };

    const interval = setInterval(
      refresh,
      SLA_REFRESH_INTERVAL
    );

    document.addEventListener(
      "visibilitychange",
      refresh
    );

    return () => {
      clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        refresh
      );

      requestRef.current?.abort();
      requestRef.current = null;

      slaRequestRef.current?.abort();
      slaRequestRef.current = null;
    };
  }, [
    refreshSla,
    loadEscalations,
    canViewHistory,
  ]);

  /* ========================================================
     CURRENT SLA CYCLE
  ======================================================== */

  const sla = calculateSLAProgress(ticket);

  const cycleStart = sla.start;

  const currentCycleEscalations =
    escalations.filter((item) => {
      const itemCycle = getTimestamp(
        item.cycle_started_at
      );

      return (
        cycleStart !== null &&
        itemCycle !== null &&
        itemCycle === cycleStart
      );
    });

  const latestLevel =
    currentCycleEscalations.reduce(
      (highest, item) => {
        return Math.max(
          highest,
          normalizeEscalationLevel(
            item.escalation_level
          ) || 0
        );
      },
      0
    );

  const highestRecordedLevel =
    latestLevel || null;

  const previousCycleCount =
    escalations.length -
    currentCycleEscalations.length;

  const effectiveHistoryFilter =
    canChangeSLACycle
      ? historyFilter
      : "current";

  const visibleHistory =
    effectiveHistoryFilter === "current"
      ? currentCycleEscalations
      : escalations;

  const progressColor = sla.color;

  return (
    <>
      {/* ==================================================
          SLA MONITORING CARD
      ================================================== */}

      <div className="glass panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "18px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <Clock size={22} />

            <h3 style={{ margin: 0 }}>
              SLA Monitoring
            </h3>
          </div>

          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: sla.background,
              color: sla.color,
              padding: "7px 12px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {sla.breached ? (
              <ShieldAlert size={16} />
            ) : sla.completed ? (
              <CheckCircle size={16} />
            ) : (
              <Clock size={16} />
            )}

            {sla.label}
          </span>
        </div>

        <div className="details-grid">
          <div>
            <small>Priority</small>

            <strong>
              {ticket.priority || "—"}
            </strong>
          </div>

          <div>
            <small>SLA Start Time (IST)</small>

            <strong>
              {formatDateTime(sla.start)}
            </strong>
          </div>

          <div>
            <small>SLA Deadline (IST)</small>

            <strong>
              {formatDateTime(sla.deadline)}
            </strong>
          </div>

          <div>
            <small>Configured SLA Duration</small>

            <strong>
              {formatDuration(sla.duration)}
            </strong>
          </div>

          <div>
            <small>Elapsed Time</small>

            <strong>
              {formatDuration(sla.elapsed)}
            </strong>
          </div>

          <div>
            <small>Remaining Time</small>

            <strong>
              {formatDuration(sla.remaining)}
            </strong>
          </div>

          {sla.completed && (
            <div>
              <small>
                SLA Completion Time (IST)
              </small>

              <strong>
                {formatDateTime(sla.completionTime)}
              </strong>
            </div>
          )}

          <div>
            <small>Overdue Duration</small>

            <strong
              style={{
                color: sla.breached
                  ? "#dc2626"
                  : undefined,
              }}
            >
              {formatDuration(sla.overdue)}
            </strong>
          </div>

          {canViewHistory && (
            <div>
              <small>
                Recorded Escalation Level
              </small>

              {highestRecordedLevel ? (
                <EscalationLevelBadge
                  level={highestRecordedLevel}
                />
              ) : (
                <strong>
                  {loading
                    ? "Loading..."
                    : error
                    ? "Unavailable"
                    : "Not recorded"}
                </strong>
              )}
            </div>
          )}
        </div>

        {/* SLA PROGRESS BAR */}

        {sla.percentage !== null && (
          <div style={{ marginTop: "24px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "8px",
              }}
            >
              <strong>
                SLA Duration Consumed
              </strong>

              <strong
                style={{
                  color: progressColor,
                }}
              >
                {formatSlaPercentage(sla.percentage)}
              </strong>
            </div>

            <div
              role="progressbar"
              aria-label="SLA duration consumed"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(
                100,
                sla.percentage
              )}
              aria-valuetext={`${formatSlaPercentage(
                sla.percentage
              )} consumed`}
              style={{
                width: "100%",
                height: "12px",
                background: "#e2e8f0",
                borderRadius: "8px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${Math.min(
                    100,
                    sla.percentage
                  )}%`,
                  background: progressColor,
                  borderRadius: "8px",
                  transition: "width 0.4s ease",
                }}
              />
            </div>
          </div>
        )}

        {/* SLA BREACH WARNING */}

        {!sla.completed && sla.breached && (
          <div
            role="status"
            style={{
              marginTop: "18px",
              padding: "14px",
              borderRadius: "8px",
              color: "#b91c1c",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
            }}
          >
            <ShieldAlert
              size={20}
              style={{ flexShrink: 0 }}
            />

            <div>
              <strong>
                SLA Deadline Exceeded
              </strong>

              <p style={{ margin: "5px 0 0" }}>
                This ticket requires attention.
                The backend escalation monitor
                processes the applicable
                escalation rules.
              </p>
            </div>
          </div>
        )}

        {ticket.status === "Reopened" && (
          <p
            style={{
              marginTop: "16px",
              fontSize: "13px",
            }}
          >
            A new SLA cycle applies to this
            reopened ticket.
          </p>
        )}

        {!sla.completed && (
          <p
            style={{
              fontSize: "12px",
              marginTop: "14px",
              opacity: 0.7,
            }}
          >
            SLA progress refreshes every 15 seconds.
            Uses the configured SLA policy, working
            calendar and pause settings.
          </p>
        )}

        {slaRefreshError && (
          <p
            role="status"
            style={{
              color: "#b45309",
              fontSize: "12px",
            }}
          >
            {slaRefreshError}
            {" "}Showing the last available SLA values.
          </p>
        )}
      </div>

      {/* ==================================================
          ESCALATION HISTORY
      ================================================== */}

      {canViewHistory && (
        <div className="glass panel">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <History size={21} />

              <h3 style={{ margin: 0 }}>
                Escalation History
              </h3>
            </div>

            <button
              type="button"
              className="secondary-button"
              disabled={refreshing}
              onClick={() => {
                void refreshSla();
                void loadEscalations();
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "7px",
              }}
            >
              <RefreshCw size={15} />

              {refreshing
                ? "Refreshing..."
                : "Refresh"}
            </button>
          </div>

          <div className="details-grid">
            <div>
              <small>
                Current Cycle Records
              </small>

              <strong>
                {loading
                  ? "—"
                  : currentCycleEscalations.length}
              </strong>
            </div>

            {canChangeSLACycle && (
              <>
                <div>
                  <small>
                    Previous Cycle Records
                  </small>

                  <strong>
                    {loading
                      ? "—"
                      : previousCycleCount}
                  </strong>
                </div>

                <div>
                  <small>
                    Total Notification Records
                  </small>

                  <strong>
                    {loading
                      ? "—"
                      : escalations.length}
                  </strong>
                </div>
              </>
            )}
          </div>

          {/* SLA CYCLE SELECTION */}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
              margin: "18px 0",
            }}
          >
            <label htmlFor="sla-history-filter">
              SLA Cycle
            </label>

            {canChangeSLACycle ? (
              <select
                id="sla-history-filter"
                value={effectiveHistoryFilter}
                onChange={(event) => {
                  if (canChangeSLACycle) {
                    setHistoryFilter(
                      event.target.value
                    );
                  }
                }}
              >
                <option value="all">
                  All SLA Cycles
                </option>

                <option value="current">
                  Current SLA Cycle
                </option>
              </select>
            ) : (
              <>
                <select
                  id="sla-history-filter"
                  value="current"
                  disabled
                  aria-describedby="sla-cycle-read-only"
                >
                  <option value="current">
                    Current SLA Cycle
                  </option>
                </select>

                <span
                  id="sla-cycle-read-only"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "12px",
                    opacity: 0.75,
                  }}
                >
                  <ShieldAlert
                    size={14}
                    aria-hidden="true"
                  />

                  Read Only
                </span>
              </>
            )}
          </div>

          {error && (
            <div
              className="error"
              role="alert"
            >
              {error}
            </div>
          )}

          {loading && (
            <p>
              Loading escalation history...
            </p>
          )}

          {!loading &&
            !error &&
            visibleHistory.length === 0 && (
              <p>
                No escalation notification records
                are available for the selected
                SLA cycle.
              </p>
            )}

          {visibleHistory.map((item) => {
            const itemCycle = getTimestamp(
              item.cycle_started_at
            );

            const isCurrentCycle =
              cycleStart !== null &&
              itemCycle !== null &&
              itemCycle === cycleStart;

            return (
              <div
                key={item.id}
                className="timeline-item"
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "10px",
                  }}
                >
                  <EscalationLevelBadge
                    level={item.escalation_level}
                  />

                  <strong>SLA Escalation</strong>

                  <small>
                    {isCurrentCycle
                      ? "Current SLA Cycle"
                      : "Previous SLA Cycle"}
                  </small>
                </div>

                <p>
                  Recipient User ID:{" "}

                  <strong>
                    {item.user_id ?? "—"}
                  </strong>
                </p>

                <p>
                  Escalation Rule ID:{" "}

                  {item.rule_id ?? "—"}
                </p>

                <p>
                  Triggered At:{" "}

                  {formatDateTime(
                    item.triggered_at
                  )}{" "}
                  IST
                </p>

                <p>
                  SLA Cycle Started:{" "}

                  {formatDateTime(
                    item.cycle_started_at
                  )}{" "}
                  IST
                </p>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                    marginTop: "10px",
                  }}
                >
                  <QueueBadge
                    queued={item.in_app_queued}
                    icon={Bell}
                    label="In-app"
                  />

                  <QueueBadge
                    queued={item.email_queued}
                    icon={Mail}
                    label="Email"
                  />
                </div>
              </div>
            );
          })}

          {role === "agent" && (
            <p
              style={{
                fontSize: "12px",
                opacity: 0.7,
              }}
            >
              Agents can view their own current-cycle
              escalation notification records.
              Only Admin or Manager can change the SLA
              cycle selection or manually reopen a
              resolved ticket.
            </p>
          )}
        </div>
      )}
    </>
  );
}

/* ==========================================================
   ATTACHMENT PREVIEW CONFIGURATION
========================================================== */

const PREVIEW_TYPES = {
  ".pdf": {
    kind: "pdf",
    mime: "application/pdf",
  },
  ".png": {
    kind: "image",
    mime: "image/png",
  },
  ".jpg": {
    kind: "image",
    mime: "image/jpeg",
  },
  ".jpeg": {
    kind: "image",
    mime: "image/jpeg",
  },
  ".gif": {
    kind: "image",
    mime: "image/gif",
  },
  ".webp": {
    kind: "image",
    mime: "image/webp",
  },
  ".txt": {
    kind: "text",
  },
  ".csv": {
    kind: "text",
  },
  ".log": {
    kind: "text",
  },
};

const TEXT_PREVIEW_LIMIT = 256 * 1024;

function getPreviewType(filename) {
  const extension = String(filename || "")
    .toLowerCase()
    .match(/\.[^.]+$/)?.[0];

  return PREVIEW_TYPES[extension] || null;
}

/* ==========================================================
   VALIDATE ATTACHMENT CONTENT
========================================================== */

async function hasExpectedSignature(blob, mime) {
  const bytes = new Uint8Array(
    await blob.slice(0, 12).arrayBuffer()
  );

  const matches = (
    signature,
    offset = 0
  ) =>
    signature.every(
      (byte, index) =>
        bytes[offset + index] === byte
    );

  switch (mime) {
    case "application/pdf":
      return matches([
        37, 80, 68, 70, 45,
      ]);

    case "image/png":
      return matches([
        137, 80, 78, 71, 13, 10, 26, 10,
      ]);

    case "image/jpeg":
      return matches([
        255, 216, 255,
      ]);

    case "image/gif":
      return (
        matches([71, 73, 70, 56, 55, 97]) ||
        matches([71, 73, 70, 56, 57, 97])
      );

    case "image/webp":
      return (
        matches([82, 73, 70, 70]) &&
        matches([87, 69, 66, 80], 8)
      );

    default:
      return false;
  }
}

/* ==========================================================
   ATTACHMENT PREVIEW DIALOG
========================================================== */

function AttachmentPreviewDialog({
  preview,
  onClose,
  onDownload,
  downloading,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="attachment-preview-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="glass panel"
      style={{
        width: "min(960px, 94vw)",
        maxWidth: "94vw",
        maxHeight: "90vh",
        margin: "auto",
        overflow: "auto",
        padding: "20px",
        border: "1px solid var(--border-color, #94a3b8)",
        borderRadius: "12px",
        background: "var(--panel-bg, Canvas)",
        color: "var(--text-color, CanvasText)",
        boxShadow: "0 18px 60px rgba(0,0,0,0.25)",
      }}
    >
      {/* PREVIEW HEADER */}

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "16px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h3
            id="attachment-preview-title"
            style={{ margin: 0 }}
          >
            Attachment Preview
          </h3>

          <p
            style={{
              margin: "8px 0 0",
              overflowWrap: "anywhere",
            }}
          >
            {preview.attachment.filename}
          </p>

          <small>
            {(
              Number(
                preview.attachment.size_bytes || 0
              ) / 1024
            ).toFixed(1)}{" "}
            KB
          </small>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={onClose}
          autoFocus
          aria-label="Close attachment preview"
        >
          Close
        </button>
      </div>

      {/* PREVIEW CONTENT */}

      <div
        style={{
          minHeight: "100px",
          border: "1px solid var(--border-color, #94a3b8)",
          borderRadius: "8px",
          overflow: "auto",
          background: "Canvas",
          color: "CanvasText",
        }}
      >
        {preview.kind === "loading" && (
          <p
            role="status"
            style={{ padding: "24px" }}
          >
            Loading attachment...
          </p>
        )}

        {preview.kind === "image" && (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              padding: "12px",
            }}
          >
            <img
              src={preview.url}
              alt={preview.attachment.filename}
              style={{
                maxWidth: "100%",
                maxHeight: "64vh",
                objectFit: "contain",
              }}
            />
          </div>
        )}

        {preview.kind === "pdf" && (
          <iframe
            src={preview.url}
            title={`PDF preview: ${preview.attachment.filename}`}
            referrerPolicy="no-referrer"
            style={{
              width: "100%",
              height: "60vh",
              display: "block",
              border: 0,
            }}
          />
        )}

        {preview.kind === "text" && (
          <>
            <pre
              style={{
                margin: 0,
                padding: "16px",
                maxHeight: "58vh",
                overflow: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                fontSize: "14px",
              }}
            >
              {preview.text || "(Empty text file)"}
            </pre>

            {preview.truncated && (
              <p style={{ padding: "0 16px" }}>
                Showing the first 256 KB.
                Download the complete file.
              </p>
            )}
          </>
        )}

        {(preview.kind === "unsupported" ||
          preview.kind === "error") && (
          <p
            role={
              preview.kind === "error"
                ? "alert"
                : "status"
            }
            style={{ padding: "24px" }}
          >
            {preview.message ||
              "Preview is not available for this file type. Download it to open in its appropriate application."}
          </p>
        )}
      </div>

      {/* PREVIEW ACTIONS */}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: "10px",
          marginTop: "16px",
        }}
      >
        {preview.kind === "pdf" && (
          <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open PDF in new tab
          </a>
        )}

        <button
          type="button"
          className="primary-button"
          disabled={downloading !== null}
          onClick={() =>
            onDownload(preview.attachment)
          }
        >
          {downloading === preview.attachment.id
            ? "Downloading..."
            : "Download"}
        </button>
      </div>
    </dialog>
  );
}

/* ==========================================================
   MAIN TICKET DETAILS COMPONENT
========================================================== */

export default function TicketDetails({ user }) {
  const { id } = useParams();

  return (
    <TicketDetailsContent
      key={`${id}-${user?.id}-${user?.role}`}
      id={id}
      user={user}
    />
  );
}

/* ==========================================================
   TICKET DETAILS CONTENT
========================================================== */

function TicketDetailsContent({
  id,
  user,
}) {
  const [ticket, setTicket] =
    useState(null);

  const [agents, setAgents] =
    useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [routeDepartment, setRouteDepartment] =
    useState("");

  const [form, setForm] =
    useState({});

  const [pendingResolution, setPendingResolution] =
    useState(false);

  const [resolutionDraft, setResolutionDraft] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [saving, setSaving] =
    useState(false);

  const [uploading, setUploading] =
    useState(false);

  const [downloading, setDownloading] =
    useState(null);

  const [attachmentPreview, setAttachmentPreview] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const previewRequest = useRef(null);
  const previewObjectUrl = useRef(null);
  const ticketRequest = useRef(null);
  const mountedRef = useRef(false);

  /* ========================================================
     LOAD TICKET DETAILS
  ======================================================== */

  const loadTicket = useCallback(async () => {
    if (!mountedRef.current) {
      return false;
    }

    ticketRequest.current?.abort();

    const controller =
      new AbortController();

    ticketRequest.current = controller;

    setLoading(true);

    try {
      const [
        ticketRes,
        agentsRes,
        departmentRes,
      ] = await Promise.all([
        api.get(`/tickets/${id}`, {
          signal: controller.signal,
        }),

        api.get("/agents", {
          signal: controller.signal,
        }),

        api.get("/departments", {
          signal: controller.signal,
        }),
      ]);

      if (
        controller.signal.aborted ||
        !mountedRef.current
      ) {
        return false;
      }

      const t = ticketRes.data;

      setTicket(t);

      setAgents(
        Array.isArray(agentsRes.data)
          ? agentsRes.data
          : []
      );

      setDepartments(
        Array.isArray(departmentRes.data)
          ? departmentRes.data
          : []
      );

      setForm({
        category: t.category || "",

        sub_department_id:
          t.sub_department_id || "",

        subcategory: t.subcategory || "",

        impact: t.impact || "Medium",

        urgency: t.urgency || "Medium",

        status: t.status,

        assigned_to: t.assigned_to || "",

        project_name: t.project_name || "",

        site_location: t.site_location || "",

        asset_id: t.asset_id || "",

        device_type: t.device_type || "",

        operating_system:
          t.operating_system || "",

        payroll_month: t.payroll_month || "",

        from_date: t.from_date || "",

        to_date: t.to_date || "",

        resolution_notes:
          t.resolution_notes || "",
      });

      return true;
    } catch (error) {
      if (
        !controller.signal.aborted &&
        mountedRef.current
      ) {
        setMessage(
          errorMessage(error) ||
            "Unable to load ticket."
        );
      }

      return false;
    } finally {
      if (
        ticketRequest.current === controller
      ) {
        ticketRequest.current = null;

        if (
          !controller.signal.aborted &&
          mountedRef.current
        ) {
          setLoading(false);
        }
      }
    }
  }, [id]);

  useEffect(() => {
    mountedRef.current = true;

    void loadTicket();

    return () => {
      mountedRef.current = false;

      ticketRequest.current?.abort();
      ticketRequest.current = null;
    };
  }, [loadTicket]);

  /* ========================================================
     HANDLE FORM CHANGES
  ======================================================== */

  function change(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  /* ========================================================
     ADMIN AND MANAGER - UPDATE TICKET
  ======================================================== */

  async function save(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setMessage("");

    try {
      const payload = {
        category: form.category,

        subcategory: form.subcategory,

        impact: form.impact,

        urgency: form.urgency,

        status: form.status,

        assigned_to: form.assigned_to
          ? Number(form.assigned_to)
          : null,

        resolution_notes: form.resolution_notes,
      };

      if (isSAP) {
        if (!selectedModule) {
          throw new Error(
            "Select a SAP module."
          );
        }

        payload.sub_department_id =
          Number(form.sub_department_id);
      }

      if (isIT) {
        for (const field of [
          "project_name",
          "site_location",
          "asset_id",
          "device_type",
          "operating_system",
        ]) {
          payload[field] = form[field];
        }
      }

      if (isHR) {
        for (const field of [
          "payroll_month",
          "from_date",
          "to_date",
        ]) {
          payload[field] = form[field];
        }
      }

      if (!categories.includes(payload.category)) {
        throw new Error(
          "Select a category for the ticket department and module."
        );
      }

      await api.patch(
        `/tickets/${id}`,
        payload
      );

      if (!mountedRef.current) {
        return;
      }

      setMessage(
        form.status === "Resolved" &&
          ticket.status !== "Resolved"
          ? "Ticket resolved. Resolution and feedback email queued."
          : form.status === "Reopened" &&
            ticket.status !== "Reopened"
          ? "Ticket reopened. A new SLA cycle has started."
          : "Ticket updated successfully."
      );

      await loadTicket();
    } catch (error) {
      if (mountedRef.current) {
        setMessage(
          errorMessage(error) ||
            error.message
        );
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }

  /* ========================================================
     AGENT - UPDATE TICKET STATUS
  ======================================================== */

  async function updateAgentStatus(
    nextStatus,
    resolutionNotes
  ) {
    if (
      !ticket ||
      saving ||
      nextStatus === ticket.status
    ) {
      return;
    }

    const currentRole = String(
      user?.role || ""
    )
      .trim()
      .toLowerCase();

    if (
      nextStatus === "Reopened" &&
      (
        user?.is_active === false ||
        !["admin", "manager"].includes(
          currentRole
        )
      )
    ) {
      setMessage(
        "Only Admin or Manager can reopen this ticket and restart the SLA cycle."
      );

      return;
    }

    setSaving(true);
    setMessage("");

    try {
      await api.patch(
        `/tickets/${id}/status`,
        {
          status: nextStatus,

          ...(nextStatus === "Resolved" &&
          resolutionNotes !== undefined
            ? {
                resolution_notes:
                  resolutionNotes.trim(),
              }
            : {}),
        }
      );

      if (!mountedRef.current) {
        return;
      }

      setPendingResolution(false);
      setResolutionDraft("");

      setMessage(
        nextStatus === "Reopened"
          ? "Ticket reopened. A new SLA cycle has started."
          : "Ticket status updated successfully."
      );

      await loadTicket();
    } catch (error) {
      if (mountedRef.current) {
        setMessage(
          errorMessage(error)
        );
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }

  /* ========================================================
     ADMIN - MANUAL DEPARTMENT ROUTING
  ======================================================== */

  async function routeTicket() {
    if (
      !routeDepartment ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      await api.patch(
        `/tickets/${id}/route`,
        null,
        {
          params: {
            department_id: routeDepartment,
          },
        }
      );

      if (!mountedRef.current) {
        return;
      }

      setMessage(
        "Ticket assigned to department."
      );

      await loadTicket();
    } catch (error) {
      if (mountedRef.current) {
        setMessage(
          errorMessage(error)
        );
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }

  /* ========================================================
     UPLOAD ATTACHMENTS
  ======================================================== */

  async function uploadAttachment(event) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!canUpload) {
      setMessage(
        "Only administrators can upload files to active tickets."
      );

      return;
    }

    if (!file || uploading) {
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage(
        "Attachment must be 10 MB or smaller."
      );

      return;
    }

    setUploading(true);
    setMessage("");

    try {
      const response = await api.post(
        `/tickets/${id}/attachments`,
        file,
        {
          params: {
            filename: file.name,
          },

          headers: {
            "Content-Type":
              file.type ||
              "application/octet-stream",
          },
        }
      );

      if (!mountedRef.current) {
        return;
      }

      setTicket((previous) => {
        if (!previous) {
          return previous;
        }

        return {
          ...previous,

          attachments: [
            ...(previous.attachments || []),
            response.data,
          ],
        };
      });

      setMessage(
        "Attachment uploaded successfully."
      );
    } catch (error) {
      if (mountedRef.current) {
        setMessage(
          errorMessage(error)
        );
      }
    } finally {
      if (mountedRef.current) {
        setUploading(false);
      }
    }
  }

  /* ========================================================
     ATTACHMENT PREVIEW CLEANUP
  ======================================================== */

  const releasePreviewResources =
    useCallback(() => {
      if (previewRequest.current) {
        previewRequest.current.abort();
        previewRequest.current = null;
      }

      if (previewObjectUrl.current) {
        URL.revokeObjectURL(
          previewObjectUrl.current
        );

        previewObjectUrl.current = null;
      }
    }, []);

  function closeAttachmentPreview() {
    releasePreviewResources();

    setAttachmentPreview(null);
  }

  useEffect(() => {
    return releasePreviewResources;
  }, [releasePreviewResources]);

  /* ========================================================
     VIEW ATTACHMENT
  ======================================================== */

  async function viewAttachment(attachment) {
    releasePreviewResources();

    const type = getPreviewType(
      attachment.filename
    );

    if (!type) {
      setAttachmentPreview({
        attachment,
        kind: "unsupported",
        message:
          "This file type cannot be previewed directly. Download it to open in Excel, Word, PowerPoint or its appropriate application.",
      });

      return;
    }

    const controller =
      new AbortController();

    previewRequest.current = controller;

    setAttachmentPreview({
      attachment,
      kind: "loading",
    });

    try {
      const response = await api.get(
        `/tickets/${id}/attachments/${attachment.id}/download`,
        {
          responseType: "blob",
          signal: controller.signal,
        }
      );

      const blob = response.data;

      if (
        controller.signal.aborted ||
        previewRequest.current !== controller
      ) {
        return;
      }

      if (type.kind === "text") {
        const text = await blob
          .slice(0, TEXT_PREVIEW_LIMIT)
          .text();

        if (
          controller.signal.aborted ||
          previewRequest.current !== controller
        ) {
          return;
        }

        setAttachmentPreview({
          attachment,
          kind: "text",
          text,

          truncated:
            blob.size > TEXT_PREVIEW_LIMIT,
        });

        return;
      }

      const valid =
        await hasExpectedSignature(
          blob,
          type.mime
        );

      if (
        controller.signal.aborted ||
        previewRequest.current !== controller
      ) {
        return;
      }

      if (!valid) {
        setAttachmentPreview({
          attachment,
          kind: "error",
          message:
            "The file contents do not match the expected preview format. Preview is unavailable.",
        });

        return;
      }

      const url = URL.createObjectURL(
        new Blob(
          [blob],
          {
            type: type.mime,
          }
        )
      );

      previewObjectUrl.current = url;

      setAttachmentPreview({
        attachment,
        kind: type.kind,
        url,
      });
    } catch (error) {
      if (
        controller.signal.aborted ||
        previewRequest.current !== controller
      ) {
        return;
      }

      setAttachmentPreview({
        attachment,
        kind: "error",
        message: errorMessage(error),
      });
    } finally {
      if (
        previewRequest.current === controller
      ) {
        previewRequest.current = null;
      }
    }
  }

  /* ========================================================
     DOWNLOAD ATTACHMENT
  ======================================================== */

  async function downloadAttachment(attachment) {
    if (downloading !== null) {
      return;
    }

    setDownloading(attachment.id);
    setMessage("");

    try {
      const response = await api.get(
        `/tickets/${id}/attachments/${attachment.id}/download`,
        {
          responseType: "blob",
        }
      );

      if (!mountedRef.current) {
        return;
      }

      const url = URL.createObjectURL(
        response.data
      );

      const link = document.createElement("a");

      link.href = url;
      link.download = attachment.filename;

      document.body.appendChild(link);

      link.click();
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (error) {
      if (mountedRef.current) {
        setMessage(
          errorMessage(error)
        );
      }
    } finally {
      if (mountedRef.current) {
        setDownloading(null);
      }
    }
  }

  /* ========================================================
     LOADING STATE
  ======================================================== */

  if (!ticket) {
    return (
      <div className="glass panel">
        <p>
          {loading
            ? "Loading ticket..."
            : message || "Unable to load ticket."}
        </p>

        {!loading && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setMessage("");
              void loadTicket();
            }}
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  /* ========================================================
     ROLE AND ACCESS CONTROL
  ======================================================== */

  const role = String(
    user?.role || ""
  )
    .trim()
    .toLowerCase();

  const isAgent =
    role === "agent";

  const canProcessTicket =
    user?.is_active !== false &&
    ["admin", "manager"].includes(role);

  const agentAllowedStatuses =
    (TRANSITIONS[ticket.status] || []).filter(
      (status) =>
        status !== "Reopened"
    );

  const departmentCode = String(
    ticket.department_code || ""
  ).toUpperCase();

  const isIT =
    departmentCode === "IT";

  const isSAP =
    departmentCode === "SAP";

  const isHR =
    departmentCode === "HR";

  const isEmailTicket =
    String(ticket.source || "")
      .trim()
      .toLowerCase() === "email";

  /* ========================================================
     DEPARTMENT AND AGENT OPTIONS
  ======================================================== */

  const options =
    ticket.processing_options || {};

  const modules =
    options.sub_departments || [];

  const selectedModule = modules.find(
    (module) =>
      Number(module.id) ===
      Number(form.sub_department_id)
  );

  const fixedModule = modules.find(
    (module) =>
      Number(module.id) ===
      Number(ticket.sub_department_id)
  );

  const categories = isSAP
    ? selectedModule?.categories || []
    : options.categories || [];

  const filteredAgents = agents.filter(
    (agent) =>
      Number(agent.department_id) ===
        Number(ticket.department_id) &&
      (
        !isSAP ||
        (
          Boolean(selectedModule) &&
          Number(agent.sub_department_id) ===
            Number(selectedModule.id)
        )
      )
  );

  const canUpload =
    role === "admin" &&
    !["resolved", "closed", "archived"].includes(
      String(ticket.status).toLowerCase()
    );

  /* ========================================================
     TICKET INFORMATION
  ======================================================== */

  const fields = [
    ["Ticket ID", ticket.ticket_number],

    ["Employee ID", ticket.employee_id],

    ["Requester", ticket.requester_name],

    ["Requester Email", ticket.requester_email],

    ["Employee Department", ticket.employee_department],

    ["Support Department", ticket.department],

    ...(isSAP
      ? [
          [
            "SAP Module",
            ticket.sub_department || "Not selected",
          ],
        ]
      : []),

    ["Category", ticket.category],

    ["Source", ticket.source],

    [
      "Assigned Agent",
      ticket.agent_name || "Unassigned",
    ],

    ["Priority", ticket.priority],

    ["Status", ticket.status],

    [
      "Created At (IST)",
      formatDateTime(ticket.created_at),
    ],

    [
      "SLA Deadline (IST)",
      formatDateTime(ticket.sla_deadline),
    ],

    [
      "Resolved At (IST)",
      formatDateTime(ticket.resolved_at),
    ],
  ];

  /* ========================================================
     RENDER TICKET DETAILS
  ======================================================== */

  return (
    <div>
      {/* ==================================================
          PAGE HEADER
      ================================================== */}

      <div className="page-heading">
        <div>
          <Link
            to={
              isAgent
                ? "/tickets?scope=assigned"
                : "/tickets"
            }
          >
            {isAgent
              ? "Back to My Tickets"
              : "Back to Tickets"}
          </Link>

          <h1>
            {ticket.subject}
          </h1>

          <p>
            {ticket.ticket_number}
          </p>
        </div>

        <span className="status">
          {ticket.status}
        </span>
      </div>

      {message && (
        <div className="notice">
          {message}
        </div>
      )}

      {/* ==================================================
          TICKET INFORMATION
      ================================================== */}

      <div className="glass panel">
        <h3>Ticket Information</h3>

        <div className="details-grid">
          {fields.map(([label, value]) => (
            <div key={label}>
              <small>
                {label}
              </small>

              <strong>
                {value || "—"}
              </strong>
            </div>
          ))}
        </div>
      </div>

      {/* ==================================================
          LIVE SLA AND ESCALATION MONITORING
      ================================================== */}

      <TicketSLAMonitoring
        ticket={ticket}
        user={user}
      />

      {/* ==================================================
          DESCRIPTION / ORIGINAL EMAIL
      ================================================== */}

      <div className="glass panel">
        <h3>
          {isEmailTicket
            ? "Original Email"
            : "Ticket Description"}
        </h3>

        {isEmailTicket && (
          <>
            <p>
              From:{" "}

              {ticket.original_email?.sender ||
                ticket.requester_email}
            </p>

            <p>
              Subject:{" "}

              {ticket.original_email?.subject ||
                ticket.subject}
            </p>
          </>
        )}

        <div
          className="email-body"
          style={{
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
          }}
        >
          {isEmailTicket
            ? ticket.original_email?.body ??
              ticket.description
            : ticket.description}
        </div>
      </div>

      {/* ==================================================
          AGENT - UPDATE TICKET STATUS
      ================================================== */}

      {isAgent && (
        <div className="glass panel">
          <h3>
            Update Ticket Status
          </h3>

          <p>
            Ticket information is read-only.
            You can update the status of tickets
            assigned to you and enter resolution
            notes when resolving them.
          </p>

          <div className="form-grid">
            <div>
              <label htmlFor="agent-ticket-status">
                Ticket Status
              </label>

              <select
                id="agent-ticket-status"
                value={
                  pendingResolution
                    ? "Resolved"
                    : ticket.status
                }
                disabled={
                  saving ||
                  loading ||
                  agentAllowedStatuses.length === 0
                }
                onChange={(event) => {
                  const next =
                    event.target.value;

                  if (
                    !agentAllowedStatuses.includes(next)
                  ) {
                    return;
                  }

                  if (
                    next === "Resolved" &&
                    next !== ticket.status
                  ) {
                    setResolutionDraft(
                      ticket.resolution_notes || ""
                    );

                    setPendingResolution(true);

                    return;
                  }

                  setPendingResolution(false);

                  if (next !== ticket.status) {
                    void updateAgentStatus(next);
                  }
                }}
              >
                <option value={ticket.status}>
                  {ticket.status}
                </option>

                {agentAllowedStatuses.map(
                  (status) => (
                    <option
                      key={status}
                      value={status}
                    >
                      {status}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          {/* RESOLUTION NOTES AND TEMPLATES */}

          {pendingResolution &&
            agentAllowedStatuses.includes(
              "Resolved"
            ) && (
              <div className="rsv-ticket-resolution">
                <ResolutionTemplatePicker
                  ticketId={ticket.id || id}
                  onApply={(body) =>
                    setResolutionDraft(
                      (previous) =>
                        previous.trim()
                          ? previous + "\n\n" + body
                          : body
                    )
                  }
                />

                <label htmlFor="agent-resolution-notes">
                  Resolution notes
                </label>

                <textarea
                  id="agent-resolution-notes"
                  rows={7}
                  maxLength={20000}
                  value={resolutionDraft}
                  disabled={saving || loading}
                  onChange={(event) =>
                    setResolutionDraft(
                      event.target.value
                    )
                  }
                  placeholder="Describe the actual diagnosis, solution and verification…"
                />

                <div className="rsv-ticket-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={saving}
                    onClick={() =>
                      setPendingResolution(false)
                    }
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="primary-button"
                    disabled={
                      saving ||
                      loading ||
                      !resolutionDraft.trim() ||
                      resolutionDraft.length > 20000
                    }
                    onClick={() =>
                      updateAgentStatus(
                        "Resolved",
                        resolutionDraft
                      )
                    }
                  >
                    {saving
                      ? "Resolving…"
                      : "Resolve ticket"}
                  </button>
                </div>
              </div>
            )}

          {ticket.status === "Resolved" && (
            <p>
              Only Admin or Department Manager can
              reopen a resolved ticket and start a
              new SLA cycle.
            </p>
          )}

          {ticket.status === "Closed" && (
            <p>
              This ticket is closed and cannot
              be changed.
            </p>
          )}
        </div>
      )}

      {/* ==================================================
          ADMIN - MANUAL DEPARTMENT ROUTING
      ================================================== */}

      {!ticket.department_id &&
        role === "admin" && (
          <div className="glass panel">
            <h3>
              Manual Department Routing
            </h3>

            <select
              value={routeDepartment}
              disabled={saving}
              onChange={(event) =>
                setRouteDepartment(
                  event.target.value
                )
              }
            >
              <option value="">
                Select Department
              </option>

              {departments.map((department) => (
                <option
                  key={department.id}
                  value={department.id}
                >
                  {department.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="primary-button"
              disabled={
                !routeDepartment ||
                saving
              }
              onClick={routeTicket}
            >
              {saving
                ? "Assigning..."
                : "Assign Department"}
            </button>
          </div>
        )}

      {/* ==================================================
          ADMIN AND MANAGER - TICKET PROCESSING
      ================================================== */}

      {canProcessTicket &&
        ticket.department_id &&
        ticket.status !== "Closed" && (
          <form
            className="glass panel"
            onSubmit={save}
          >
            <h3>
              Ticket Processing
            </h3>

            <div className="form-grid">
              {/* SAP MODULE */}

              {isSAP && (
                <div>
                  <label>
                    SAP Module
                  </label>

                  <select
                    name="sub_department_id"
                    value={
                      selectedModule
                        ? form.sub_department_id
                        : ""
                    }
                    disabled={
                      Boolean(fixedModule) ||
                      saving
                    }
                    required
                    onChange={(event) => {
                      const value =
                        event.target.value;

                      setForm((previous) => ({
                        ...previous,
                        sub_department_id: value,
                        category: "",
                        subcategory: "",
                        assigned_to: "",
                      }));
                    }}
                  >
                    <option value="">
                      Select SAP Module
                    </option>

                    {modules.map((module) => (
                      <option
                        key={module.id}
                        value={module.id}
                      >
                        {module.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* CATEGORY */}

              <div>
                <label>Category</label>

                <select
                  name="category"
                  value={
                    categories.includes(form.category)
                      ? form.category
                      : ""
                  }
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      category: event.target.value,
                      subcategory: "",
                    }))
                  }
                  required
                  disabled={
                    !categories.length ||
                    saving
                  }
                >
                  <option value="">
                    {isSAP && !selectedModule
                      ? "Select SAP Module first"
                      : "Select Category"}
                  </option>

                  {categories.map((category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              {/* SUBCATEGORY */}

              <div>
                <label>Subcategory</label>

                <input
                  name="subcategory"
                  value={form.subcategory}
                  onChange={change}
                />
              </div>

              {/* ASSIGN AGENT */}

              <div>
                <label>
                  Assign Agent
                </label>

                <select
                  name="assigned_to"
                  value={form.assigned_to}
                  onChange={change}
                  disabled={saving}
                >
                  <option value="">
                    Unassigned
                  </option>

                  {form.assigned_to &&
                    !filteredAgents.some(
                      (agent) =>
                        Number(agent.id) ===
                        Number(form.assigned_to)
                    ) && (
                      <option
                        value={form.assigned_to}
                        disabled
                      >
                        {ticket.agent_name ||
                          "Previously assigned (unavailable)"}
                      </option>
                    )}

                  {filteredAgents.map((agent) => (
                    <option
                      key={agent.id}
                      value={agent.id}
                    >
                      {agent.full_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* TICKET STATUS */}

              <div>
                <label>
                  Ticket Status
                </label>

                <select
                  name="status"
                  value={form.status}
                  onChange={change}
                  disabled={saving}
                >
                  {[
                    ticket.status,
                    ...(TRANSITIONS[ticket.status] || []),
                  ].map((status) => (
                    <option
                      key={status}
                      value={status}
                    >
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              {/* IMPACT AND URGENCY */}

              {["impact", "urgency"].map((field) => (
                <div key={field}>
                  <label>
                    {field.toUpperCase()}
                  </label>

                  <select
                    name={field}
                    value={form[field]}
                    onChange={change}
                  >
                    {["Low", "Medium", "High"].map(
                      (value) => (
                        <option
                          key={value}
                          value={value}
                        >
                          {value}
                        </option>
                      )
                    )}
                  </select>
                </div>
              ))}

              {/* IT DEPARTMENT FIELDS */}

              {isIT && (
                <>
                  <div>
                    <label>
                      Project Name
                    </label>

                    <input
                      name="project_name"
                      value={form.project_name}
                      onChange={change}
                    />
                  </div>

                  <div>
                    <label>
                      Site Location
                    </label>

                    <input
                      name="site_location"
                      value={form.site_location}
                      onChange={change}
                    />
                  </div>

                  <div>
                    <label>
                      Asset ID
                    </label>

                    <input
                      name="asset_id"
                      value={form.asset_id}
                      onChange={change}
                    />
                  </div>

                  <div>
                    <label>
                      Device Type
                    </label>

                    <select
                      name="device_type"
                      value={form.device_type}
                      onChange={change}
                    >
                      <option value="">
                        Select Device
                      </option>

                      {[
                        "Laptop",
                        "Desktop",
                        "Printer",
                        "Mobile",
                        "Network Device",
                        "Other",
                      ].map((device) => (
                        <option
                          key={device}
                          value={device}
                        >
                          {device}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label>
                      Operating System
                    </label>

                    <input
                      name="operating_system"
                      value={form.operating_system}
                      onChange={change}
                    />
                  </div>
                </>
              )}

              {/* HR DEPARTMENT FIELDS */}

              {isHR && (
                <>
                  <div>
                    <label>
                      Payroll Month
                    </label>

                    <input
                      type="month"
                      name="payroll_month"
                      value={form.payroll_month}
                      onChange={change}
                    />
                  </div>

                  <div>
                    <label>
                      From Date
                    </label>

                    <input
                      type="date"
                      name="from_date"
                      value={form.from_date}
                      onChange={change}
                    />
                  </div>

                  <div>
                    <label>
                      To Date
                    </label>

                    <input
                      type="date"
                      name="to_date"
                      value={form.to_date}
                      onChange={change}
                    />
                  </div>
                </>
              )}
            </div>

            {/* RESOLUTION NOTES */}

            <label>
              Resolution Notes
            </label>

            <textarea
              name="resolution_notes"
              value={form.resolution_notes}
              onChange={change}
              rows={5}
              required={
                form.status === "Resolved"
              }
              placeholder="Describe the issue and resolution..."
            />

            <button
              type="submit"
              className="primary-button"
              disabled={
                saving ||
                loading ||
                !categories.includes(form.category) ||
                (isSAP && !selectedModule)
              }
            >
              {saving
                ? "Saving..."
                : form.status === "Resolved"
                ? "Save Resolution & Send Email"
                : "Update Ticket"}
            </button>
          </form>
        )}

      {/* ==================================================
          SAP ATTACHMENTS
      ================================================== */}

      {isSAP && (
        <div className="glass panel">
          <h3>
            {role === "manager"
              ? "Files"
              : "Attachments"}
          </h3>

          {!(ticket.attachments || []).length && (
            <p>
              {role === "manager"
                ? "No files available."
                : "No attachments available."}
            </p>
          )}

          {(ticket.attachments || []).map(
            (attachment) => (
              <div
                key={attachment.id}
                className="timeline-item"
              >
                <strong
                  style={{
                    overflowWrap: "anywhere",
                  }}
                >
                  {attachment.filename}
                </strong>

                <p>
                  {(
                    Number(
                      attachment.size_bytes || 0
                    ) / 1024
                  ).toFixed(1)}{" "}

                  KB · {attachment.source}
                </p>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() =>
                      viewAttachment(attachment)
                    }
                  >
                    View
                  </button>

                  <button
                    type="button"
                    className="primary-button"
                    disabled={downloading !== null}
                    onClick={() =>
                      downloadAttachment(attachment)
                    }
                  >
                    {downloading === attachment.id
                      ? "Downloading..."
                      : "Download"}
                  </button>
                </div>
              </div>
            )
          )}

          {canUpload && (
            <div>
              <label htmlFor="ticket-attachment">
                Add attachment
                (maximum 10 MB per file)
              </label>

              <input
                id="ticket-attachment"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.csv,.xls,.xlsx,.doc,.docx,.ppt,.pptx,.log"
                disabled={uploading}
                onChange={uploadAttachment}
              />

              {uploading && (
                <p>
                  Uploading attachment...
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ATTACHMENT PREVIEW */}

      {isSAP && attachmentPreview && (
        <AttachmentPreviewDialog
          preview={attachmentPreview}
          onClose={closeAttachmentPreview}
          onDownload={downloadAttachment}
          downloading={downloading}
        />
      )}

      {/* ==================================================
          TICKET ACTIVITY HISTORY
      ================================================== */}

      <div className="glass panel">
        <h3>
          Ticket Activity History
        </h3>

        {(ticket.history || []).length === 0 && (
          <p>
            No ticket history available.
          </p>
        )}

        {(ticket.history || []).map((history) => (
          <div
            key={history.id}
            className="timeline-item"
          >
            <strong>
              {history.old_status ||
                (
                  isEmailTicket
                    ? "Email Received"
                    : "Ticket Created"
                )}

              {" → "}

              {history.new_status}
            </strong>

            <p>
              {history.remarks}
            </p>

            <small>
              {formatDateTime(
                history.created_at
              )}{" "}
              IST
            </small>
          </div>
        ))}
      </div>

      {/* ==================================================
          EMPLOYEE FEEDBACK
      ================================================== */}

      <div className="glass panel">
        <h3>
          Employee Feedback
        </h3>

        {(!ticket.feedback ||
          ticket.feedback.length === 0) && (
          <p>
            Feedback not received yet.
          </p>
        )}

        {(ticket.feedback || []).map((feedback) => {
          const rating = Math.max(
            0,
            Math.min(
              5,
              Math.floor(
                Number(feedback.rating) || 0
              )
            )
          );

          return (
            <div
              key={feedback.id}
              className="timeline-item"
            >
              <div className="stars">
                {"★".repeat(rating)}
                {"☆".repeat(5 - rating)}
              </div>

              <p>
                Issue resolved:

                {feedback.issue_resolved
                  ? " Yes"
                  : " No"}
              </p>

              <p>
                {feedback.comments}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}