import React, {
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  Monitor,
  ArrowRight,
  ArrowUpRight,
  Users,
  UserCheck,
  UserPlus,
  Building2,
  RefreshCw,
  Activity,
  BarChart3,
  ChartPie,
  TrendingUp,
  CalendarDays,
  ShieldCheck,
  Clock,
  AlertCircle,
  Layers,
  Ticket,
} from "lucide-react";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Line,
  LineChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  AdminTicketNotificationBar,
} from "../components/TicketNotificationBar";

import api, { errorMessage } from "../api";

import "./AdminDashboard.css";

import { OrganizationManagement } from "./OrganizationManagement.jsx";

/* =========================================
   PERIODS
========================================= */

const PERIODS = [
  {
    key: "daily",
    label: "Daily",
    description: "Last 7 days",
  },
  {
    key: "weekly",
    label: "Weekly",
    description:
      "Last 8 weeks · Monday of each week",
  },
  {
    key: "monthly",
    label: "Monthly",
    description: "Last 12 months",
  },
  {
    key: "yearly",
    label: "Yearly",
    description: "All years",
  },
];

/* =========================================
   CHART TYPES
========================================= */

const CHART_TYPES = [
  { key: "area", label: "Area" },
  { key: "bar", label: "Bar" },
  { key: "line", label: "Line" },
];

/* =========================================
   CHART COLORS
========================================= */

const CHART_COLORS = [
  "#4f46e5",
  "#8b5cf6",
  "#0891b2",
  "#059669",
  "#f59e0b",
  "#e11d48",
  "#2563eb",
  "#14b8a6",
];

const PRIORITY_COLORS = {
  critical: "#e11d48",
  urgent: "#dc2626",
  high: "#f97316",
  medium: "#eab308",
  normal: "#4f46e5",
  low: "#059669",
};

const AXIS_STYLE = {
  fill: "#64748b",
  fontSize: 11,
  fontWeight: 500,
};

/* =========================================
   HELPERS
========================================= */

function formatNumber(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return Number(value).toLocaleString("en-IN");
}

function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];

  return rows.map((row) => ({
    ...row,
    name: String(row.name ?? "Unknown"),
    count: Math.max(0, Number(row.count) || 0),
  }));
}

function getTotal(rows) {
  return rows.reduce(
    (sum, row) => sum + row.count,
    0
  );
}

/* =========================================
   DEPARTMENT EMPLOYEE COUNTS
========================================= */

function getDepartmentEmployees(
  departments,
  users
) {
  const counts = new Map();

  for (const user of users) {
    const key = String(user.department_id);

    counts.set(
      key,
      (counts.get(key) || 0) + 1
    );
  }

  const rows = departments.map((department) => {
    const key = String(department.id);

    const count = counts.get(key) || 0;

    counts.delete(key);

    return {
      id: department.id,
      name: department.name,
      count,
    };
  });

  const unassigned = Array.from(
    counts.values()
  ).reduce(
    (sum, count) => sum + count,
    0
  );

  if (unassigned > 0) {
    rows.push({
      id: null,
      name: "Unassigned",
      count: unassigned,
    });
  }

  return rows;
}

/* =========================================
   CUSTOM CHART TOOLTIP
========================================= */

function CustomTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const title =
    label ?? payload[0]?.payload?.name;

  return (
    <div className="ad-chart-tooltip">

      <strong>{title}</strong>

      {payload.map((item, index) => (
        <div
          className="ad-tooltip-row"
          key={`${item.name}-${index}`}
        >
          <span
            className="ad-tooltip-dot"
            style={{
              background:
                item.payload?.color ||
                item.color ||
                "#4f46e5",
            }}
          />

          <span>{item.name}</span>

          <b>{formatNumber(item.value)}</b>
        </div>
      ))}

    </div>
  );
}

/* =========================================
   EMPTY STATE
========================================= */

function EmptyState({
  message = "No data available.",
}) {
  return (
    <div className="ad-empty-state">

      <span className="ad-empty-icon">
        <BarChart3 size={28} />
      </span>

      <strong>No data available</strong>

      <p>{message}</p>

    </div>
  );
}

