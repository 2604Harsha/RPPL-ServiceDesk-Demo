import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Link, Navigate } from "react-router-dom";

import {
  BarChart3,
  Download,
  PieChart,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Siren,
  Search,
  Eye,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "../insights.css";

/* ==========================================
   PAGE CONFIGURATION
========================================== */

const TITLES = {
  reports: "Reports",
  analytics: "Analytics",
  "sla-measurement": "SLA Measurement",
};

const PERIODS = [
  "Daily",
  "Weekly",
  "Monthly",
  "Yearly",
];

const PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

const DAY_MS = 86_400_000;

const ALERT_API_PAGE_SIZE = 200;

const ALERT_TABLE_PAGE_SIZE = 20;

/* ==========================================
   SLA COLORS
========================================== */

const SLA_COLORS = {
  Met: "#34d399",
  "Resolved late": "#fb923c",
  "Within target": "#38bdf8",
  Overdue: "#fb7185",
  Unknown: "#94a3b8",
};

const SLA_CLASSES = {
  Met: "ins-sla-met",
  "Resolved late": "ins-sla-late",
  "Within target": "ins-sla-open",
  Overdue: "ins-sla-overdue",
  Unknown: "ins-sla-unknown",
};

const PRIORITY_COLORS = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#2563eb",
  Low: "#16a34a",
  Other: "#64748b",
};

const ESCALATION_COLORS = {
  "Level 1": "#eab308",
  "Level 2": "#f97316",
  "Level 3": "#dc2626",
};

const STATUS_COLORS = {
  New: "#38bdf8",
  Assigned: "#818cf8",
  "In Progress": "#22d3ee",
  "Pending User": "#facc15",
  "On Hold": "#fb923c",
  Resolved: "#34d399",
  Closed: "#94a3b8",
  Reopened: "#fb7185",
};

const ALERT_COLORS = {
  "At Risk": "#f59e0b",
  Breached: "#dc2626",
};

const PALETTE = [
  "#34d399",
  "#60a5fa",
  "#a78bfa",
  "#fbbf24",
  "#22d3ee",
  "#fb7185",
  "#a3e635",
  "#fb923c",
];

const TICKET_COLORS = {
  Tickets: "#34d399",
};

/* ==========================================
   TABLE HEADINGS
========================================== */

const REPORT_HEADINGS = [
  "Ticket ID",
  "Subject",
  "Category",
  "Priority",
  "Status",
  "Created (IST)",
];

const SLA_HEADINGS = [
  "Ticket ID",
  "Ticket Status",
  "Due (IST)",
  "Resolved (IST)",
  "SLA Result",
];

/* ==========================================
   IST DATE FORMATTERS
========================================== */

const indiaDate = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }
);

const indiaTime = new Intl.DateTimeFormat(
  "en-IN",
  {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }
);

const calendarDay = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }
);

const calendarMonth = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  }
);

/* ==========================================
   DATE HELPERS
========================================== */

function indiaDateInput(date) {
  const parts = Object.fromEntries(
    indiaDate
      .formatToParts(date)
      .map(({ type, value }) => [
        type,
        value,
      ])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function initialRange() {
  const today = indiaDateInput(
    new Date()
  );

  return {
    start: today,
    end: today,
  };
}

function shiftDate(day, offset) {
  return new Date(
    Date.parse(day) +
      offset * DAY_MS
  )
    .toISOString()
    .slice(0, 10);
}

function timestamp(value) {
  if (!value) return "—";

  let normalized = value;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
    !/(Z|[+-]\d{2}:?\d{2})$/i.test(value)
  ) {
    normalized = `${value}Z`;
  }

  const date = new Date(normalized);

  return Number.isNaN(date.getTime())
    ? "—"
    : indiaTime.format(date);
}

function validateRange(start, end) {
  if (!start || !end) {
    return "Select both dates.";
  }

  if (
    end > indiaDateInput(new Date())
  ) {
    return "Future dates are not allowed.";
  }

  if (start > end) {
    return "The end date must be on or after the start date.";
  }

  const days =
    (
      Date.parse(end) -
      Date.parse(start)
    ) / DAY_MS + 1;

  if (days > 366) {
    return "Select a date range of up to 366 days.";
  }

  return "";
}

/* ==========================================
   EXCEL IST TIMESTAMP
========================================== */

function excelIstTimestamp(value) {
  if (!value) return null;

  let normalized = value;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
    !/(Z|[+-]\d{2}:?\d{2})$/i.test(value)
  ) {
    normalized = `${value}Z`;
  }

  const milliseconds = new Date(
    normalized
  ).getTime();

  if (
    !Number.isFinite(milliseconds)
  ) {
    return null;
  }

  return (
    25569 +
    milliseconds / DAY_MS +
    330 / 1440
  );
}

/* ==========================================
   NORMALIZE PRIORITY
========================================== */

function normalizePriority(value) {
  const priority = String(value || "")
    .trim()
    .toLowerCase();

  return (
    PRIORITIES.find(
      (item) =>
        item.toLowerCase() === priority
    ) || "Other"
  );
}

/* ==========================================
   NORMALIZE ESCALATION LEVEL
========================================== */

function normalizeEscalationLevel(value) {
  const level = Number(
    String(value ?? "")
      .trim()
      .toUpperCase()
      .replace(/^LEVEL\s*/, "")
      .replace(/^L/, "")
  );

  return [1, 2, 3].includes(level)
    ? level
    : null;
}

/* ==========================================
   ESCALATION RECIPIENT LABEL
========================================== */

