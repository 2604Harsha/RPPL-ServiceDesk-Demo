import React, {
  useEffect,
  useMemo,
  useState,
  useId,
} from "react";

import {
  Users,
  UserCheck,
  Ticket,
  CheckCircle,
  Clock,
  AlertCircle,
  TrendingUp,
  RefreshCw,
  Download,
  Search,
  Building2,
  Star,
  Eye,
  X,
} from "lucide-react";

import { Link } from "react-router-dom";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LabelList,
} from "recharts";

import * as XLSX from "xlsx";

import api, { errorMessage } from "../api";

import "./AgentPerformance.css";

/* =========================================
   CHART COLORS
========================================= */

const CHART_COLORS = {
  assigned: "#4f46e5",
  completed: "#059669",
  pending: "#d97706",
};

const CHART_TICK = {
  fill: "#64748b",
  fontSize: 11,
  fontWeight: 500,
};

/* =========================================
   HELPERS
========================================= */

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatPercentage(value) {
  return value == null
    ? "—"
    : `${Number(value).toFixed(1)}%`;
}

function formatHours(value) {
  return value == null
    ? "—"
    : `${Number(value).toFixed(1)} hrs`;
}

function formatRating(value) {
  return value == null
    ? "—"
    : Number(value).toFixed(1);
}

function toCount(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, number)
    : 0;
}

/* =========================================
   DYNAMIC CHART AXIS
========================================= */

function getChartAxis(
  data,
  keys,
  stacked = false
) {
  const values = data.map((item) => {
    const counts = keys.map((key) =>
      toCount(item[key])
    );

    return stacked
      ? counts.reduce(
        (total, value) => total + value,
        0
      )
      : Math.max(0, ...counts);
  });

  const maximum = Math.max(0, ...values);

  const step = Math.max(
    1,
    Math.ceil(maximum / 5)
  );

  const upper = Math.max(
    2,
    Math.ceil((maximum + 1) / step) * step
  );

  const ticks = Array.from(
    {
      length: Math.floor(upper / step) + 1,
    },
    (_, index) => index * step
  );

  return {
    domain: [0, upper],
    ticks,
  };
}

/* =========================================
   REDUCED MOTION
========================================= */

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
  );

  useEffect(() => {
    const media = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    function handleChange(event) {
      setReduced(event.matches);
    }

    media.addEventListener(
      "change",
      handleChange
    );

    return () => {
      media.removeEventListener(
        "change",
        handleChange
      );
    };
  }, []);

  return reduced;
}

/* =========================================
   PERFORMANCE CARD
========================================= */

function PerformanceCard({
  title,
  value,
  icon: Icon,
  color,
  description,
}) {
  return (
    <article className={`ap-card ${color}`}>

      <div className="ap-card-top">

        <span className="ap-card-icon">
          <Icon size={23} />
        </span>

        <TrendingUp
          size={17}
          className="ap-card-decoration"
        />

      </div>

      <p>{title}</p>

      <h2>{value}</h2>

      <small>{description}</small>

    </article>
  );
}

/* =========================================
   CUSTOM CHART TOOLTIP
========================================= */

function PerformanceTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="ap-custom-tooltip">

      <div className="ap-tooltip-title">
        {label}
      </div>

      {payload.map((item) => (

        <div
          className="ap-tooltip-row"
          key={item.dataKey}
        >

          <span className="ap-tooltip-label">

            <span
              className="ap-tooltip-dot"
              style={{
                background:
                  CHART_COLORS[item.dataKey] ||
                  "#64748b",
              }}
            />

            {item.name}

          </span>

          <strong>
            {formatNumber(item.value)}
          </strong>

        </div>

      ))}

    </div>
  );
}

/* =========================================
   CUSTOM CHART LEGEND
========================================= */

function PerformanceLegend({ items }) {
  return (
    <div className="ap-chart-legend">

      {items.map((item) => (

        <div
          className="ap-legend-item"
          key={item.key}
        >

          <span
            className="ap-legend-dot"
            style={{
              background:
                CHART_COLORS[item.key],
            }}
          />

          <span>{item.label}</span>

        </div>

      ))}

    </div>
  );
}