/* =========================================
   CHART MESSAGE
========================================= */

function ChartMessage({
  error,
  loading,
  children,
}) {
  if (error) {
    return (
      <div
        className="ad-chart-error"
        role="alert"
      >
        <AlertCircle size={19} />

        <span>{error}</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className="ad-chart-loading"
        role="status"
      >
        <div className="ad-spinner" />

        <span>Loading chart data…</span>
      </div>
    );
  }

  return children;
}

/* =========================================
   KPI CARD
========================================= */

function KpiCard({
  title,
  value,
  description,
  icon: Icon,
  color,
  percentage,
}) {
  return (
    <article
      className={`ad-kpi-card ${color}`}
    >
      <div className="ad-kpi-top">

        <span className="ad-kpi-icon">
          <Icon size={23} />
        </span>

        <span className="ad-kpi-decoration">
          <Activity size={18} />
        </span>

      </div>

      <p className="ad-kpi-label">
        {title}
      </p>

      <h2 className="ad-kpi-value">
        {formatNumber(value)}
      </h2>

      <p className="ad-kpi-description">
        {description}
      </p>

      {percentage !== undefined &&
        percentage !== null && (
          <div className="ad-kpi-progress">

            <div
              className="ad-kpi-progress-fill"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, percentage)
                )}%`,
              }}
            />

          </div>
        )}

    </article>
  );
}

/* =========================================
   PANEL HEADING
========================================= */

function PanelHeading({
  title,
  description,
  icon: Icon,
  children,
}) {
  return (
    <div className="ad-panel-heading">

      <div className="ad-panel-title-group">

        {Icon && (
          <span className="ad-panel-icon">
            <Icon size={21} />
          </span>
        )}

        <div>

          <h3>{title}</h3>

          {description && (
            <p>{description}</p>
          )}

        </div>

      </div>

      {children}

    </div>
  );
}

/* =========================================
   DEPARTMENT BAR CHART
========================================= */

function DepartmentBarChart({
  rows,
  color,
  valueLabel,
}) {
  const gradientId = useId().replace(/:/g, "");

  const sortedRows = useMemo(
    () =>
      [...normalizeRows(rows)].sort(
        (a, b) => b.count - a.count
      ),
    [rows]
  );

  if (sortedRows.length === 0) {
    return (
      <EmptyState
        message="No department records found."
      />
    );
  }

  const height = Math.max(
    230,
    sortedRows.length * 48 + 35
  );

  return (
    <div className="ad-department-chart-scroll">

      <div
        className="ad-chart-container"
        style={{ height }}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <BarChart
            data={sortedRows}
            layout="vertical"
            margin={{
              top: 8,
              right: 40,
              bottom: 8,
              left: 0,
            }}
          >
            <defs>

              <linearGradient
                id={gradientId}
                x1="0"
                y1="0"
                x2="1"
                y2="0"
              >
                <stop
                  offset="0%"
                  stopColor={color}
                  stopOpacity={0.65}
                />

                <stop
                  offset="100%"
                  stopColor={color}
                  stopOpacity={1}
                />
              </linearGradient>

            </defs>

            <CartesianGrid
              stroke="#e2e8f0"
              strokeDasharray="4 4"
              horizontal={false}
            />

            <XAxis
              type="number"
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={AXIS_STYLE}
              domain={[
                0,
                (max) => Math.max(1, max),
              ]}
            />

            <YAxis
              type="category"
              dataKey="name"
              width={110}
              interval={0}
              axisLine={false}
              tickLine={false}
              tick={AXIS_STYLE}
              tickFormatter={(name) =>
                name.length > 16
                  ? `${name.slice(0, 14)}…`
                  : name
              }
            />

            <Tooltip
              content={<CustomTooltip />}
              cursor={{
                fill: "rgba(99,102,241,0.05)",
                radius: 8,
              }}
            />

            <Bar
              dataKey="count"
              name={valueLabel}
              fill={`url(#${gradientId})`}
              radius={[0, 9, 9, 0]}
              maxBarSize={24}
              animationDuration={1000}
              animationEasing="ease-out"
              background={{
                fill: "#f1f5f9",
                radius: 9,
              }}
              label={{
                position: "right",
                fill: "#334155",
                fontSize: 12,
                fontWeight: 700,
              }}
            />

          </BarChart>
        </ResponsiveContainer>
      </div>

    </div>
  );
}