function escalationRecipient(value) {
  const role = String(value || "")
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

/* ==========================================
   SLA STATUS
========================================== */

function alertStatus(ticket) {
  if (
    ticket.sla_breached === true ||
    String(ticket.sla_status || "")
      .toLowerCase() === "breached"
  ) {
    return "Breached";
  }

  return "At Risk";
}

/* ==========================================
   FORMAT SLA OVERDUE DURATION
========================================== */

function formatOverdue(minutes) {
  if (
    minutes == null ||
    !Number.isFinite(Number(minutes))
  ) {
    return "—";
  }

  const total = Math.max(
    0,
    Math.floor(Number(minutes))
  );

  const days = Math.floor(
    total / 1440
  );

  const hours = Math.floor(
    (total % 1440) / 60
  );

  const remainingMinutes =
    total % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${remainingMinutes}m`;
  }

  if (hours > 0) {
    return `${hours}h ${remainingMinutes}m`;
  }

  return `${remainingMinutes}m`;
}

/* ==========================================
   FETCH ALL REPORT TICKETS FOR FILTERING AND EXPORT
========================================== */

async function fetchReportTickets(
  start,
  end,
  signal
) {
  async function fetchPage(page) {
    const response = await api.get(
      "/reports",
      {
        params: {
          start,
          end,
          page,
        },

        signal,
      }
    );

    return response.data;
  }

  const first = await fetchPage(1);

  const total = Number(first?.total);
  const pageSize = Number(first?.page_size);

  if (
    !Array.isArray(first?.items) ||
    !Number.isInteger(total) ||
    total < 0 ||
    !Number.isInteger(pageSize) ||
    pageSize <= 0
  ) {
    throw new Error(
      "Invalid report response."
    );
  }

  const totalPages = Math.ceil(
    total / pageSize
  );

  const tickets = [...first.items];

  for (
    let page = 2;
    page <= totalPages;
    page += 1
  ) {
    const next = await fetchPage(page);

    if (
      Number(next?.total) !== total ||
      Number(next?.page_size) !== pageSize ||
      !Array.isArray(next?.items)
    ) {
      throw new Error(
        "The ticket list changed. Please refresh and try again."
      );
    }

    tickets.push(...next.items);
  }

  const uniqueIds = new Set(
    tickets.map((ticket) => ticket.id)
  );

  if (
    tickets.length !== total ||
    uniqueIds.size !== total ||
    tickets.some((ticket) => ticket.id == null)
  ) {
    throw new Error(
      "The ticket list changed. Please refresh and try again."
    );
  }

  return {
    items: tickets,
    total,
    page_size: pageSize,
  };
}

/* ==========================================
   REPORT SEARCH, STATUS AND PRIORITY
========================================== */

const REPORT_STATUSES = [
  ...Object.keys(STATUS_COLORS),
  "Archived",
];

function normalizeReportFilter(value) {
  return String(value ?? "").trim().toLowerCase();
}

function buildReportFilterOptions(defaults, tickets, field) {
  const options = new Map(
    defaults.map((value) => [normalizeReportFilter(value), value])
  );

  for (const ticket of tickets) {
    const value = String(ticket[field] ?? "").trim();
    const key = normalizeReportFilter(value);

    if (key && !options.has(key)) {
      options.set(key, value);
    }
  }

  return [...options.values()];
}

function filterReportTickets(tickets, search, status, priority) {
  const keyword = normalizeReportFilter(search);
  const selectedStatus = normalizeReportFilter(status);
  const selectedPriority = normalizeReportFilter(priority);

  return tickets.filter((ticket) => {
    const searchableText = [
      ticket.ticket_number,
      ticket.subject,
      ticket.category,
      ticket.priority,
      ticket.status,
    ].map(normalizeReportFilter).join(" ");

    return (
      (!keyword || searchableText.includes(keyword)) &&
      (!selectedStatus ||
        normalizeReportFilter(ticket.status) === selectedStatus) &&
      (!selectedPriority ||
        normalizeReportFilter(ticket.priority) === selectedPriority)
    );
  });
}

function paginateReportTickets(tickets, page, pageSize) {
  const lastPage = Math.max(1, Math.ceil(tickets.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), lastPage);

  return {
    items: tickets.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize
    ),
    total: tickets.length,
    page_size: pageSize,
    currentPage,
  };
}

/* ==========================================
   REPORT EXCEL EXPORT
========================================== */

function ReportExport({
  start,
  end,
  tickets,
}) {
  const total = tickets.length;

  const [exporting, setExporting] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const activeExport = useRef(null);

  useEffect(() => {
    return () => {
      activeExport.current?.abort();
    };
  }, []);

  async function exportToExcel() {
    if (
      activeExport.current ||
      total === 0
    ) {
      return;
    }

    const controller =
      new AbortController();

    activeExport.current = controller;

    setExporting(true);
    setMessage("");

    try {
      // Export all matching rows from the same loaded report snapshot,
      // not just the current page or a fresh unfiltered API response.
      const XLSX = await import("xlsx");

      if (controller.signal.aborted) {
        return;
      }

      if (!tickets.length) {
        setMessage(
          "There are no matching tickets to export."
        );

        return;
      }

      const rows = tickets.map(
        (ticket) => [

          ticket.ticket_number ?? "",

          ticket.subject ?? "",

          ticket.category ?? "",

          ticket.priority ?? "",

          ticket.status ?? "",

          excelIstTimestamp(
            ticket.created_at
          ),

        ]
      );

      const sheet =
        XLSX.utils.aoa_to_sheet([
          REPORT_HEADINGS,
          ...rows,
        ]);

      for (
        let row = 2;
        row <= tickets.length + 1;
        row += 1
      ) {
        const cell = sheet[`F${row}`];

        if (cell) {
          cell.z =
            "dd mmm yyyy, hh:mm AM/PM";
        }
      }

      sheet["!cols"] = [
        { wch: 25 },
        { wch: 55 },
        { wch: 28 },
        { wch: 14 },
        { wch: 18 },
        { wch: 26 },
      ];

      sheet["!autofilter"] = {
        ref: sheet["!ref"],
      };

      const workbook =
        XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        sheet,
        "Ticket Report"
      );

      XLSX.writeFile(
        workbook,
        `RPPL_Ticket_Report_${start}_to_${end}.xlsx`
      );

    } catch (err) {
      if (!controller.signal.aborted) {
        setMessage(
          err.response
            ? errorMessage(err) ||
              "Unable to export tickets."
            : err.message ||
              "Unable to export tickets."
        );
      }
    } finally {
      activeExport.current = null;

      if (!controller.signal.aborted) {
        setExporting(false);
      }
    }
  }

  return (
    <div>

      <button
        type="button"
        className="primary-button"
        disabled={
          exporting ||
          total === 0
        }
        onClick={exportToExcel}
      >

        <Download
          size={16}
          aria-hidden="true"
        />

        {exporting
          ? "Exporting…"
          : "Export to Excel"}

      </button>

      {message && (
        <p role="alert">
          {message}
        </p>
      )}

    </div>
  );
}

/* ==========================================
   CHART PERIOD HELPERS
========================================== */

function bucketKey(day, period) {
  if (period === "Daily") {
    return day;
  }

  if (period === "Monthly") {
    return day.slice(0, 7);
  }

  if (period === "Yearly") {
    return day.slice(0, 4);
  }

  const monday = new Date(
    `${day}T00:00:00Z`
  );

  const offset =
    (monday.getUTCDay() + 6) % 7;

  monday.setUTCDate(
    monday.getUTCDate() - offset
  );

  return monday
    .toISOString()
    .slice(0, 10);
}

function bucketLabel(key, period) {
  if (period === "Yearly") {
    return key;
  }

  if (period === "Monthly") {
    return calendarMonth.format(
      new Date(`${key}-01T00:00:00Z`)
    );
  }

  const day = calendarDay.format(
    new Date(`${key}T00:00:00Z`)
  );

  return period === "Weekly"
    ? `Week of ${day}`
    : day;
}

/* ==========================================
   BUILD CHART PERIODS
========================================== */

function buildPeriods(
  daily,
  period
) {
  const buckets = new Map();

  for (const day of Object.keys(
    daily || {}
  ).sort()) {

    const key = bucketKey(
      day,
      period
    );

    if (!buckets.has(key)) {
      buckets.set(key, {
        key,

        label: bucketLabel(
          key,
          period
        ),

        total: 0,

        counts: {},
      });
    }

    const bucket = buckets.get(key);

    const value = daily[day];

    const counts =
      typeof value === "number"
        ? {
            Tickets: value,
          }
        : value || {};

    for (const [
      name,
      rawCount,
    ] of Object.entries(counts)) {

      const count =
        Number(rawCount) || 0;

      bucket.counts[name] =
        (bucket.counts[name] || 0) +
        count;

      bucket.total += count;
    }
  }

  return Array.from(
    buckets.values()
  );
}

/* ==========================================
   PIE CHART SLICES
========================================== */

function makeSlices(
  counts,
  colors = {}
) {
  return Object.entries(
    counts || {}
  )
    .filter(
      ([, count]) =>
        Number(count) > 0
    )
    .map(
      ([label, value], index) => ({
        label,

        value: Number(value),

        color:
          colors[label] ||
          PALETTE[
            index % PALETTE.length
          ],
      })
    );
}

/* ==========================================
   CHART COLOR DOT
========================================== */

function ColorDot({ color }) {
  return (
    <span
      className="sd-color-dot"
      style={{
        backgroundColor: color,
      }}
      aria-hidden="true"
    />
  );
}

/* ==========================================
   PIE GRAPH
========================================== */

function PieGraph({
  slices,
  title,
}) {
  const total = slices.reduce(
    (sum, slice) =>
      sum + slice.value,
    0
  );

  if (!total) {
    return (
      <p className="sd-empty">
        No tickets in this selection.
      </p>
    );
  }

  let running = 0;

  const stops = slices.map(
    ({ value, color }) => {

      const start =
        (running / total) * 100;

      running += value;

      return `${color} ${start}% ${
        (running / total) * 100
      }%`;
    }
  );

  return (
    <div className="sd-pie-layout">

      <div
        className="sd-pie"
        role="img"
        aria-label={`${title}, ${total} tickets`}
        style={{
          background:
            `conic-gradient(${stops.join(", ")})`,
        }}
      />

      <ul
        className="sd-pie-legend"
        aria-label={title}
      >

        {slices.map(
          ({ label, value, color }) => (

            <li key={label}>

              <ColorDot color={color} />

              <span>{label}</span>

              <strong>{value}</strong>

              <small>
                {(
                  (value / total) * 100
                ).toFixed(1)}%
              </small>

            </li>
          )
        )}

      </ul>

    </div>
  );
}

/* ==========================================
   BAR CHART SCALE
========================================== */

function chartScale(maximum) {
  const roughStep =
    maximum / 4;

  const magnitude =
    10 ** Math.floor(
      Math.log10(roughStep)
    );

  const multiplier = [
    1,
    2,
    5,
    10,
  ].find(
    (number) =>
      number * magnitude >= roughStep
  );

  const step = Math.max(
    1,
    (multiplier || 10) * magnitude
  );

  return {
    step,

    top:
      Math.ceil(maximum / step) * step,
  };
}

/* ==========================================
   COLUMN GRAPH
========================================== */

function ColumnGraph({
  rows,
  colors,
  title,
}) {
  const maximum = Math.max(
    0,
    ...rows.map((row) => row.total)
  );

  if (!maximum) {
    return (
      <p className="sd-empty">
        No tickets in this selection.
      </p>
    );
  }

  const { step, top } =
    chartScale(maximum);

  const series = Object.keys(colors);

  const ticks = [];

  for (
    let value = 0;
    value <= top;
    value += step
  ) {
    ticks.push(value);
  }

  return (
    <>

      {series.length > 1 && (
        <ul className="sd-series-key">

          {series.map((name) => (
            <li key={name}>

              <ColorDot
                color={colors[name]}
              />

              {name}

            </li>
          ))}

        </ul>
      )}

      <div className="sd-axis-title">
        Tickets
      </div>

      <div className="sd-graph-frame">

        <div
          className="sd-y-axis"
          aria-hidden="true"
        >

          {ticks.map((value) => (
            <span
              key={value}
              style={{
                bottom:
                  `${(value / top) * 100}%`,
              }}
            >
              {value}
            </span>
          ))}

        </div>

        <div
          className="sd-graph-scroll"
          tabIndex={0}
          role="region"
          aria-label={title}
        >

          <div
            className="sd-plot"
            style={{
              minWidth:
                `${rows.length * 92}px`,

              gridTemplateColumns:
                `repeat(${rows.length}, minmax(0, 1fr))`,
            }}
          >

            <div
              className="sd-grid-lines"
              aria-hidden="true"
            >

              {ticks.map((value) => (
                <i
                  key={value}
                  style={{
                    bottom:
                      `${(value / top) * 100}%`,
                  }}
                />
              ))}

            </div>

            {rows.map((row) => {
              const breakdown =
                Object.entries(row.counts)
                  .filter(
                    ([, count]) =>
                      count > 0
                  )
                  .map(
                    ([name, count]) =>
                      `${name}: ${count}`
                  )
                  .join(", ");

              return (
                <div
                  className="sd-column"
                  key={row.key}
                  title={`${row.label} · ${
                    breakdown || "0 tickets"
                  }`}
                >

                  <div className="sd-column-area">

                    <div
                      className="sd-stack"
                      style={{
                        height:
                          `${(row.total / top) * 100}%`,
                      }}
                    >

                      <strong className="sd-bar-value">
                        {row.total}
                      </strong>

                      {series.map((name) => {
                        const count =
                          row.counts[name] || 0;

                        if (!count) {
                          return null;
                        }

                        return (
                          <span
                            key={name}
                            style={{
                              height:
                                `${(count / row.total) * 100}%`,

                              backgroundColor:
                                colors[name],
                            }}
                          />
                        );
                      })}

                    </div>

                  </div>

                  <span className="sd-column-label">
                    {row.label}
                  </span>

                </div>
              );
            })}

          </div>

        </div>

      </div>

      {/* EXACT PERIOD COUNTS */}

      {series.length > 1 && (

        <details className="sd-chart-details">

          <summary>
            View exact counts by period
          </summary>

          <div className="ins-table-scroll">

            <table className="ins-table">

              <thead>
                <tr>

                  <th scope="col">
                    Period
                  </th>

                  {series.map((name) => (
                    <th
                      key={name}
                      scope="col"
                    >
                      {name}
                    </th>
                  ))}

                  <th scope="col">
                    Total
                  </th>

                </tr>
              </thead>

              <tbody>

                {rows.map((row) => (
                  <tr key={row.key}>

                    <th scope="row">
                      {row.label}
                    </th>

                    {series.map((name) => (
                      <td key={name}>
                        {row.counts[name] || 0}
                      </td>
                    ))}

                    <td>
                      {row.total}
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

        </details>

      )}

    </>
  );
}

/* ==========================================
   PERIOD CHART
========================================== */

function PeriodChart({
  view,
  data,
  period,
  onPeriod,
  chartType,
  onChartType,
  selectedKey,
  onSelectKey,
}) {
  const isSla =
    view === "sla-measurement";

  const rows = buildPeriods(
    isSla
      ? data.daily_outcomes
      : data.daily,

    period
  );

  const activeRow =
    rows.find(
      (row) =>
        row.key === selectedKey
    ) ||
    [...rows]
      .reverse()
      .find(
        (row) =>
          row.total > 0
      ) ||
    rows[rows.length - 1];

  const title = isSla
    ? `${period} SLA Outcomes`
    : `${period} Tickets Created`;

  let slices = [];

  if (chartType === "pie") {

    slices = isSla

      ? makeSlices(
          activeRow?.counts || {},
          SLA_COLORS
        )

      : rows
          .filter(
            (row) =>
              row.total > 0
          )
          .map(
            (row, index) => ({
              label: row.label,
              value: row.total,
              color:
                PALETTE[
                  index % PALETTE.length
                ],
            })
          );
  }

  return (
    <section className="ins-card">

      <div className="sd-chart-heading">

        <h2>{title}</h2>

        <div className="sd-chart-controls">

          <label>

            Group by

            <select
              value={period}
              onChange={(event) =>
                onPeriod(
                  event.target.value
                )
              }
            >

              {PERIODS.map((item) => (

                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>

              ))}

            </select>

          </label>

          <div
            className="sd-chart-toggle"
            role="group"
            aria-label="Chart type"
          >

            <button
              type="button"
              aria-pressed={
                chartType === "bar"
              }
              onClick={() =>
                onChartType("bar")
              }
            >

              <BarChart3
                size={15}
                aria-hidden="true"
              />

              Bar chart

            </button>

            <button
              type="button"
              aria-pressed={
                chartType === "pie"
              }
              onClick={() =>
                onChartType("pie")
              }
            >

              <PieChart
                size={15}
                aria-hidden="true"
              />

              Pie chart

            </button>

          </div>

        </div>

      </div>

      {isSla && (
        <p className="sd-chart-note">

          Grouped by ticket creation date in IST.

          Outcomes measured at{" "}

          {timestamp(data.measured_at)}{" "}

          IST.

        </p>
      )}

      {chartType === "bar" ? (

        <ColumnGraph
          title={title}
          rows={rows}
          colors={
            isSla
              ? SLA_COLORS
              : TICKET_COLORS
          }
        />

      ) : (

        <>

          {isSla && activeRow && (

            <label className="sd-bucket-select">

              Period to display

              <select
                value={activeRow.key}
                onChange={(event) =>
                  onSelectKey(
                    event.target.value
                  )
                }
              >

                {rows.map((row) => (

                  <option
                    key={row.key}
                    value={row.key}
                  >
                    {row.label} · {row.total} tickets
                  </option>

                ))}

              </select>

            </label>

          )}

          <PieGraph
            title={title}
            slices={slices}
          />

        </>

      )}

    </section>
  );
}

/* ==========================================
   ANALYTICS BREAKDOWN
========================================== */

function AnalyticsBreakdown({ data }) {
  const categories = Object.entries(
    data.categories || {}
  ).map(([label, count]) => ({
    key: label,
    label,

    total: Number(count) || 0,

    counts: {
      Tickets: Number(count) || 0,
    },
  }));

  return (
    <div className="ins-grid">

      <section className="ins-card">

        <h2>
          Current Ticket Status
        </h2>

        <PieGraph
          title="Ticket status for selected dates"
          slices={makeSlices(
            data.statuses,
            STATUS_COLORS
          )}
        />

      </section>

      <section className="ins-card">

        <h2>
          Tickets by Service Category
        </h2>

        <ColumnGraph
          title="Service categories for selected dates"
          rows={categories}
          colors={TICKET_COLORS}
        />

      </section>

    </div>
  );
}

/* ==========================================
   HISTORICAL SLA COMPLIANCE
========================================== */

function SlaSummary({ data }) {
  return (
    <section className="ins-card">

      <h2>
        Resolution SLA Compliance
      </h2>

      <div className="ins-compliance">

        {data.compliance == null
          ? "—"
          : `${data.compliance}%`}

      </div>

      <p>
        {data.compliance == null

          ? "No completed tickets have a measurable resolution time in this range."

          : "Share of measured completed tickets resolved by their deadline."}
      </p>

      <dl className="ins-metrics">

        {Object.keys(SLA_COLORS).map(
          (name) => (

            <div key={name}>

              <dt>{name}</dt>

              <dd>
                {data.counts?.[name] || 0}
              </dd>

            </div>
          )
        )}

      </dl>

    </section>
  );
}

/* ==========================================
   REPORT AND SLA TICKET TABLE
========================================== */

function TicketTable({
  data,
  isSla = false,
  page,
  onPage,
  action,
  toolbar,
  emptyMessage = "No tickets found for the selected dates.",
}) {
  const headings = isSla
    ? SLA_HEADINGS
    : REPORT_HEADINGS;

  const lastPage = Math.max(
    1,
    Math.ceil(
      data.total / data.page_size
    )
  );

  return (
    <section className="ins-card">

      <div
        className="sd-chart-heading"
        style={toolbar ? {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "14px",
        } : undefined}
      >

        <h2 style={toolbar ? {
          margin: 0,
          flex: "0 0 auto",
        } : undefined}>
          {data.total}{" "}
          {data.total === 1
            ? "ticket"
            : "tickets"}
        </h2>

        {toolbar ? (
          <div
            aria-label="Report tools"
            role="group"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              flexWrap: "wrap",
              flex: "1 1 620px",
              minWidth: 0,
              maxWidth: "100%",
              gap: "10px",
            }}
          >
            {toolbar}
            {action && (
              <div style={{
                marginLeft: "auto",
                flex: "0 0 auto",
              }}>
                {action}
              </div>
            )}
          </div>
        ) : action}

      </div>

      <div className="ins-table-scroll">

        <table className="ins-table">

          <thead>
            <tr>

              {headings.map((heading) => (

                <th
                  key={heading}
                  scope="col"
                >
                  {heading}
                </th>

              ))}

            </tr>
          </thead>

          <tbody>

            {data.items.map((ticket) => (

              <tr key={ticket.id}>

                <td>
                  <Link
                    to={`/tickets/${ticket.id}`}
                  >
                    {ticket.ticket_number}
                  </Link>
                </td>

                {isSla ? (

                  <>

                    <td>
                      {ticket.status}
                    </td>

                    <td>
                      {timestamp(
                        ticket.deadline ||
                          ticket.sla_deadline
                      )}
                    </td>

                    <td>
                      {timestamp(
                        ticket.resolved_at
                      )}
                    </td>

                    <td>

                      <span
                        className={`ins-badge ${
                          SLA_CLASSES[ticket.outcome] ||
                          SLA_CLASSES.Unknown
                        }`}
                      >

                        {ticket.outcome ||
                          "Unknown"}

                      </span>

                    </td>

                  </>

                ) : (

                  <>

                    <td>
                      {ticket.subject || "—"}
                    </td>

                    <td>
                      {ticket.category || "—"}
                    </td>

                    <td>
                      {ticket.priority || "—"}
                    </td>

                    <td>
                      {ticket.status || "—"}
                    </td>

                    <td>
                      {timestamp(
                        ticket.created_at
                      )}
                    </td>

                  </>

                )}

              </tr>

            ))}

            {data.items.length === 0 && (

              <tr>

                <td colSpan={headings.length}>

                  {emptyMessage}

                </td>

              </tr>

            )}

          </tbody>

        </table>

      </div>

      <div className="ins-pagination">

        <button
          type="button"
          disabled={page <= 1}
          onClick={() =>
            onPage(page - 1)
          }
        >
          Previous
        </button>

        <span>
          Page {page} of {lastPage}
        </span>

        <button
          type="button"
          disabled={page >= lastPage}
          onClick={() =>
            onPage(page + 1)
          }
        >
          Next
        </button>

      </div>

    </section>
  );
}

/* ==========================================
   FETCH CURRENT SLA ALERTS

   Fetch all available pages so that
   priority and escalation statistics
   are not based on only the first page.
========================================== */

async function fetchAllSlaAlerts(signal) {
  async function fetchPage(page) {

    const { data } = await api.get(
      "/sla/alerts",
      {
        params: {
          page,
          limit: ALERT_API_PAGE_SIZE,
        },

        signal,
      }
    );

    if (
      !Array.isArray(data?.items) ||
      !Number.isInteger(Number(data.total)) ||
      Number(data.total) < 0 ||
      !Number.isInteger(Number(data.sla_breached)) ||
      Number(data.sla_breached) < 0
    ) {
      throw new Error(
        "Invalid SLA alerts response."
      );
    }

    return data;
  }

  const first = await fetchPage(1);

  const total = Number(first.total);

  const breached = Number(
    first.sla_breached
  );

  const totalPages = Math.max(
    1,
    Math.ceil(
      total / ALERT_API_PAGE_SIZE
    )
  );

  const tickets = [...first.items];

  for (
    let page = 2;
    page <= totalPages;
    page += 1
  ) {

    const next = await fetchPage(page);

    if (
      Number(next.total) !== total ||
      Number(next.sla_breached) !== breached
    ) {
      throw new Error(
        "SLA alerts changed while loading. Please refresh."
      );
    }

    tickets.push(...next.items);
  }

  const uniqueIds = new Set(
    tickets.map(
      (ticket) => ticket.id
    )
  );

  const actualBreached = tickets.filter(
    (ticket) =>
      alertStatus(ticket) === "Breached"
  ).length;

  if (
    tickets.length !== total ||
    uniqueIds.size !== total ||
    actualBreached !== breached
  ) {
    throw new Error(
      "SLA alert totals changed while loading. Please refresh."
    );
  }

  return tickets;
}

/* ==========================================
   BUILD PRIORITY-WISE SLA STATISTICS
========================================== */

function buildPriorityStats(tickets) {
  const groups = [
    ...PRIORITIES,
    "Other",
  ].map((priority) => ({

    priority,

    total: 0,

    atRisk: 0,

    breached: 0,

    level1: 0,

    level2: 0,

    level3: 0,

    noRule: 0,

  }));

  const groupMap = new Map(
    groups.map((group) => [
      group.priority,
      group,
    ])
  );

  for (const ticket of tickets) {

    const priority =
      normalizePriority(
        ticket.priority
      );

    const group =
      groupMap.get(priority);

    group.total += 1;

    if (
      alertStatus(ticket) === "Breached"
    ) {
      group.breached += 1;
    } else {
      group.atRisk += 1;
    }

    const level =
      normalizeEscalationLevel(
        ticket.escalation_level
      );

    if (level === 1) {
      group.level1 += 1;
    } else if (level === 2) {
      group.level2 += 1;
    } else if (level === 3) {
      group.level3 += 1;
    } else {
      group.noRule += 1;
    }

  }

  return groups.filter(
    (group) =>
      group.priority !== "Other" ||
      group.total > 0
  );
}

/* ==========================================
   SLA STATISTIC CARD
========================================== */

function AlertMetric({
  label,
  value,
  color,
  icon: Icon,
}) {
  return (
    <div
      style={{
        border:
          "1px solid var(--border-color, #dbe3ec)",

        borderRadius: "10px",

        padding: "16px",

        minWidth: 0,

        borderTop: `3px solid ${color}`,
      }}
    >

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
        }}
      >

        <span
          style={{
            fontSize: "13px",
          }}
        >
          {label}
        </span>

        <Icon
          size={19}
          color={color}
        />

      </div>

      <strong
        style={{
          display: "block",
          marginTop: "12px",
          fontSize: "30px",
          color,
        }}
      >
        {value}
      </strong>

    </div>
  );
}

/* ==========================================
   SLA PROGRESS CELL
========================================== */

function SLAProgressCell({ ticket }) {
  const raw =
    ticket.sla_percentage;

  const hasPercentage =
    raw != null &&
    raw !== "" &&
    Number.isFinite(Number(raw));

  const percentage = hasPercentage

    ? Math.max(0, Number(raw))

    : null;

  const level =
    normalizeEscalationLevel(
      ticket.escalation_level
    );

  const breached =
    alertStatus(ticket) === "Breached";

  const color =
    breached || level === 3

      ? "#dc2626"

      : level === 2

      ? "#f97316"

      : "#eab308";

  if (!hasPercentage) {
    return <span>—</span>;
  }

  return (
    <div
      style={{
        minWidth: "110px",
      }}
    >

      <strong
        style={{
          color,

          fontSize: "12px",
        }}
      >
        {percentage.toFixed(1)}%
      </strong>

      <div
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
        )}% SLA consumed`}
        style={{
          height: "6px",

          background: "#e2e8f0",

          borderRadius: "5px",

          overflow: "hidden",

          marginTop: "5px",
        }}
      >

        <div
          style={{
            width:
              `${Math.min(100, percentage)}%`,

            height: "100%",

            background: color,

            borderRadius: "5px",
          }}
        />

      </div>

    </div>
  );
}