/* =========================================
   DEPARTMENT PERFORMANCE CHART
========================================= */

function DepartmentPerformanceChart({
  data,
}) {
  const chartId = useId().replace(/:/g, "");

  const reducedMotion = useReducedMotion();

  const assignedGradient =
    `${chartId}-assigned`;

  const completedGradient =
    `${chartId}-completed`;

  const pendingGradient =
    `${chartId}-pending`;

  const axis = getChartAxis(data, [
    "assigned",
    "completed",
    "pending",
  ]);

  return (
    <article className="ap-panel ap-chart-panel">

      <div className="ap-panel-heading">

        <h3>Department Performance</h3>

        <p>
          Compare ticket completion across
          departments
        </p>

      </div>

      {data.length > 0 ? (

        <>

          <div className="ap-chart-scroll">

            <div
              className="ap-chart"
              style={{
                minWidth:
                  data.length > 4
                    ? data.length * 115
                    : 0,
              }}
            >

              <ResponsiveContainer
                width="100%"
                height="100%"
              >

                <BarChart
                  data={data}
                  margin={{
                    top: 30,
                    right: 15,
                    left: -15,
                    bottom: 10,
                  }}
                  barGap={7}
                  barCategoryGap="25%"
                  maxBarSize={32}
                >

                  {/* GRADIENT COLORS */}

                  <defs>

                    <linearGradient
                      id={assignedGradient}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#818cf8"
                      />

                      <stop
                        offset="100%"
                        stopColor="#4f46e5"
                      />
                    </linearGradient>

                    <linearGradient
                      id={completedGradient}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#34d399"
                      />

                      <stop
                        offset="100%"
                        stopColor="#059669"
                      />
                    </linearGradient>

                    <linearGradient
                      id={pendingGradient}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#fbbf24"
                      />

                      <stop
                        offset="100%"
                        stopColor="#d97706"
                      />
                    </linearGradient>

                  </defs>

                  {/* GRID */}

                  <CartesianGrid
                    stroke="#e2e8f0"
                    strokeDasharray="4 5"
                    vertical={false}
                  />

                  {/* X AXIS */}

                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_TICK}
                    tickMargin={12}
                    interval={0}
                  />

                  {/* Y AXIS */}

                  <YAxis
                    {...axis}
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_TICK}
                    tickMargin={10}
                  />

                  {/* TOOLTIP */}

                  <Tooltip
                    content={
                      <PerformanceTooltip />
                    }
                    cursor={{
                      fill:
                        "rgba(99, 102, 241, 0.035)",
                    }}
                  />

                  {/* ASSIGNED */}

                  <Bar
                    dataKey="assigned"
                    name="Assigned"
                    fill={`url(#${assignedGradient})`}
                    radius={[7, 7, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={!reducedMotion}
                    animationDuration={800}
                    animationEasing="ease-out"
                  >

                    <LabelList
                      dataKey="assigned"
                      position="top"
                      fill="#4f46e5"
                      fontSize={12}
                      fontWeight={700}
                      offset={8}
                      formatter={(value) =>
                        toCount(value) > 0
                          ? value
                          : ""
                      }
                    />

                  </Bar>

                  {/* COMPLETED */}

                  <Bar
                    dataKey="completed"
                    name="Completed"
                    fill={`url(#${completedGradient})`}
                    radius={[7, 7, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={!reducedMotion}
                    animationDuration={1000}
                    animationEasing="ease-out"
                  >

                    <LabelList
                      dataKey="completed"
                      position="top"
                      fill="#059669"
                      fontSize={12}
                      fontWeight={700}
                      offset={8}
                      formatter={(value) =>
                        toCount(value) > 0
                          ? value
                          : ""
                      }
                    />

                  </Bar>

                  {/* PENDING */}

                  <Bar
                    dataKey="pending"
                    name="Pending"
                    fill={`url(#${pendingGradient})`}
                    radius={[7, 7, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={!reducedMotion}
                    animationDuration={1200}
                    animationEasing="ease-out"
                  >

                    <LabelList
                      dataKey="pending"
                      position="top"
                      fill="#d97706"
                      fontSize={12}
                      fontWeight={700}
                      offset={8}
                      formatter={(value) =>
                        toCount(value) > 0
                          ? value
                          : ""
                      }
                    />

                  </Bar>

                </BarChart>

              </ResponsiveContainer>

            </div>

          </div>

          <PerformanceLegend
            items={[
              {
                key: "assigned",
                label: "Assigned",
              },
              {
                key: "completed",
                label: "Completed",
              },
              {
                key: "pending",
                label: "Pending",
              },
            ]}
          />

        </>

      ) : (

        <div className="ap-chart-empty">

          <Building2 size={34} />

          <strong>
            No department data available
          </strong>

          <p>
            Department performance will appear
            when agent data is available.
          </p>

        </div>

      )}

    </article>
  );
}

/* =========================================
   TOP AGENTS PERFORMANCE CHART
========================================= */

function TopAgentsChart({ data }) {
  const chartId = useId().replace(/:/g, "");

  const reducedMotion = useReducedMotion();

  const completedGradient =
    `${chartId}-agent-completed`;

  const pendingGradient =
    `${chartId}-agent-pending`;

  const axis = getChartAxis(
    data,
    ["completed", "pending"],
    true
  );

  const chartHeight = Math.max(
    140,
    data.length * 42 + 55
  );

  return (
    <article className="ap-panel ap-chart-panel">

      <div className="ap-panel-heading">

        <h3>
          Top 10 Agents by Completed Tickets
        </h3>

        <p>
          Ticket completion and pending workload
        </p>

      </div>

      {data.length > 0 ? (

        <>

          <div className="ap-horizontal-chart-scroll">

            <div
              className="ap-chart ap-horizontal-chart"
              style={{
                height: chartHeight,
              }}
            >

              <ResponsiveContainer
                width="100%"
                height="100%"
              >

                <BarChart
                  data={data}
                  layout="vertical"
                  margin={{
                    top: 10,
                    right: 20,
                    left: 0,
                    bottom: 10,
                  }}
                  barGap={5}
                  barCategoryGap="25%"
                  maxBarSize={28}
                >

                  {/* GRADIENT COLORS */}

                  <defs>

                    <linearGradient
                      id={completedGradient}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="0"
                    >
                      <stop
                        offset="0%"
                        stopColor="#059669"
                      />

                      <stop
                        offset="100%"
                        stopColor="#34d399"
                      />
                    </linearGradient>

                    <linearGradient
                      id={pendingGradient}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="0"
                    >
                      <stop
                        offset="0%"
                        stopColor="#d97706"
                      />

                      <stop
                        offset="100%"
                        stopColor="#fbbf24"
                      />
                    </linearGradient>

                  </defs>

                  {/* GRID */}

                  <CartesianGrid
                    stroke="#e2e8f0"
                    strokeDasharray="4 5"
                    horizontal={false}
                  />

                  {/* X AXIS */}

                  <XAxis
                    type="number"
                    {...axis}
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_TICK}
                    tickMargin={10}
                  />

                  {/* Y AXIS */}

                  <YAxis
                    type="category"
                    dataKey="name"
                    width={115}
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: "#334155",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                    tickFormatter={(value) =>
                      String(value).length > 18
                        ? `${String(value).slice(0, 16)}…`
                        : value
                    }
                  />

                  {/* TOOLTIP */}

                  <Tooltip
                    content={
                      <PerformanceTooltip />
                    }
                    cursor={{
                      fill:
                        "rgba(99, 102, 241, 0.035)",
                    }}
                  />

                  {/* COMPLETED */}

                  <Bar
                    dataKey="completed"
                    name="Completed"
                    stackId="tickets"
                    fill={`url(#${completedGradient})`}
                    radius={[5, 5, 5, 5]}
                    maxBarSize={28}
                    isAnimationActive={!reducedMotion}
                    animationDuration={900}
                    animationEasing="ease-out"
                  >

                    <LabelList
                      dataKey="completed"
                      position="inside"
                      fill="#ffffff"
                      fontSize={11}
                      fontWeight={700}
                      formatter={(value) =>
                        toCount(value) > 0
                          ? value
                          : ""
                      }
                    />

                  </Bar>

                  {/* PENDING */}

                  <Bar
                    dataKey="pending"
                    name="Pending"
                    stackId="tickets"
                    fill={`url(#${pendingGradient})`}
                    radius={[5, 5, 5, 5]}
                    maxBarSize={28}
                    isAnimationActive={!reducedMotion}
                    animationDuration={1100}
                    animationEasing="ease-out"
                  >

                    <LabelList
                      dataKey="pending"
                      position="inside"
                      fill="#ffffff"
                      fontSize={11}
                      fontWeight={700}
                      formatter={(value) =>
                        toCount(value) > 0
                          ? value
                          : ""
                      }
                    />

                  </Bar>

                </BarChart>

              </ResponsiveContainer>

            </div>

          </div>

          <PerformanceLegend
            items={[
              {
                key: "completed",
                label: "Completed",
              },
              {
                key: "pending",
                label: "Pending",
              },
            ]}
          />

        </>

      ) : (

        <div className="ap-chart-empty">

          <Users size={34} />

          <strong>
            No agent data available
          </strong>

          <p>
            Agent performance will appear
            when data is available.
          </p>

        </div>

      )}

    </article>
  );
}

/* =========================================
   MAIN AGENT PERFORMANCE COMPONENT
========================================= */

export default function AgentPerformance({ reportOnly = false }) {

  const [agents, setAgents] = useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [department, setDepartment] =
    useState("all");

  const [search, setSearch] = useState("");

  const [accountStatus, setAccountStatus] =
    useState("all");

  const [loading, setLoading] =
    useState(true);

  const [error, setError] = useState("");

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [selectedAgentId, setSelectedAgentId] =
    useState(null);

  /* =====================================
     LOAD PERFORMANCE DATA
  ===================================== */

  useEffect(() => {

    const controller = new AbortController();

    async function loadPerformance() {

      setLoading(true);
      setError("");

      try {

        const { data } = await api.get(
          "/admin/agent-performance",
          {
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) {
          return;
        }

        setAgents(
          Array.isArray(data.agents)
            ? data.agents
            : []
        );

        setDepartments(
          Array.isArray(data.departments)
            ? data.departments
            : []
        );


      } catch (err) {

        if (!controller.signal.aborted) {

          setError(
            errorMessage(err) ||
            "Unable to load agent performance."
          );

        }

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }

      }

    }

    loadPerformance();

    return () => controller.abort();

  }, [refreshCount]);

  /* =====================================
     FILTER AGENTS
  ===================================== */

  const filteredAgents = useMemo(() => {

    const query = reportOnly ? search.trim().toLowerCase() : "";

    return agents
      .filter((agent) => {

        const departmentMatches =
          department === "all" ||
          (
            department === "unassigned" &&
            agent.department_id == null
          ) ||
          String(agent.department_id) ===
          department;

        const searchMatches = [
          agent.agent_name,
          agent.employee_id,
          agent.email,
          agent.department,
        ].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query)
        );

        const statusMatches =
          accountStatus === "all" ||
          (
            accountStatus === "active" &&
            agent.is_active
          ) ||
          (
            accountStatus === "inactive" &&
            !agent.is_active
          );

        return (
          departmentMatches &&
          searchMatches &&
          statusMatches
        );

      })
      .sort((a, b) => {
        return (
          Number(b.completed ?? 0) -
          Number(a.completed ?? 0)
        );
      });

  }, [
    agents,
    department,
    search,
    accountStatus,
    reportOnly,
  ]);

  /* =====================================
     SUMMARY COUNTS
  ===================================== */

  const summary = useMemo(() => {

    const total = filteredAgents.reduce(
      (result, agent) => {

        result.assigned +=
          toCount(agent.total_assigned);

        result.completed +=
          toCount(agent.completed);

        result.pending +=
          toCount(agent.pending);

        result.slaBreached +=
          toCount(agent.sla_breached);

        result.active +=
          agent.is_active ? 1 : 0;

        return result;

      },
      {
        assigned: 0,
        completed: 0,
        pending: 0,
        slaBreached: 0,
        active: 0,
      }
    );

    return {
      ...total,

      totalAgents: filteredAgents.length,

      resolutionRate: total.assigned
        ? (
          total.completed /
          total.assigned
        ) * 100
        : null,
    };

  }, [filteredAgents]);

  /* =====================================
     DEPARTMENT CHART DATA
  ===================================== */

  const departmentChart = useMemo(() => {

    const grouped = new Map();

    filteredAgents.forEach((agent) => {

      const name =
        agent.department || "Unassigned";

      if (!grouped.has(name)) {

        grouped.set(name, {
          name,
          assigned: 0,
          completed: 0,
          pending: 0,
        });

      }

      const row = grouped.get(name);

      row.assigned +=
        toCount(agent.total_assigned);

      row.completed +=
        toCount(agent.completed);

      row.pending +=
        toCount(agent.pending);

    });

    return Array.from(grouped.values());

  }, [filteredAgents]);

  /* =====================================
     TOP AGENTS CHART DATA
  ===================================== */

  const agentChart = useMemo(() => {

    return [...filteredAgents]
      .sort(
        (a, b) =>
          toCount(b.completed) -
          toCount(a.completed)
      )
      .slice(0, 10)
      .map((agent) => ({
        name: agent.agent_name || "Unknown Agent",

        completed:
          toCount(agent.completed),

        pending:
          toCount(agent.pending),
      }));

  }, [filteredAgents]);

  /* =====================================
     SELECTED AGENT
  ===================================== */

  const selectedAgent = agents.find(
    (agent) =>
      agent.agent_id === selectedAgentId
  );

  /* =====================================
     EXPORT TO EXCEL
  ===================================== */

  function exportExcel() {

    const rows = filteredAgents.map(
      (agent) => ({

        "Employee ID": agent.employee_id,

        "Agent Name": agent.agent_name,

        "Department": agent.department,

        "Email": agent.email,

        "Account Status":
          agent.is_active
            ? "Active"
            : "Inactive",

        "Total Assigned":
          agent.total_assigned,

        "New": agent.new,

        "Assigned": agent.assigned,

        "In Progress": agent.in_progress,

        "Pending User": agent.pending_user,

        "On Hold": agent.on_hold,

        "Resolved": agent.resolved,

        "Closed": agent.closed,

        "Reopened": agent.reopened,

        "Completed": agent.completed,

        "Pending": agent.pending,

        "SLA Met": agent.sla_met,

        "SLA Breached": agent.sla_breached,

        "SLA Compliance (%)":
          agent.sla_percentage,

        "Resolution Rate (%)":
          agent.resolution_rate,

        "Average Resolution Hours":
          agent.average_resolution_hours,

        "Average Rating":
          agent.average_rating,

        "Feedback Count":
          agent.feedback_count,

      })
    );

    const worksheet =
      XLSX.utils.json_to_sheet(rows);

    worksheet["!cols"] = Object.keys(
      rows[0] || {}
    ).map((key) => ({
      wch: Math.max(18, key.length + 3),
    }));

    const workbook =
      XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Agent Performance"
    );

    const date = new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).format(new Date());

    XLSX.writeFile(
      workbook,
      `RPPL_Agent_Performance_${date}.xlsx`
    );

  }

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div className="ap-page">

      <section className={`ap-filters ap-toolbar ${reportOnly ? "ap-report-toolbar" : ""}`}>

        {/* DEPARTMENT FILTER */}

        <div className="ap-filter">

          <label htmlFor="ap-department">
            Department
          </label>

          <div className="ap-input-wrapper">

            <Building2 size={18} />

            <select
              id="ap-department"
              value={department}
              onChange={(event) =>
                setDepartment(
                  event.target.value
                )
              }
            >

              <option value="all">
                All Departments
              </option>

              {departments.map((item) => (

                <option
                  key={item.id}
                  value={String(item.id)}
                >
                  {item.name}
                </option>

              ))}

              <option value="unassigned">
                Unassigned
              </option>

            </select>

          </div>

        </div>

        {reportOnly && (

          <div className="ap-filter">

            <label htmlFor="ap-search">
              Search Agent
            </label>

            <div className="ap-input-wrapper">

              <Search size={18} />

              <input
                id="ap-search"
                value={search}
                placeholder="Name, employee ID or email"
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />

            </div>

          </div>

        )}

        {/* ACCOUNT STATUS */}

        <div className="ap-filter">

          <label htmlFor="ap-status">
            Account Status
          </label>

          <select
            id="ap-status"
            value={accountStatus}
            onChange={(event) =>
              setAccountStatus(
                event.target.value
              )
            }
          >

            <option value="all">
              All Agents
            </option>

            <option value="active">
              Active Agents
            </option>

            <option value="inactive">
              Inactive Agents
            </option>

          </select>

        </div>
        <div className="ap-toolbar-actions">
          {/* VIEW REPORT - OVERVIEW ONLY */}

          {!reportOnly && (
            <Link
              className="ap-button ap-view-report"
              to="/admin/agent-performance-report"
            >
              <Eye size={17} />
              View Report
            </Link>
          )}

          {/* EXPORT EXCEL - REPORT ONLY */}

          {reportOnly && (
            <button
              type="button"
              className="ap-button ap-export"
              disabled={
                loading ||
                Boolean(error) ||
                !filteredAgents.length
              }
              onClick={exportExcel}
            >
              <Download size={17} />
              Export Excel
            </button>
          )}

          {/* REFRESH - BOTH PAGES */}

          <button
            type="button"
            className="ap-button ap-refresh"
            disabled={loading}
            onClick={() =>
              setRefreshCount((value) => value + 1)
            }
          >
            <RefreshCw
              size={17}
              className={loading ? "ap-spin" : ""}
            />

            {loading ? "Refreshing..." : "Refresh"}
          </button>

          {/* RESET FILTERS - REPORT ONLY */}

          {reportOnly && (
            <button
              type="button"
              className="ap-button ap-refresh"
              onClick={() => {
                setSearch("");
                setDepartment("all");
                setAccountStatus("all");
              }}
            >
              <X size={17} />
              Reset Filters
            </button>
          )}

        </div>
      </section>

      {/* ERROR MESSAGE */}

      {error && (

        <div
          className="ap-error"
          role="alert"
        >

          <AlertCircle size={20} />

          {error}

        </div>

      )}

      {/* LOADING */}

      {loading && (

        <div className="ap-loading">

          <RefreshCw
            size={23}
            className="ap-spin"
          />

          Loading agent performance...

        </div>

      )}

      {!loading && !error && (

        <>

          {!reportOnly && (<>
            {/* PERFORMANCE OVERVIEW */}

            <div className="ap-section-heading">

              <h2>Performance Overview</h2>

              <p>
                Agent workload and service desk
                performance indicators
              </p>

            </div>

            {/* KPI CARDS */}

            <section className="ap-card-grid">

              <PerformanceCard
                title="Total Agents"
                value={summary.totalAgents}
                icon={Users}
                color="indigo"
                description="Registered support agents"
              />

              <PerformanceCard
                title="Active Agents"
                value={summary.active}
                icon={UserCheck}
                color="cyan"
                description="Active agent accounts"
              />

              <PerformanceCard
                title="Assigned Tickets"
                value={formatNumber(
                  summary.assigned
                )}
                icon={Ticket}
                color="purple"
                description="Total agent workload"
              />

              <PerformanceCard
                title="Completed Tickets"
                value={formatNumber(
                  summary.completed
                )}
                icon={CheckCircle}
                color="green"
                description="Resolved and closed"
              />

              <PerformanceCard
                title="Pending Tickets"
                value={formatNumber(
                  summary.pending
                )}
                icon={Clock}
                color="orange"
                description="Tickets not completed"
              />

              <PerformanceCard
                title="SLA Breached"
                value={formatNumber(
                  summary.slaBreached
                )}
                icon={AlertCircle}
                color="red"
                description="Tickets exceeding SLA"
              />

              <PerformanceCard
                title="Resolution Rate"
                value={formatPercentage(
                  summary.resolutionRate
                )}
                icon={TrendingUp}
                color="green"
                description="Completed vs assigned"
              />

            </section>

            {/* =================================
              REDESIGNED PERFORMANCE CHARTS
          ================================= */}

            <section className="ap-chart-grid">

              <DepartmentPerformanceChart
                data={departmentChart}
              />

              <TopAgentsChart
                data={agentChart}
              />

            </section>

          </>)}

          {reportOnly && (
            /* AGENT PERFORMANCE TABLE */

            <section className="ap-panel">

              <div className="ap-table-heading">

                <div>

                  <h3>
                    Agent Performance Report
                  </h3>

                  <p>
                    Detailed agent-wise
                    performance statistics
                  </p>

                </div>

                <span className="ap-record-count">

                  {filteredAgents.length}{" "}
                  {filteredAgents.length === 1
                    ? "Agent"
                    : "Agents"}

                </span>

              </div>

              <div className="ap-table-scroll">

                <table className="ap-table">

                  <thead>

                    <tr>

                      <th>S.No</th>

                      <th>Employee ID</th>

                      <th>Agent Name</th>

                      <th>Department</th>

                      <th>Account Status</th>

                      <th>Total Assigned</th>

                      <th>In Progress</th>

                      <th>Pending User</th>

                      <th>On Hold</th>

                      <th>Resolved</th>

                      <th>Closed</th>

                      <th>Reopened</th>

                      <th>SLA Met</th>

                      <th>SLA Breached</th>

                      <th>SLA Compliance</th>

                      <th>Resolution Rate</th>

                      <th>Avg. Resolution Time</th>

                      <th>Rating</th>

                      <th>Action</th>

                    </tr>

                  </thead>

                  <tbody>

                    {filteredAgents.map(
                      (agent, index) => (

                        <tr key={agent.agent_id}>

                          <td>{index + 1}</td>

                          <td>
                            {agent.employee_id}
                          </td>

                          <td>

                            <div className="ap-agent">

                              <span className="ap-avatar">

                                {String(
                                  agent.agent_name || "A"
                                )
                                  .charAt(0)
                                  .toUpperCase()}

                              </span>

                              <div>

                                <strong>
                                  {agent.agent_name}
                                </strong>

                                <small>
                                  {agent.email}
                                </small>

                              </div>

                            </div>

                          </td>

                          <td>
                            {agent.department}
                          </td>

                          <td>

                            <span
                              className={`ap-status ${agent.is_active
                                  ? "active"
                                  : "inactive"
                                }`}
                            >

                              {agent.is_active
                                ? "Active"
                                : "Inactive"}

                            </span>

                          </td>

                          <td>
                            {agent.total_assigned}
                          </td>

                          <td>
                            {agent.in_progress}
                          </td>

                          <td>
                            {agent.pending_user}
                          </td>

                          <td>
                            {agent.on_hold}
                          </td>

                          <td className="ap-green">
                            {agent.resolved}
                          </td>

                          <td>
                            {agent.closed}
                          </td>

                          <td>
                            {agent.reopened}
                          </td>

                          <td className="ap-green">
                            {agent.sla_met}
                          </td>

                          <td className="ap-red">
                            {agent.sla_breached}
                          </td>

                          <td>
                            {formatPercentage(
                              agent.sla_percentage
                            )}
                          </td>

                          <td>

                            <div className="ap-rate">

                              <strong>

                                {formatPercentage(
                                  agent.resolution_rate
                                )}

                              </strong>

                              <div className="ap-progress">

                                <div
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      toCount(
                                        agent.resolution_rate
                                      )
                                    )
                                      }%`,
                                  }}
                                />

                              </div>

                            </div>

                          </td>

                          <td>

                            {formatHours(
                              agent.average_resolution_hours
                            )}

                          </td>

                          <td>

                            <span className="ap-rating">

                              <Star size={15} />

                              {formatRating(
                                agent.average_rating
                              )}

                            </span>

                          </td>

                          <td>

                            <button
                              type="button"
                              className="ap-view-button"
                              onClick={() =>
                                setSelectedAgentId(
                                  agent.agent_id
                                )
                              }
                            >

                              <Eye size={16} />

                              View

                            </button>

                          </td>

                        </tr>

                      )
                    )}

                    {!filteredAgents.length && (

                      <tr>

                        <td
                          colSpan={19}
                          className="ap-empty"
                        >

                          No agents found.

                        </td>

                      </tr>

                    )}

                  </tbody>

                </table>

              </div>

            </section>
          )}

        </>

      )}

      {/* =====================================
          INDIVIDUAL AGENT DETAILS
      ===================================== */}

      {reportOnly && selectedAgent && (

        <div
          className="ap-modal-overlay"
          onClick={() =>
            setSelectedAgentId(null)
          }
        >

          <section
            className="ap-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ap-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSelectedAgentId(null);
              }
            }}
          >

            <div className="ap-modal-header">

              <div>

                <h2 id="ap-modal-title">
                  Agent Performance Details
                </h2>

                <p>
                  {selectedAgent.agent_name}
                </p>

              </div>

              <button
                type="button"
                autoFocus
                className="ap-close-button"
                aria-label="Close details"
                onClick={() =>
                  setSelectedAgentId(null)
                }
              >

                <X size={22} />

              </button>

            </div>

            <div className="ap-detail-grid">

              {[
                [
                  "Employee ID",
                  selectedAgent.employee_id,
                ],
                [
                  "Agent Name",
                  selectedAgent.agent_name,
                ],
                [
                  "Department",
                  selectedAgent.department,
                ],
                [
                  "Email",
                  selectedAgent.email,
                ],
                [
                  "Designation",
                  selectedAgent.designation || "—",
                ],
                [
                  "Account Status",
                  selectedAgent.is_active
                    ? "Active"
                    : "Inactive",
                ],
                [
                  "Total Assigned",
                  selectedAgent.total_assigned,
                ],
                [
                  "New Tickets",
                  selectedAgent.new,
                ],
                [
                  "Assigned Tickets",
                  selectedAgent.assigned,
                ],
                [
                  "In Progress",
                  selectedAgent.in_progress,
                ],
                [
                  "Pending User",
                  selectedAgent.pending_user,
                ],
                [
                  "On Hold",
                  selectedAgent.on_hold,
                ],
                [
                  "Resolved",
                  selectedAgent.resolved,
                ],
                [
                  "Closed",
                  selectedAgent.closed,
                ],
                [
                  "Reopened",
                  selectedAgent.reopened,
                ],
                [
                  "SLA Met",
                  selectedAgent.sla_met,
                ],
                [
                  "SLA Breached",
                  selectedAgent.sla_breached,
                ],
                [
                  "SLA Compliance",
                  formatPercentage(
                    selectedAgent.sla_percentage
                  ),
                ],
                [
                  "Resolution Rate",
                  formatPercentage(
                    selectedAgent.resolution_rate
                  ),
                ],
                [
                  "Average Resolution Time",
                  formatHours(
                    selectedAgent.average_resolution_hours
                  ),
                ],
                [
                  "Average Rating",
                  formatRating(
                    selectedAgent.average_rating
                  ),
                ],
                [
                  "Feedback Responses",
                  selectedAgent.feedback_count,
                ],
              ].map(([label, value]) => (

                <div
                  className="ap-detail-item"
                  key={label}
                >

                  <span>{label}</span>

                  <strong>
                    {value ?? "—"}
                  </strong>

                </div>

              ))}

            </div>

          </section>

        </div>

      )}

    </div>
  );
}