/* =========================================
   TICKET TREND CHART
========================================= */

function TicketTrendChart({
  rows,
  chartType,
}) {
  const gradientId = useId().replace(/:/g, "");

  const data = normalizeRows(rows);

  if (!data.length) {
    return (
      <EmptyState
        message="No ticket trends for this period."
      />
    );
  }

  const ChartComponent =
    chartType === "bar"
      ? BarChart
      : chartType === "line"
      ? LineChart
      : AreaChart;

  return (
    <div className="ad-trend-chart">

      <ResponsiveContainer
        width="100%"
        height="100%"
      >
        <ChartComponent
          data={data}
          margin={{
            top: 20,
            right: 18,
            bottom: 8,
            left: 0,
          }}
        >
          <defs>

            <linearGradient
              id={`${gradientId}-area`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="0%"
                stopColor="#6366f1"
                stopOpacity={0.38}
              />

              <stop
                offset="100%"
                stopColor="#8b5cf6"
                stopOpacity={0.015}
              />
            </linearGradient>

            <linearGradient
              id={`${gradientId}-bar`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="0%"
                stopColor="#8b5cf6"
              />

              <stop
                offset="100%"
                stopColor="#4f46e5"
              />
            </linearGradient>

          </defs>

          <CartesianGrid
            stroke="#e2e8f0"
            strokeDasharray="4 5"
            vertical={false}
          />

          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={AXIS_STYLE}
            minTickGap={14}
            tickMargin={12}
          />

          <YAxis
            width={42}
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={AXIS_STYLE}
            domain={[
              0,
              (max) => Math.max(1, max),
            ]}
          />

          <Tooltip
            content={<CustomTooltip />}
            cursor={
              chartType === "bar"
                ? {
                    fill:
                      "rgba(99,102,241,0.06)",
                  }
                : {
                    stroke: "#a5b4fc",
                    strokeDasharray: "5 5",
                  }
            }
          />

          {/* AREA CHART */}

          {chartType === "area" && (
            <Area
              type="monotone"
              dataKey="count"
              name="Tickets created"
              stroke="#4f46e5"
              strokeWidth={3}
              fill={`url(#${gradientId}-area)`}
              dot={{
                r: 3,
                fill: "#ffffff",
                stroke: "#4f46e5",
                strokeWidth: 2,
              }}
              activeDot={{
                r: 6,
                fill: "#4f46e5",
                stroke: "#ffffff",
                strokeWidth: 3,
              }}
              animationDuration={1100}
            />
          )}

          {/* BAR CHART */}

          {chartType === "bar" && (
            <Bar
              dataKey="count"
              name="Tickets created"
              fill={`url(#${gradientId}-bar)`}
              radius={[9, 9, 0, 0]}
              maxBarSize={42}
              animationDuration={900}
            />
          )}

          {/* LINE CHART */}

          {chartType === "line" && (
            <Line
              type="monotone"
              dataKey="count"
              name="Tickets created"
              stroke="#4f46e5"
              strokeWidth={3}
              dot={{
                r: 4,
                fill: "#ffffff",
                stroke: "#4f46e5",
                strokeWidth: 2,
              }}
              activeDot={{
                r: 7,
                fill: "#4f46e5",
                stroke: "#ffffff",
                strokeWidth: 3,
              }}
              animationDuration={1000}
            />
          )}

        </ChartComponent>
      </ResponsiveContainer>

    </div>
  );
}

/* =========================================
   PRIORITY DONUT CHART
========================================= */

function PriorityPieChart({ rows }) {
  const slices = normalizeRows(rows).map(
    (row, index) => ({
      ...row,
      color:
        PRIORITY_COLORS[
          row.name.toLowerCase().trim()
        ] ||
        CHART_COLORS[
          index % CHART_COLORS.length
        ],
    })
  );

  const total = getTotal(slices);

  if (!total) {
    return (
      <EmptyState
        message="No tickets available for priority analysis."
      />
    );
  }

  return (
    <div className="ad-priority-content">

      <div className="ad-donut-wrapper">

        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <PieChart>

            <Pie
              data={slices.filter(
                (row) => row.count > 0
              )}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="58%"
              outerRadius="82%"
              paddingAngle={3}
              cornerRadius={7}
              stroke="none"
              animationDuration={1200}
            >
              {slices
                .filter((row) => row.count > 0)
                .map((row, index) => (
                  <Cell
                    key={`${row.name}-${index}`}
                    fill={row.color}
                  />
                ))}
            </Pie>

            <Tooltip
              content={<CustomTooltip />}
            />

          </PieChart>
        </ResponsiveContainer>

        <div className="ad-donut-center">

          <strong>
            {formatNumber(total)}
          </strong>

          <span>Total Tickets</span>

        </div>

      </div>

      {/* PRIORITY BREAKDOWN */}

      <div className="ad-priority-list">

        {slices.map((row, index) => {
          const percentage =
            (row.count / total) * 100;

          return (
            <div
              className="ad-priority-row"
              key={`${row.name}-${index}`}
            >
              <div className="ad-priority-info">

                <span
                  className="ad-priority-dot"
                  style={{
                    background: row.color,
                  }}
                />

                <span className="ad-priority-name">
                  {row.name}
                </span>

                <strong>
                  {formatNumber(row.count)}
                </strong>

                <small>
                  {percentage.toFixed(1)}%
                </small>

              </div>

              <div className="ad-priority-track">

                <div
                  className="ad-priority-fill"
                  style={{
                    width: `${percentage}%`,
                    background: row.color,
                  }}
                />

              </div>

            </div>
          );
        })}

      </div>

    </div>
  );
}

/* =========================================
   EMPLOYEE ACTIVATION OVERVIEW
========================================= */

function ActivationOverview({
  active,
  pending,
  total,
}) {
  const activeRate =
    total > 0
      ? (active / total) * 100
      : 0;

  const pendingRate =
    total > 0
      ? (pending / total) * 100
      : 0;

  return (
    <div className="ad-activation-content">

      <div className="ad-activation-main">

        <div>

          <span>Activation rate</span>

          <h2>
            {activeRate.toFixed(1)}%
          </h2>

        </div>

        <span className="ad-activation-icon">
          <ShieldCheck size={30} />
        </span>

      </div>

      <div className="ad-activation-track">

        <div
          className="ad-activation-active"
          style={{
            width: `${activeRate}%`,
          }}
        />

        <div
          className="ad-activation-pending"
          style={{
            width: `${pendingRate}%`,
          }}
        />

      </div>

      <div className="ad-activation-legend">

        <div>

          <span className="ad-legend-dot green" />

          <span>Active employees</span>

          <strong>
            {formatNumber(active)}
          </strong>

        </div>

        <div>

          <span className="ad-legend-dot orange" />

          <span>Pending activation</span>

          <strong>
            {formatNumber(pending)}
          </strong>

        </div>

      </div>

    </div>
  );
}

/* =========================================
   MAIN ADMIN DASHBOARD
========================================= */

export default function AdminDashboard() {
  const [departments, setDepartments] =
    useState(null);

  const [users, setUsers] =
    useState(null);

  const [charts, setCharts] =
    useState(null);

  const [departmentError, setDepartmentError] =
    useState("");

  const [userError, setUserError] =
    useState("");

  const [chartError, setChartError] =
    useState("");

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [refreshing, setRefreshing] =
    useState(true);

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const [period, setPeriod] =
    useState("daily");

  const [chartType, setChartType] =
    useState("area");

  /* =====================================
     LOAD DASHBOARD DATA
  ===================================== */

  useEffect(() => {
    const controller = new AbortController();

    async function load(
      url,
      setData,
      setError,
      fallbackMessage
    ) {
      setError("");

      try {
        const { data } = await api.get(url, {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setData(data);
        }

        return true;

      } catch (error) {

        if (!controller.signal.aborted) {
          setError(
            errorMessage(error) ||
              fallbackMessage
          );
        }

        return false;
      }
    }

    async function loadDashboard() {
      setRefreshing(true);

      const results = await Promise.all([

        load(
          "/admin/departments",
          setDepartments,
          setDepartmentError,
          "Unable to load departments."
        ),

        load(
          "/admin/users",
          setUsers,
          setUserError,
          "Unable to load employee accounts."
        ),

        load(
          "/admin/ticket-charts",
          setCharts,
          setChartError,
          "Unable to load ticket charts."
        ),

      ]);

      if (!controller.signal.aborted) {
        setRefreshing(false);

        if (results.every(Boolean)) {
          setLastUpdated(new Date());
        }
      }
    }

    void loadDashboard();

    return () => controller.abort();

  }, [refreshCount]);

  /* =====================================
     DASHBOARD COUNTS
  ===================================== */

  const activeEmployees = users?.filter(
    (user) => user.is_active
  ).length;

  const pendingEmployees = users?.filter(
    (user) => !user.is_active
  ).length;

  const activePercentage =
    users?.length > 0
      ? (activeEmployees / users.length) * 100
      : 0;

  const pendingPercentage =
    users?.length > 0
      ? (pendingEmployees / users.length) * 100
      : 0;

  const employeeRows = useMemo(
    () =>
      departments && users
        ? getDepartmentEmployees(
            departments,
            users
          )
        : [],
    [departments, users]
  );

  const departmentTicketRows = normalizeRows(
    charts?.department_tickets
  );

  const priorityRows = normalizeRows(
    charts?.priority_tickets
  );

  const selectedPeriod =
    PERIODS.find(
      (item) => item.key === period
    ) || PERIODS[0];

  const trendRows = normalizeRows(
    charts?.trends?.[period]
  );

  const trendTotal = getTotal(trendRows);

  const totalTickets = getTotal(priorityRows);

  const departmentTicketTotal = getTotal(
    departmentTicketRows
  );

  /* =====================================
     RENDER DASHBOARD
  ===================================== */

  return (
    <div className="admin-dashboard ad-dashboard">

      {/* =================================
          PREMIUM WELCOME BANNER
      ================================= */}

      <section className="ad-welcome">

        <div className="ad-welcome-content">

          <div className="ad-eyebrow">

            <ShieldCheck size={15} />

            SYSTEM ADMINISTRATION

          </div>

          <h1>System Admin Dashboard</h1>

          <p>
            Monitor employees, departments,
            IT assets and service desk
            performance across RPPL.
          </p>

          <div className="ad-welcome-meta">

            <span>

              <CalendarDays size={15} />

              {new Date().toLocaleDateString(
                "en-IN",
                {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                }
              )}

            </span>

            <span>

              <Clock size={15} />

              {refreshing
                ? "Refreshing dashboard…"
                : lastUpdated
                ? `Last updated ${lastUpdated.toLocaleTimeString(
                    "en-IN",
                    {
                      timeZone: "Asia/Kolkata",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )} IST`
                : "Not yet updated"}

            </span>

          </div>

        </div>

        {/* REFRESH DASHBOARD */}

        <div className="ad-welcome-actions">

          <span className="ad-welcome-icon">

            <Layers
              size={52}
              strokeWidth={1.4}
            />

          </span>

          <button
            type="button"
            className="ad-refresh-button"
            disabled={refreshing}
            aria-busy={refreshing}
            onClick={() =>
              setRefreshCount(
                (value) => value + 1
              )
            }
          >
            <RefreshCw
              size={17}
              className={
                refreshing ? "ad-spinning" : ""
              }
            />

            {refreshing
              ? "Refreshing…"
              : "Refresh Dashboard"}

          </button>

        </div>

      </section>

      {/* =================================
          ERROR MESSAGES
      ================================= */}

      {[
        departmentError,
        userError,
        chartError,
      ]
        .filter(Boolean)
        .map((message, index) => (
          <div
            className="ad-chart-error"
            role="alert"
            key={index}
          >
            <AlertCircle size={18} />

            {message}

          </div>
        ))}

      {/* =================================
          ADMIN NOTIFICATIONS
      ================================= */}

      <AdminTicketNotificationBar />

      {/* =================================
          WORKFORCE OVERVIEW
      ================================= */}

      <div className="ad-section-heading">

        <div>

          <h2>Workforce Overview</h2>

          <p>
            Employee accounts and department
            statistics
          </p>

        </div>

        <span className="ad-section-icon">

          <Activity size={20} />

        </span>

      </div>

      {/* =================================
          KPI CARDS
      ================================= */}

      <div className="ad-kpi-grid">

        <KpiCard
          title="Total Employees"
          value={
            userError ? null : users?.length
          }
          description="Registered employee accounts"
          icon={Users}
          color="indigo"
        />

        <KpiCard
          title="Active Employees"
          value={
            userError ? null : activeEmployees
          }
          description={
            users && !userError
              ? `${activePercentage.toFixed(
                  1
                )}% of employee accounts`
              : "Activated accounts"
          }
          icon={UserCheck}
          color="green"
          percentage={
            users && !userError
              ? activePercentage
              : null
          }
        />

        <KpiCard
          title="Pending Activation"
          value={
            userError ? null : pendingEmployees
          }
          description="Accounts marked inactive"
          icon={UserPlus}
          color="orange"
          percentage={
            users && !userError
              ? pendingPercentage
              : null
          }
        />

        <KpiCard
          title="Departments"
          value={
            departmentError
              ? null
              : departments?.length
          }
          description="Registered departments"
          icon={Building2}
          color="purple"
        />

      </div>

      {/* =================================
          QUICK ACCESS
      ================================= */}

      <section className="ad-panel ad-quick-panel">

        <PanelHeading
          title="Quick Access"
          description="Frequently used administration tools"
          icon={Layers}
        />

        <Link
          to="/it-assets?view=register"
          className="ad-quick-link"
        >
          <span className="ad-quick-icon">

            <Monitor size={26} />

          </span>

          <span className="ad-quick-text">

            <strong>
              View Asset Register
            </strong>

            <small>
              Site-wise IT assets, employee
              allocations and asset counts
            </small>

          </span>

          <span className="ad-quick-arrow">

            <ArrowUpRight size={20} />

          </span>

        </Link>

      </section>

      {/* =================================
          SERVICE DESK ANALYTICS
      ================================= */}

      <div className="ad-section-heading">

        <div>

          <h2>Service Desk Analytics</h2>

          <p>
            Ticket distribution and operational
            performance
          </p>

        </div>

        <span className="ad-section-icon">

          <TrendingUp size={20} />

        </span>

      </div>

      {/* =================================
          TREND AND PRIORITY CHARTS
      ================================= */}

      <div className="ad-analytics-grid">

        {/* TICKET CREATION TREND */}

        <section className="ad-panel ad-trend-panel">

          <PanelHeading
            title="Ticket Creation Trend"
            description={
              `${selectedPeriod.description} · IST`
            }
            icon={TrendingUp}
          >
            <div className="ad-chart-total">

              <strong>
                {charts && !chartError
                  ? formatNumber(trendTotal)
                  : "—"}
              </strong>

              <span>Tickets created</span>

            </div>

          </PanelHeading>

          {/* CHART CONTROLS */}

          <div className="ad-chart-controls">

            {/* PERIOD FILTERS */}

            <div
              className="ad-segmented-control"
              role="group"
              aria-label="Ticket trend period"
            >
              {PERIODS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={
                    period === item.key
                  }
                  className={
                    period === item.key
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setPeriod(item.key)
                  }
                >
                  {item.label}
                </button>
              ))}

            </div>

            {/* CHART TYPE FILTERS */}

            <div
              className="ad-segmented-control ad-chart-type"
              role="group"
              aria-label="Chart type"
            >
              {CHART_TYPES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={
                    chartType === item.key
                  }
                  className={
                    chartType === item.key
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setChartType(item.key)
                  }
                >
                  {item.label}
                </button>
              ))}

            </div>

          </div>

          <ChartMessage
            loading={charts === null}
            error={
              chartError &&
              "Ticket trends are unavailable."
            }
          >
            <TicketTrendChart
              rows={trendRows}
              chartType={chartType}
            />

          </ChartMessage>

        </section>

        {/* =================================
            PRIORITY DONUT CHART
        ================================= */}

        <section className="ad-panel ad-priority-panel">

          <PanelHeading
            title="Tickets by Priority"
            description="Priority distribution"
            icon={ChartPie}
          />

          <ChartMessage
            loading={charts === null}
            error={
              chartError &&
              "Ticket priority counts are unavailable."
            }
          >
            <PriorityPieChart
              rows={priorityRows}
            />

          </ChartMessage>

        </section>

      </div>

      {/* =================================
          DEPARTMENT CHARTS
      ================================= */}

      <div className="ad-department-grid">

        {/* TICKETS BY DEPARTMENT */}

        <section className="ad-panel">

          <PanelHeading
            title="Tickets by Department"
            description="Department-wise ticket volume"
            icon={Ticket}
          >
            <div className="ad-chart-total">

              <strong>
                {charts && !chartError
                  ? formatNumber(
                      departmentTicketTotal
                    )
                  : "—"}
              </strong>

              <span>Total tickets</span>

            </div>

          </PanelHeading>

          <ChartMessage
            loading={charts === null}
            error={
              chartError &&
              "Department ticket counts are unavailable."
            }
          >
            <DepartmentBarChart
              rows={departmentTicketRows}
              color="#6366f1"
              valueLabel="Tickets"
            />

          </ChartMessage>

        </section>

        {/* EMPLOYEES BY DEPARTMENT */}

        <section className="ad-panel">

          <PanelHeading
            title="Employees by Department"
            description="Workforce distribution"
            icon={Users}
          >
            <div className="ad-chart-total green">

              <strong>
                {users && !userError
                  ? formatNumber(users.length)
                  : "—"}
              </strong>

              <span>Total employees</span>

            </div>

          </PanelHeading>

          <ChartMessage
            loading={
              departments === null ||
              users === null
            }
            error={
              (departmentError || userError) &&
              "Department employee counts are unavailable."
            }
          >
            <DepartmentBarChart
              rows={employeeRows}
              color="#0d9488"
              valueLabel="Employees"
            />

          </ChartMessage>

        </section>

      </div>

      {/* =================================
          ACTIVATION AND TICKET SUMMARY
      ================================= */}

      <div className="ad-department-grid">

        {/* EMPLOYEE ACTIVATION */}

        <section className="ad-panel">

          <PanelHeading
            title="Employee Activation"
            description="Account activation overview"
            icon={ShieldCheck}
          />

          <ChartMessage
            loading={users === null}
            error={userError}
          >
            <ActivationOverview
              active={activeEmployees ?? 0}
              pending={pendingEmployees ?? 0}
              total={users?.length ?? 0}
            />

          </ChartMessage>

        </section>

        {/* TICKET OVERVIEW */}

        <section className="ad-panel">

          <PanelHeading
            title="Ticket Overview"
            description="Service desk ticket summary"
            icon={Ticket}
          />

          <ChartMessage
            loading={charts === null}
            error={chartError}
          >
            <div className="ad-ticket-summary">

              <div className="ad-summary-item">

                <span className="ad-summary-icon indigo">

                  <Ticket size={23} />

                </span>

                <div>

                  <small>
                    Tickets in priority breakdown
                  </small>

                  <strong>
                    {formatNumber(totalTickets)}
                  </strong>

                </div>

                <ArrowRight size={17} />

              </div>

              <div className="ad-summary-item">

                <span className="ad-summary-icon purple">

                  <TrendingUp size={23} />

                </span>

                <div>

                  <small>
                    {selectedPeriod.label} ticket creation
                  </small>

                  <strong>
                    {formatNumber(trendTotal)}
                  </strong>

                </div>

                <ArrowRight size={17} />

              </div>

            </div>

          </ChartMessage>

        </section>

      </div>

      <OrganizationManagement />

    </div>
  );
}