/* ==========================================
   ESCALATION LEVEL CELL
========================================== */

function EscalationLevelCell({
  ticket,
}) {
  const level =
    normalizeEscalationLevel(
      ticket.escalation_level
    );

  if (!level) {
    return (
      <span className="ins-badge ins-sla-unknown">
        No matching rule
      </span>
    );
  }

  const color =
    ESCALATION_COLORS[`Level ${level}`];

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
        style={{
          color,

          fontSize: "12px",

          fontWeight: 600,

          border: `1px solid ${color}`,

          borderRadius: "6px",

          padding: "4px 8px",

          whiteSpace: "nowrap",
        }}
      >
        Level {level}
      </span>

      <small>

        {escalationRecipient(
          ticket.escalate_to_role
        )}

      </small>

    </div>
  );
}

/* ==========================================
   PRIORITY-WISE SLA ALERT SUMMARY
========================================== */

function PrioritySLASummary({ groups, isEscalation }) {
  return (
    <section className="ins-card">
      <h2>{isEscalation ? "Priority-wise Escalations" : "Priority-wise SLA Alerts"}</h2>
      <div className="ins-table-scroll">
        <table className="ins-table">
          <thead>
            <tr>
              <th scope="col">Priority</th>
              <th scope="col">{isEscalation ? "Total Matching Escalations" : "Total Alerts"}</th>
              {isEscalation ? (
                <>
                  <th scope="col">Level 1</th>
                  <th scope="col">Level 2</th>
                  <th scope="col">Level 3</th>
                </>
              ) : (
                <>
                  <th scope="col">At Risk</th>
                  <th scope="col">Breached</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.priority}>
                <td>
                  <strong style={{ color: PRIORITY_COLORS[group.priority] }}>
                    {group.priority}
                  </strong>
                </td>
                <td><strong>{group.total}</strong></td>
                {isEscalation ? (
                  <>
                    <td>{group.level1}</td>
                    <td>{group.level2}</td>
                    <td>{group.level3}</td>
                  </>
                ) : (
                  <>
                    <td>{group.atRisk}</td>
                    <td style={{ color: "#dc2626", fontWeight: 600 }}>{group.breached}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ==========================================
   CURRENT SLA ALERTS TABLE
========================================== */

function SLAAlertsTable({
  tickets,
  isEscalation = false,
}) {
  const [search, setSearch] =
    useState("");

  const [priority, setPriority] =
    useState("All");

  const [level, setLevel] =
    useState("All");

  const [status, setStatus] =
    useState("All");

  const [page, setPage] =
    useState(1);

  /* ======================================
     SEARCH AND FILTER
  ====================================== */

  const filteredTickets = tickets.filter(
    (ticket) => {

      const searchValue =
        search.trim().toLowerCase();

      const searchableText = [

        ticket.ticket_number,

        ticket.subject,

        ticket.requester_name,

        ticket.agent_name,

        ticket.assigned_to_name,

        ticket.department,

        ticket.sub_department,

        ticket.escalation_reason,

        ticket.escalation_rule_name,

      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const ticketPriority =
        normalizePriority(
          ticket.priority
        );

      const ticketLevel =
        normalizeEscalationLevel(
          ticket.escalation_level
        );

      const matchesSearch =
        !searchValue ||
        searchableText.includes(
          searchValue
        );

      const matchesPriority =
        priority === "All" ||
        ticketPriority === priority;

      const matchesLevel =
        !isEscalation || level === "All" ||
        (
          level === "None"

            ? ticketLevel === null

            : ticketLevel === Number(level)
        );

      const matchesStatus =
        status === "All" ||
        alertStatus(ticket) === status;

      return (
        matchesSearch &&
        matchesPriority &&
        matchesLevel &&
        matchesStatus
      );
    }
  );

  const totalPages = Math.max(
    1,

    Math.ceil(
      filteredTickets.length /
        ALERT_TABLE_PAGE_SIZE
    )
  );

  const currentPage =
    Math.min(page, totalPages);

  const startIndex =
    (
      currentPage - 1
    ) * ALERT_TABLE_PAGE_SIZE;

  const pageTickets =
    filteredTickets.slice(
      startIndex,

      startIndex +
        ALERT_TABLE_PAGE_SIZE
    );

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [
    page,
    totalPages,
  ]);

  function clearFilters() {
    setSearch("");
    setPriority("All");
    setLevel("All");
    setStatus("All");
    setPage(1);
  }

  return (
    <section className="ins-card">

      <div className="sd-chart-heading">

        <h2>
          {isEscalation ? "Tickets Matching Escalation Rules" : "Current SLA Alert Tickets"}
        </h2>

        <span>

          {filteredTickets.length} Tickets

        </span>

      </div>

      {/* FILTERS */}

      <div className="ins-filters ins-compact-filters">

        <label>

          Search Tickets

          <span
            style={{
              display: "flex",

              alignItems: "center",

              gap: "6px",
            }}
          >

            <Search size={16} />

            <input
              type="search"
              placeholder="Ticket ID, subject or agent"
              value={search}
              onChange={(event) => {

                setSearch(
                  event.target.value
                );

                setPage(1);
              }}
            />

          </span>

        </label>

        {/* PRIORITY FILTER */}

        <label>

          Priority

          <select
            value={priority}
            onChange={(event) => {

              setPriority(
                event.target.value
              );

              setPage(1);
            }}
          >

            <option value="All">
              All Priorities
            </option>

            {[
              ...PRIORITIES,
              "Other",
            ].map((item) => (

              <option
                key={item}
                value={item}
              >
                {item}
              </option>

            ))}

          </select>

        </label>

        {isEscalation && (
        <label>

          Escalation Level

          <select
            value={level}
            onChange={(event) => {

              setLevel(
                event.target.value
              );

              setPage(1);
            }}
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


          </select>

        </label>

        )}

        {/* SLA STATUS FILTER */}

        <label>

          SLA Status

          <select
            value={status}
            onChange={(event) => {

              setStatus(
                event.target.value
              );

              setPage(1);
            }}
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

        </label>

        <button
          type="button"
          onClick={clearFilters}
        >
          Clear Filters
        </button>

      </div>

      {/* SLA ALERTS TABLE */}

      <div className="ins-table-scroll">

        <table className="ins-table">

          <thead>
            <tr>
              <th>Ticket ID</th>
              <th>Subject</th>
              <th>Department</th>
              <th>Assigned Agent</th>
              <th>Priority</th>
              <th>Ticket Status</th>
              {isEscalation && (
                <>
                  <th>Escalation</th>
                  <th>Escalation Reason</th>
                </>
              )}
              <th>SLA Progress</th>
              <th>SLA Deadline (IST)</th>
              <th>Overdue</th>
              <th>SLA Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {pageTickets.map((ticket) => (

              <tr key={ticket.id}>

                <td>

                  <Link
                    to={`/tickets/${ticket.id}`}
                  >

                    {ticket.ticket_number}

                  </Link>

                </td>

                <td>
                  {ticket.subject || "—"}
                </td>

                <td>

                  {ticket.department || "—"}

                  {ticket.sub_department && (
                    <small
                      style={{
                        display: "block",
                      }}
                    >
                      {ticket.sub_department}
                    </small>
                  )}

                </td>

                <td>

                  {ticket.assigned_to_name ||
                    ticket.agent_name ||
                    "Unassigned"}

                </td>

                <td>

                  <strong
                    style={{
                      color:
                        PRIORITY_COLORS[
                          normalizePriority(
                            ticket.priority
                          )
                        ],
                    }}
                  >

                    {ticket.priority || "—"}

                  </strong>

                </td>

                <td>
                  {ticket.status || "—"}
                </td>

                {isEscalation && (
                  <>
                <td>

                  <EscalationLevelCell
                    ticket={ticket}
                  />

                </td>

                <td>

                  {ticket.escalation_reason ||
                    (
                      alertStatus(ticket) === "Breached"
                        ? "SLA Breached"
                        : "—"
                    )}

                  {ticket.escalation_rule_name && (
                    <small
                      style={{
                        display: "block",

                        marginTop: "4px",
                      }}
                    >
                      {ticket.escalation_rule_name}
                    </small>
                  )}

                </td>

                  </>
                )}

                <td>

                  <SLAProgressCell
                    ticket={ticket}
                  />

                </td>

                <td>

                  {timestamp(
                    ticket.sla_deadline
                  )}

                </td>

                <td
                  style={{
                    color:
                      alertStatus(ticket) === "Breached"
                        ? "#dc2626"
                        : undefined,
                  }}
                >

                  {alertStatus(ticket) === "Breached"

                    ? formatOverdue(
                        ticket.overdue_minutes
                      )

                    : "Not overdue"}

                </td>

                <td>

                  <span
                    className={`ins-badge ${
                      alertStatus(ticket) === "Breached"
                        ? "ins-sla-overdue"
                        : "ins-sla-late"
                    }`}
                  >

                    {alertStatus(ticket)}

                  </span>

                </td>

                <td>

                  <Link
                    to={`/tickets/${ticket.id}`}
                    style={{
                      display: "inline-flex",

                      alignItems: "center",

                      gap: "5px",
                    }}
                  >

                    <Eye size={15} />

                    View

                  </Link>

                </td>

              </tr>

            ))}

            {pageTickets.length === 0 && (

              <tr>

                <td colSpan={isEscalation ? 13 : 11}>

                  No {isEscalation ? "escalation" : "SLA alert"} tickets match the selected filters.

                </td>

              </tr>

            )}

          </tbody>

        </table>

      </div>

      {/* PAGINATION */}

      <div className="ins-pagination">

        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() =>
            setPage(currentPage - 1)
          }
        >

          Previous

        </button>

        <span>

          Page {currentPage} of {totalPages}

        </span>

        <button
          type="button"
          disabled={
            currentPage >= totalPages
          }
          onClick={() =>
            setPage(currentPage + 1)
          }
        >

          Next

        </button>

      </div>

    </section>
  );
}

/* ==========================================
   ACTIVE SLA AND ESCALATION REPORT
========================================== */

function ActiveSLAReport({
  isEscalation,
}) {
  const [manualRefresh, setManualRefresh] =
    useState(0);

  const [state, setState] =
    useState({

      tickets: [],

      loading: true,

      loaded: false,

      error: "",

      measuredAt: null,

    });

  /* ======================================
     FETCH CURRENT ALERT SNAPSHOT
  ====================================== */

  useEffect(() => {
    const controller =
      new AbortController();

    async function loadAlerts() {

      setState((previous) => ({

        ...previous,

        loading: true,

        error: "",

      }));

      try {

        const tickets =
          await fetchAllSlaAlerts(
            controller.signal
          );

        if (controller.signal.aborted) {
          return;
        }

        setState({

          tickets,

          loading: false,

          loaded: true,

          error: "",

          measuredAt:
            new Date().toISOString(),

        });

      } catch (err) {

        if (controller.signal.aborted) {
          return;
        }

        setState((previous) => ({

          ...previous,

          loading: false,

          error:
            err.response

              ? errorMessage(err) ||
                "Unable to load SLA alerts."

              : err.message ||
                "Unable to load SLA alerts.",

        }));
      }
    }

    void loadAlerts();

    return () => {
      controller.abort();
    };

  }, [
    manualRefresh,
  ]);

  // The existing API returns current SLA alerts plus matching escalation levels.
  // Escalation view includes only alerts with a valid Level 1/2/3 rule.
  const tickets = isEscalation
    ? state.tickets.filter((ticket) =>
        normalizeEscalationLevel(ticket.escalation_level) !== null
      )
    : state.tickets;

  /* ======================================
     SLA ALERT STATISTICS
  ====================================== */

  const totalAlerts =
    tickets.length;

  const breachedCount = tickets.filter(
    (ticket) =>
      alertStatus(ticket) === "Breached"
  ).length;

  const atRiskCount =
    totalAlerts - breachedCount;

  const escalationCounts = {

    "Level 1": 0,

    "Level 2": 0,

    "Level 3": 0,


  };

  for (const ticket of tickets) {

    const level =
      normalizeEscalationLevel(
        ticket.escalation_level
      );

    if (level) {
      escalationCounts[
        `Level ${level}`
      ] += 1;
    }

  }

  const priorityGroups =
    buildPriorityStats(tickets);

  const priorityChartRows =
    priorityGroups.map((group) => ({

      key: group.priority,

      label: group.priority,

      total: group.total,

      counts: {

        "At Risk":
          group.atRisk,

        Breached:
          group.breached,

      },

    }));

  const escalationChartRows =
    priorityGroups.map((group) => ({

      key: group.priority,

      label: group.priority,

      total: group.total,

      counts: {

        "Level 1":
          group.level1,

        "Level 2":
          group.level2,

        "Level 3":
          group.level3,


      },

    }));

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <section className="ins-card">
        <div className="sd-chart-heading">
          <h2>{isEscalation ? "Escalation Overview" : "Current SLA Overview"}</h2>
          <button
            type="button"
            className="secondary-button"
            disabled={state.loading}
            onClick={() => setManualRefresh((count) => count + 1)}
          >
            <RefreshCw size={15} />
            {state.loading ? "Refreshing..." : isEscalation ? "Refresh Escalations" : "Refresh SLA Alerts"}
          </button>
        </div>
        <p className="sd-chart-note">
          {isEscalation
            ? "Current SLA alerts matching escalation rules within your authorized ticket scope."
            : "Current unresolved SLA alerts within your authorized ticket scope."}
        </p>
        {state.measuredAt && (
          <p className="sd-chart-note">
            Retrieved at {timestamp(state.measuredAt)} IST.
          </p>
        )}
        {state.error && (
          <p className="ins-message" role="alert">
            {state.error}
            {state.loaded ? " Showing the last successfully loaded results." : ""}
          </p>
        )}
        {!state.loaded && state.loading && (
          <p role="status">Loading {isEscalation ? "escalations" : "current SLA alerts"}...</p>
        )}
        {state.loaded && (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "12px",
            marginTop: "16px",
          }}>
            {isEscalation ? (
              <>
                <AlertMetric label="Matching Escalations" value={totalAlerts} color="#2563eb" icon={Siren} />
                <AlertMetric label="Level 1" value={escalationCounts["Level 1"]} color="#ca8a04" icon={Clock} />
                <AlertMetric label="Level 2" value={escalationCounts["Level 2"]} color="#ea580c" icon={AlertTriangle} />
                <AlertMetric label="Level 3" value={escalationCounts["Level 3"]} color="#dc2626" icon={ShieldAlert} />
              </>
            ) : (
              <>
                <AlertMetric label="Total SLA Alerts" value={totalAlerts} color="#2563eb" icon={Siren} />
                <AlertMetric label="At Risk" value={atRiskCount} color="#d97706" icon={AlertTriangle} />
                <AlertMetric label="SLA Breached" value={breachedCount} color="#dc2626" icon={ShieldAlert} />
              </>
            )}
          </div>
        )}
      </section>
      {state.loaded && (
        <>
          <div className="ins-grid">
            <section className="ins-card">
              <h2>{isEscalation ? "Escalation Level Distribution" : "Current SLA Alert Status"}</h2>
              <PieGraph
                title={isEscalation ? "Current matching escalation levels" : "Current SLA alert outcomes"}
                slices={isEscalation
                  ? makeSlices(escalationCounts, ESCALATION_COLORS)
                  : makeSlices({ "At Risk": atRiskCount, Breached: breachedCount }, ALERT_COLORS)}
              />
            </section>
            <section className="ins-card">
              <h2>{isEscalation ? "Escalations by Priority" : "SLA Alerts by Priority"}</h2>
              <ColumnGraph
                title={isEscalation ? "Escalation levels by priority" : "SLA alerts by priority"}
                rows={isEscalation ? escalationChartRows : priorityChartRows}
                colors={isEscalation ? ESCALATION_COLORS : ALERT_COLORS}
              />
            </section>
          </div>
          <PrioritySLASummary groups={priorityGroups} isEscalation={isEscalation} />
          <SLAAlertsTable tickets={tickets} isEscalation={isEscalation} />
          {isEscalation && (
            <p className="sd-chart-note">
              Counts represent the highest applicable escalation rule for each current alert,
              not confirmed notifications. Open Ticket Details to review actual notification records.
            </p>
          )}
        </>
      )}
    </div>
  );
}

// Standalone pages share the same live data source and authorization check.
export function canAccessSLAOperations(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  return Boolean(user && user.is_active !== false && ["admin", "manager"].includes(role));
}

export function SLAOperationsPage({ user, mode }) {
  if (!canAccessSLAOperations(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  const isEscalation = mode === "escalation";
  return (
    <section className="insights">
      <h1>{isEscalation ? "Escalation" : "Current SLA"}</h1>
      <ActiveSLAReport
        key={`${user.id}-${user.role}-${user.department_id}-${user.sub_department_id}-${mode}`}
        isEscalation={isEscalation}
      />
    </section>
  );
}

/* ==========================================
   MAIN SERVICE DESK INSIGHTS COMPONENT
========================================== */

export default function ServiceDeskInsights({ view }) {

  const [range, setRange] =
    useState(initialRange);

  const [dateMode, setDateMode] =
    useState("daily");

  const [period, setPeriod] =
    useState("Daily");

  const [chartType, setChartType] =
    useState("bar");

  const [selectedKey, setSelectedKey] =
    useState("");

  const [page, setPage] =
    useState(1);

  const [reportSearch, setReportSearch] =
    useState("");

  const [reportStatus, setReportStatus] =
    useState("");

  const [reportPriority, setReportPriority] =
    useState("");

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [result, setResult] =
    useState(null);

  const today =
    indiaDateInput(new Date());

  const { start, end } = range;

  const validationError =
    validateRange(start, end);

  const isReports =
    view === "reports";

  const isSla =
    view === "sla-measurement";

  // Reports are filtered and paginated locally across the full date range.
  // Analytics and SLA continue using their existing API behavior.
  const requestPage = isReports ? 1 : page;

  const requestKey = [

    view,

    start,

    end,

    requestPage,

    refreshCount,

  ].join("|");

  /* ======================================
     LOAD REPORT, ANALYTICS OR SLA DATA
  ====================================== */

  useEffect(() => {

    if (validationError) {
      return;
    }

    if (!TITLES[view]) {
      return;
    }

    const controller =
      new AbortController();

    async function loadData() {
      try {

        let data;

        if (isReports) {
          data = await fetchReportTickets(
            start,
            end,
            controller.signal
          );
        } else {
          const params = {
            start,
            end,
          };

          if (view !== "analytics") {
            params.page = requestPage;
          }

          const response = await api.get(
            `/${view}`,
            {
              params,
              signal: controller.signal,
            }
          );

          data = response.data;
        }

        if (controller.signal.aborted) {
          return;
        }

        if (
          !data ||
          typeof data !== "object"
        ) {
          throw new Error(
            "Invalid reporting response."
          );
        }

        /* VALIDATE CHART DATA */

        if (view !== "reports") {

          const chartField =

            view === "sla-measurement"

              ? "daily_outcomes"

              : "daily";

          if (!data[chartField]) {

            setResult({

              key: requestKey,

              error:
                `The ${view} API response is missing "${chartField}".`,

            });

            return;
          }
        }

        /* VALIDATE PAGINATION */

        if (view !== "analytics") {

          if (
            !Array.isArray(data.items) ||
            !Number.isFinite(
              Number(data.total)
            ) ||
            !Number.isFinite(
              Number(data.page_size)
            ) ||
            Number(data.page_size) <= 0
          ) {
            throw new Error(
              "Invalid ticket pagination response."
            );
          }

          const lastPage = Math.max(
            1,

            Math.ceil(
              data.total /
                data.page_size
            )
          );

          if (!isReports && requestPage > lastPage) {

            setPage(lastPage);

            return;
          }
        }

        setResult({

          key: requestKey,

          data,

        });

      } catch (err) {

        if (controller.signal.aborted) {
          return;
        }

        setResult({

          key: requestKey,

          error:
            err.response

              ? errorMessage(err) ||
                "Unable to load reporting data."

              : err.message ||
                "Unable to load reporting data.",

        });
      }
    }

    void loadData();

    return () => {
      controller.abort();
    };

  }, [
    view,
    start,
    end,
    requestPage,
    requestKey,
    validationError,
    isReports,
  ]);

  /* ======================================
     DATE RANGE CHANGE
  ====================================== */

  function updateRange(next) {
    setPage(1);

    setSelectedKey("");

    setRange(next);
  }

  function changeDate(field, value) {

    if (!value || value > today) {
      return;
    }

    if (dateMode === "daily") {

      updateRange({

        start: value,

        end: value,

      });

    } else {

      updateRange({

        ...range,

        [field]: value,

      });

    }
  }

  function changeMode(value) {

    setDateMode(value);

    if (value === "daily") {

      updateRange({

        start: end,

        end,

      });

    }
  }

  function moveDay(offset) {

    const next = shiftDate(
      start,
      offset
    );

    if (next <= today) {

      updateRange({

        start: next,

        end: next,

      });
    }
  }

  function changePeriod(value) {

    setSelectedKey("");

    setPeriod(value);
  }

  const current =

    result?.key === requestKey

      ? result

      : null;

  const data = current?.data;

  const reportStatusOptions = useMemo(
    () => buildReportFilterOptions(
      REPORT_STATUSES,
      isReports ? data?.items || [] : [],
      "status"
    ),
    [isReports, data]
  );

  const reportPriorityOptions = useMemo(
    () => buildReportFilterOptions(
      PRIORITIES,
      isReports ? data?.items || [] : [],
      "priority"
    ),
    [isReports, data]
  );

  const reportFilteredTickets = useMemo(
    () => isReports && data
      ? filterReportTickets(
          data.items,
          reportSearch,
          reportStatus,
          reportPriority
        )
      : [],
    [isReports, data, reportSearch, reportStatus, reportPriority]
  );

  const reportPageData = paginateReportTickets(
    reportFilteredTickets,
    page,
    isReports && data ? data.page_size : 20
  );

  const hasReportFilters = Boolean(
    reportSearch.trim() || reportStatus || reportPriority
  );

  useEffect(() => {
    if (isReports && data && page !== reportPageData.currentPage) {
      setPage(reportPageData.currentPage);
    }
  }, [isReports, data, page, reportPageData.currentPage]);

  function clearReportFilters() {
    setReportSearch("");
    setReportStatus("");
    setReportPriority("");
    setPage(1);
  }

  const reportControlStyle = {
    boxSizing: "border-box",
    height: "40px",
    minHeight: "40px",
    minWidth: 0,
    margin: 0,
    border: "1px solid #dbe3ef",
    borderRadius: "9px",
    backgroundColor: "#ffffff",
    color: "#334155",
    fontFamily: "inherit",
    fontSize: "12px",
    fontWeight: 500,
  };

  const reportSelectStyle = {
    ...reportControlStyle,
    width: "150px",
    maxWidth: "100%",
    padding: "0 12px",
    flex: "0 1 150px",
    cursor: "pointer",
  };

  /* ======================================
     MAIN PAGE RENDER
  ====================================== */

  return (
    <section className="insights">

      <h1>
        {TITLES[view] || "Service Desk Insights"}
      </h1>

      {/* ==================================
          DATE FILTERS
      ================================== */}

      <div className="ins-filters ins-compact-filters">

        <label>

          Date Filter (IST)

          <select
            value={dateMode}
            onChange={(event) =>
              changeMode(
                event.target.value
              )
            }
          >

            <option value="daily">
              Daily
            </option>

            <option value="range">
              Date Range
            </option>

          </select>

        </label>

        {/* FROM DATE */}

        <label>

          {dateMode === "daily"

            ? "Select Date"

            : "From Date"}

          <span className="ins-day-navigation">

            {dateMode === "daily" && (

              <button
                type="button"
                aria-label="Previous day"
                onClick={() =>
                  moveDay(-1)
                }
              >
                <ChevronLeft size={16} />
              </button>

            )}

            <input
              type="date"
              value={start}
              max={
                dateMode === "daily"
                  ? today
                  : end
              }
              onChange={(event) =>
                changeDate(
                  "start",
                  event.target.value
                )
              }
            />

            {dateMode === "daily" && (

              <button
                type="button"
                aria-label="Next day"
                disabled={start >= today}
                onClick={() =>
                  moveDay(1)
                }
              >
                <ChevronRight size={16} />
              </button>

            )}

          </span>

        </label>

        {/* TO DATE */}

        {dateMode === "range" && (

          <label>

            To Date

            <input
              type="date"
              value={end}
              min={start}
              max={today}
              onChange={(event) =>
                changeDate(
                  "end",
                  event.target.value
                )
              }
            />

          </label>

        )}

        {/* TODAY BUTTON */}

        <button
          type="button"
          onClick={() =>
            updateRange(initialRange())
          }
        >

          Today

        </button>

        {/* REFRESH BUTTON */}

        <button
          type="button"
          disabled={Boolean(validationError)}
          onClick={() =>
            setRefreshCount(
              (count) => count + 1
            )
          }
        >

          <RefreshCw
            size={16}
            aria-hidden="true"
          />

          Refresh

        </button>

      </div>

      {/* ==================================
          DATE-FILTERED REPORTING DATA
      ================================== */}

      {validationError ? (

        <p
          className="ins-message"
          role="alert"
        >

          {validationError}

        </p>

      ) : current?.error ? (

        <p
          className="ins-message"
          role="alert"
        >

          {current.error}

        </p>

      ) : !data ? (

        <p
          className="ins-message"
          role="status"
        >

          Loading…

        </p>

      ) : isReports ? (

        /* REPORTS */

        <TicketTable
          data={reportPageData}
          page={reportPageData.currentPage}
          onPage={setPage}
          emptyMessage={hasReportFilters
            ? "No tickets match your search or filters."
            : "No tickets found for the selected dates."}
          toolbar={
            <>
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  flex: "1 1 220px",
                  maxWidth: "280px",
                  minWidth: 0,
                }}
              >
                <Search
                  size={16}
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#64748b",
                    pointerEvents: "none",
                  }}
                />

                <input
                  type="search"
                  aria-label="Search report tickets"
                  placeholder="Search tickets..."
                  value={reportSearch}
                  style={{
                    ...reportControlStyle,
                    width: "100%",
                    padding: "0 12px 0 36px",
                  }}
                  onChange={(event) => {
                    setReportSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <select
                aria-label="Filter reports by priority"
                value={reportPriority}
                style={reportSelectStyle}
                onChange={(event) => {
                  setReportPriority(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Priorities</option>

                {reportPriority && !reportPriorityOptions.includes(reportPriority) && (
                  <option value={reportPriority}>{reportPriority}</option>
                )}

                {reportPriorityOptions.map((priority) => (
                  <option key={priority} value={priority}>{priority}</option>
                ))}
              </select>

              <select
                aria-label="Filter reports by status"
                value={reportStatus}
                style={reportSelectStyle}
                onChange={(event) => {
                  setReportStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>

                {reportStatus && !reportStatusOptions.includes(reportStatus) && (
                  <option value={reportStatus}>{reportStatus}</option>
                )}

                {reportStatusOptions.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>

              {hasReportFilters && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={clearReportFilters}
                  style={{
                    ...reportControlStyle,
                    padding: "0 13px",
                    whiteSpace: "nowrap",
                    cursor: "pointer",
                  }}
                >
                  Clear Filters
                </button>
              )}
            </>
          }
          action={

            <ReportExport
              key={JSON.stringify([requestKey, reportSearch, reportStatus, reportPriority])}
              start={start}
              end={end}
              tickets={reportFilteredTickets}
            />

          }
        />

      ) : (

        <>

          {/* SLA SUMMARY / ANALYTICS TOTAL */}

          {isSla ? (

            <SlaSummary
              data={data}
            />

          ) : (

            <section className="ins-card ins-total">

              <span>

                Tickets created in selected range

              </span>

              <strong>

                {data.total}

              </strong>

            </section>

          )}

          {/* PERIOD CHART */}

          <PeriodChart
            view={view}
            data={data}
            period={period}
            onPeriod={changePeriod}
            chartType={chartType}
            onChartType={setChartType}
            selectedKey={selectedKey}
            onSelectKey={setSelectedKey}
          />

          {/* SLA TABLE / ANALYTICS BREAKDOWN */}

          {isSla ? (

            <TicketTable
              data={data}
              isSla={true}
              page={page}
              onPage={setPage}
            />

          ) : (

            <AnalyticsBreakdown
              data={data}
            />

          )}

        </>

      )}

    </section>
  );
}