import React, {
  useId,
  useMemo,
  useState,
} from "react";

import {
  BarChart3,
  ChartArea,
  TrendingUp,
  Activity,
  PieChart as PieChartIcon,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";

import "../styles/index.css";

/* =========================================
   CHART COLORS
========================================= */

const COLORS = {
  purple: "#7c3aed",
  blue: "#2563eb",
  green: "#059669",
  orange: "#ea580c",
  gray: "#94a3b8",
  grid: "#e2e8f0",
  text: "#475569",
};

/* =========================================
   CHART CONFIGURATION
========================================= */

const CHART_CONFIG = {
  departments: {
    title: "Department Analytics",
    barTitle: "Roles by Department",
    barDescription:
      "Number of roles assigned to each department",
    areaTitle: "Department Distribution",
    lineTitle: "Active Department Distribution",
    pieTitle: "Department Status Distribution",
    recordName: "Departments",
  },

  "sub-departments": {
    title: "Sub-Department Analytics",
    barTitle: "Sub-Departments by Department",
    barDescription:
      "Department-wise sub-department count",
    areaTitle: "Sub-Department Distribution",
    lineTitle: "Active Sub-Department Distribution",
    pieTitle: "Sub-Department Status Distribution",
    recordName: "Sub-Departments",
  },

  sites: {
    title: "Site Analytics",
    barTitle: "Sites by Site Type",
    barDescription:
      "Active and inactive sites by site type",
    areaTitle: "Site Distribution",
    lineTitle: "Active Site Distribution",
    pieTitle: "Site Status Distribution",
    recordName: "Sites",
  },
};

/* =========================================
   GET MODULE TYPE
========================================= */

function getModuleType(endpoint) {
  const module = String(endpoint || "")
    .split("?")[0]
    .split("/")
    .filter(Boolean)
    .pop();

  const aliases = {
    departments: "departments",
    "all-departments": "departments",
    "sub-departments": "sub-departments",
    sub_departments: "sub-departments",
    subdepartments: "sub-departments",
    sites: "sites",
    "site-management": "sites",
    site_management: "sites",
  };

  return aliases[module] || module;
}

/* =========================================
   GET RECORD NAME
========================================= */

function getRecordName(record, moduleType) {
  let names = [];

  if (moduleType === "departments") {
    names = [
      record.name,
      record.department_name,
      record.dept_name,
      record.department?.name,
      record.title,
      record.dept_id,
      record.code,
    ];
  } else if (moduleType === "sub-departments") {
    names = [
      record.sub_department_name,
      record.subdepartment_name,
      record.name,
      record.title,
      record.sub_department_id,
    ];
  } else if (moduleType === "sites") {
    names = [
      record.site_name,
      record.name,
      record.project_name,
      record.title,
      record.site_id,
      record.code,
    ];
  } else {
    names = [
      record.name,
      record.title,
    ];
  }

  const validName = names.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
  );

  return String(
    validName ?? "Unnamed Record"
  ).trim();
}

/* =========================================
   GET ROLE COUNT
========================================= */

function getRoleCount(record) {
  const roles =
    record.role_ids ??
    record.roles ??
    [];

  if (Array.isArray(roles)) {
    const uniqueRoles = new Set(
      roles
        .filter((role) => role != null)
        .map((role) =>
          typeof role === "object"
            ? String(
                role.id ??
                role.role_id ??
                role.name ??
                role.role_name
              )
            : String(role)
        )
    );

    return uniqueRoles.size;
  }

  if (typeof roles === "string") {
    return new Set(
      roles
        .split(",")
        .map((role) => role.trim())
        .filter(Boolean)
    ).size;
  }

  return 0;
}

/* =========================================
   GROUP RECORDS
========================================= */

function groupRecords(records, getGroupName) {
  const groups = new Map();

  records.forEach((record) => {
    const name =
      String(
        getGroupName(record) || ""
      ).trim() || "Unclassified";

    if (!groups.has(name)) {
      groups.set(name, {
        name,
        total: 0,
        active: 0,
        inactive: 0,
        unknown: 0,
      });
    }

    const group = groups.get(name);

    group.total += 1;

    if (record.is_active === true) {
      group.active += 1;
    } else if (record.is_active === false) {
      group.inactive += 1;
    } else {
      group.unknown += 1;
    }
  });

  return Array.from(groups.values()).sort(
    (a, b) => a.name.localeCompare(b.name)
  );
}

/* =========================================
   WRAP LONG CHART LABELS
========================================= */

function wrapChartLabel(value, maxLength = 16) {
  const text = String(value ?? "").trim();

  if (!text) {
    return ["Unnamed"];
  }

  const words = text.split(/\s+/);

  const lines = [];

  let currentLine = "";

  words.forEach((word) => {
    if (word.length > maxLength) {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      for (
        let index = 0;
        index < word.length;
        index += maxLength
      ) {
        lines.push(
          word.slice(index, index + maxLength)
        );
      }

      return;
    }

    const nextLine = currentLine
      ? `${currentLine} ${word}`
      : word;

    if (
      nextLine.length > maxLength &&
      currentLine
    ) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = nextLine;
    }
  });

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

/* =========================================
   CUSTOM X-AXIS LABEL
========================================= */

function CustomXAxisTick({
  x = 0,
  y = 0,
  payload,
}) {
  const name = String(payload?.value ?? "");

  const allLines = wrapChartLabel(name);

  const lines = allLines.slice(0, 4);

  if (allLines.length > 4) {
    lines[3] =
      `${lines[3].slice(0, 13)}...`;
  }

  return (
    <g transform={`translate(${x}, ${y})`}>

      <title>{name}</title>

      <text
        x={0}
        y={0}
        dy={13}
        textAnchor="middle"
        fill={COLORS.text}
        fontSize={11}
        fontWeight={500}
      >
        {lines.map((line, index) => (
          <tspan
            key={`${index}-${line}`}
            x={0}
            dy={index === 0 ? 0 : 15}
          >
            {line}
          </tspan>
        ))}
      </text>

    </g>
  );
}

/* =========================================
   CUSTOM CHART TOOLTIP
========================================= */

function ChartTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="oc-tooltip">

      <strong className="oc-tooltip-title">
        {label}
      </strong>

      {payload.map((item, index) => (
        <div
          className="oc-tooltip-row"
          key={`${item.dataKey}-${index}`}
        >
          <span
            className="oc-tooltip-dot"
            style={{
              backgroundColor:
                item.color || COLORS.purple,
            }}
          />

          <span>{item.name}</span>

          <strong>
            {item.value ?? 0}
          </strong>
        </div>
      ))}

    </div>
  );
}

/* =========================================
   PIE CHART TOOLTIP
========================================= */

function PieChartTooltip({
  active,
  payload,
  total,
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const item = payload[0];

  const value = Number(item.value || 0);

  const percentage = total
    ? ((value / total) * 100).toFixed(1)
    : "0.0";

  return (
    <div className="oc-tooltip">

      <strong className="oc-tooltip-title">
        {item.name}
      </strong>

      <div className="oc-tooltip-row">

        <span
          className="oc-tooltip-dot"
          style={{
            backgroundColor:
              item.payload?.color ||
              COLORS.purple,
          }}
        />

        <span>Records</span>

        <strong>{value}</strong>

      </div>

      <div className="oc-tooltip-row">

        <span>Percentage</span>

        <strong>{percentage}%</strong>

      </div>

    </div>
  );
}

/* =========================================
   EMPTY CHART
========================================= */

function EmptyChart() {
  return (
    <div className="oc-empty">

      <BarChart3 size={36} />

      <strong>
        No chart data available
      </strong>

      <span>
        Create records to view analytics.
      </span>

    </div>
  );
}

/* =========================================
   CHART CARD
========================================= */

function ChartCard({
  title,
  description,
  icon: Icon,
  color,
  wide = false,
  children,
}) {
  return (
    <article
      className={`oc-chart-card ${
        wide ? "oc-chart-wide" : ""
      }`}
    >

      <div className="oc-card-header">

        <div className="oc-card-heading">

          <span
            className={`oc-card-icon ${color}`}
          >
            <Icon size={21} />
          </span>

          <div className="oc-card-title">

            <h3>{title}</h3>

            <p>{description}</p>

          </div>

        </div>

      </div>

      {children}

    </article>
  );
}

/* =========================================
   RESPONSIVE SCROLLABLE CHART
========================================= */

function ScrollableChart({
  data,
  children,
}) {
  if (!data.length) {
    return (
      <div className="oc-chart-body">
        <EmptyChart />
      </div>
    );
  }

  const minimumWidth = Math.max(
    340,
    data.length * 135 + 180
  );

  return (
    <div
      className="oc-chart-scroll"
      tabIndex={0}
      aria-label="Scrollable chart"
    >

      <div
        className="oc-chart-body"
        style={{
          minWidth: `${minimumWidth}px`,
        }}
      >

        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          {children}
        </ResponsiveContainer>

      </div>

    </div>
  );
}

/* =========================================
   MAIN ORGANIZATION CHARTS
========================================= */

export default function OrganizationCharts({
  config,
  records = [],
  dropdownData = {},
  loading = false,
}) {
  const [chartType, setChartType] =
    useState("all");

  const gradientId =
    `oc-gradient-${useId().replace(/:/g, "")}`;

  const moduleType = getModuleType(
    config?.endpoint
  );

  const settings = CHART_CONFIG[moduleType];

  /* =====================================
     DEPARTMENT NAME LOOKUP
  ===================================== */

  const departmentNames = useMemo(() => {
    const departments =
      Object.entries(dropdownData).find(
        ([source]) =>
          getModuleType(source) === "departments"
      )?.[1] || [];

    const lookup = new Map();

    departments.forEach((department) => {
      const name = getRecordName(
        department,
        "departments"
      );

      [
        department.id,
        department.dept_id,
        department.department_id,
        department.code,
      ].forEach((id) => {
        if (id !== undefined && id !== null) {
          lookup.set(String(id), name);
        }
      });
    });

    return lookup;

  }, [dropdownData]);

  /* =====================================
     BAR CHART DATA
  ===================================== */

  const barData = useMemo(() => {
    if (moduleType === "departments") {
      return records
        .map((record) => ({
          name: getRecordName(
            record,
            moduleType
          ),
          roles: getRoleCount(record),
        }))
        .sort((a, b) =>
          a.name.localeCompare(b.name)
        );
    }

    if (moduleType === "sub-departments") {
      return groupRecords(
        records,
        (record) => {
          const departmentId =
            record.department_id ??
            record.dept_id;

          return (
            record.department_name ||
            record.department?.name ||
            departmentNames.get(
              String(departmentId)
            ) ||
            (
              typeof record.department === "string"
                ? record.department
                : ""
            ) ||
            (
              departmentId != null
                ? `Department ${departmentId}`
                : "Unassigned Department"
            )
          );
        }
      );
    }

    if (moduleType === "sites") {
      return groupRecords(
        records,
        (record) =>
          record.site_type ||
          record.project_type ||
          "Unclassified"
      );
    }

    return [];

  }, [
    records,
    moduleType,
    departmentNames,
  ]);

  /* =====================================
     AREA AND LINE CHART DATA
  ===================================== */

  const distributionData = useMemo(() => {
    const sortedRecords = [...records].sort(
      (a, b) =>
        getRecordName(
          a,
          moduleType
        ).localeCompare(
          getRecordName(
            b,
            moduleType
          )
        )
    );

    let total = 0;
    let active = 0;
    let inactive = 0;
    let unknown = 0;

    return sortedRecords.map((record) => {
      total += 1;

      if (record.is_active === true) {
        active += 1;
      } else if (record.is_active === false) {
        inactive += 1;
      } else {
        unknown += 1;
      }

      return {
        name: getRecordName(
          record,
          moduleType
        ),
        total,
        active,
        inactive,
        unknown,
      };
    });

  }, [
    records,
    moduleType,
  ]);

  /* =====================================
     PIE CHART DATA
  ===================================== */

  const pieData = useMemo(() => {
    const active = records.filter(
      (record) => record.is_active === true
    ).length;

    const inactive = records.filter(
      (record) => record.is_active === false
    ).length;

    const unknown =
      records.length - active - inactive;

    return [
      {
        name: "Active Records",
        value: active,
        color: COLORS.green,
      },
      {
        name: "Inactive Records",
        value: inactive,
        color: COLORS.orange,
      },
      {
        name: "Unknown Status",
        value: unknown,
        color: COLORS.gray,
      },
    ];

  }, [records]);

  const pieSegments = pieData.filter(
    (item) => item.value > 0
  );

  const hasUnknown = pieData.some(
    (item) =>
      item.name === "Unknown Status" &&
      item.value > 0
  );

  /* =====================================
     HIDE ROLES & PERMISSIONS ANALYTICS
  ===================================== */

  if (!settings) {
    return null;
  }

  /* =====================================
     CHART VISIBILITY
  ===================================== */

  const showBar =
    chartType === "all" ||
    chartType === "bar";

  const showArea =
    chartType === "all" ||
    chartType === "area";

  const showLine =
    chartType === "all" ||
    chartType === "line";

  const showPie =
    chartType === "all" ||
    chartType === "pie";

  /* =====================================
     COMMON CHART PROPERTIES
  ===================================== */

  const chartMargin = {
    top: 20,
    right: 40,
    bottom: 10,
    left: 10,
  };

  const xAxisProps = {
    dataKey: "name",

    tick: <CustomXAxisTick />,

    axisLine: false,

    tickLine: false,

    interval: 0,

    height: 90,

    tickMargin: 10,

    padding: {
      left: 50,
      right: 50,
    },
  };

  const yAxisProps = {
    tick: {
      fontSize: 11,
      fill: COLORS.text,
    },

    axisLine: false,

    tickLine: false,

    allowDecimals: false,

    width: 40,

    domain: [
      0,
      (dataMax) => Math.max(1, dataMax),
    ],
  };

  /* =====================================
     CHART FILTER BUTTONS
  ===================================== */

  const chartFilters = [
    {
      value: "all",
      label: "All Charts",
      icon: null,
    },
    {
      value: "bar",
      label: "Bar",
      icon: BarChart3,
    },
    {
      value: "area",
      label: "Area",
      icon: ChartArea,
    },
    {
      value: "line",
      label: "Line",
      icon: TrendingUp,
    },
    {
      value: "pie",
      label: "Pie",
      icon: PieChartIcon,
    },
  ];

  /* =====================================
     MAIN PAGE RENDER
  ===================================== */

  return (
    <section className="oc-section">

      {/* ANALYTICS HEADER */}

      <div className="oc-header">

        <div className="oc-heading">

          <span className="oc-heading-icon">
            <Activity size={24} />
          </span>

          <div>

            <h2>{settings.title}</h2>

            <p>
              Organizational statistics and
              record distribution
            </p>

          </div>

        </div>

        {/* CHART TYPE FILTER */}

        <div
          className="oc-chart-switch"
          aria-label="Select chart type"
        >

          {chartFilters.map((filter) => {
            const FilterIcon = filter.icon;

            return (
              <button
                key={filter.value}
                type="button"
                className={
                  chartType === filter.value
                    ? "active"
                    : ""
                }
                aria-pressed={
                  chartType === filter.value
                }
                onClick={() =>
                  setChartType(filter.value)
                }
              >

                {FilterIcon && (
                  <FilterIcon size={16} />
                )}

                {filter.label}

              </button>
            );
          })}

        </div>

      </div>

      {/* LOADING STATE */}

      {loading ? (

        <div className="oc-loading">

          <span className="oc-loader" />

          <span>
            Loading analytics...
          </span>

        </div>

      ) : (

        <div className="oc-chart-grid">

          {/* =================================
              BAR CHART
          ================================= */}

          {showBar && (
            <ChartCard
              title={settings.barTitle}
              description={settings.barDescription}
              icon={BarChart3}
              color="purple"
              wide={chartType !== "all"}
            >

              <ScrollableChart data={barData}>

                <BarChart
                  data={barData}
                  margin={chartMargin}
                  barGap={8}
                  barCategoryGap="25%"
                >

                  <CartesianGrid
                    stroke={COLORS.grid}
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis {...xAxisProps} />

                  <YAxis {...yAxisProps} />

                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{
                      fill: "#f5f3ff",
                    }}
                  />

                  <Legend
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    iconSize={9}
                  />

                  {moduleType === "departments" ? (

                    <Bar
                      dataKey="roles"
                      name="Assigned Roles"
                      fill={COLORS.purple}
                      radius={[7, 7, 0, 0]}
                      maxBarSize={55}
                      animationDuration={650}
                    />

                  ) : (

                    <>

                      <Bar
                        dataKey="active"
                        name="Active Records"
                        fill={COLORS.green}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={35}
                        animationDuration={650}
                      />

                      <Bar
                        dataKey="inactive"
                        name="Inactive Records"
                        fill={COLORS.orange}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={35}
                        animationDuration={650}
                      />

                      {hasUnknown && (
                        <Bar
                          dataKey="unknown"
                          name="Unknown Status"
                          fill={COLORS.gray}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={35}
                        />
                      )}

                    </>

                  )}

                </BarChart>

              </ScrollableChart>

            </ChartCard>
          )}

          {/* =================================
              AREA CHART
          ================================= */}

          {showArea && (
            <ChartCard
              title={settings.areaTitle}
              description="Cumulative records in alphabetical order"
              icon={ChartArea}
              color="blue"
              wide={chartType !== "all"}
            >

              <ScrollableChart
                data={distributionData}
              >

                <AreaChart
                  data={distributionData}
                  margin={chartMargin}
                >

                  <defs>

                    <linearGradient
                      id={gradientId}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >

                      <stop
                        offset="5%"
                        stopColor={COLORS.blue}
                        stopOpacity={0.35}
                      />

                      <stop
                        offset="95%"
                        stopColor={COLORS.blue}
                        stopOpacity={0.02}
                      />

                    </linearGradient>

                  </defs>

                  <CartesianGrid
                    stroke={COLORS.grid}
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis {...xAxisProps} />

                  <YAxis {...yAxisProps} />

                  <Tooltip
                    content={<ChartTooltip />}
                  />

                  <Legend
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    iconSize={9}
                  />

                  <Area
                    type="monotone"
                    dataKey="total"
                    name={`Total ${settings.recordName}`}
                    stroke={COLORS.blue}
                    strokeWidth={3}
                    fill={`url(#${gradientId})`}
                    dot={{
                      r: 4,
                      fill: COLORS.blue,
                      strokeWidth: 2,
                      stroke: "#ffffff",
                    }}
                    activeDot={{
                      r: 7,
                    }}
                    animationDuration={750}
                  />

                </AreaChart>

              </ScrollableChart>

            </ChartCard>
          )}

          {/* =================================
              LINE CHART
          ================================= */}

          {showLine && (
            <ChartCard
              title={settings.lineTitle}
              description="Cumulative active and inactive records"
              icon={TrendingUp}
              color="green"
              wide={chartType !== "all"}
            >

              <ScrollableChart
                data={distributionData}
              >

                <LineChart
                  data={distributionData}
                  margin={chartMargin}
                >

                  <CartesianGrid
                    stroke={COLORS.grid}
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis {...xAxisProps} />

                  <YAxis {...yAxisProps} />

                  <Tooltip
                    content={<ChartTooltip />}
                  />

                  <Legend
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    iconSize={9}
                  />

                  <Line
                    type="monotone"
                    dataKey="active"
                    name="Active Records"
                    stroke={COLORS.green}
                    strokeWidth={3}
                    dot={{
                      r: 4,
                      fill: COLORS.green,
                      stroke: "#ffffff",
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 7,
                    }}
                    animationDuration={750}
                  />

                  <Line
                    type="monotone"
                    dataKey="inactive"
                    name="Inactive Records"
                    stroke={COLORS.orange}
                    strokeWidth={3}
                    strokeDasharray="6 4"
                    dot={{
                      r: 4,
                      fill: COLORS.orange,
                      stroke: "#ffffff",
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 7,
                    }}
                    animationDuration={750}
                  />

                  {hasUnknown && (
                    <Line
                      type="monotone"
                      dataKey="unknown"
                      name="Unknown Status"
                      stroke={COLORS.gray}
                      strokeWidth={2}
                      strokeDasharray="4 4"
                    />
                  )}

                </LineChart>

              </ScrollableChart>

            </ChartCard>
          )}

          {/* =================================
              PIE CHART
          ================================= */}

          {showPie && (
            <ChartCard
              title={settings.pieTitle}
              description="Percentage of active and inactive records"
              icon={PieChartIcon}
              color="orange"
              wide={chartType !== "all"}
            >

              <div className="oc-pie-container">

                {pieSegments.length === 0 ? (

                  <EmptyChart />

                ) : (

                  <>

                    {/* PIE CHART BODY */}

                    <div className="oc-pie-chart">

                      <ResponsiveContainer
                        width="100%"
                        height="100%"
                      >

                        <PieChart>

                          <Pie
                            data={pieSegments}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="48%"
                            outerRadius="72%"
                            paddingAngle={
                              pieSegments.length > 1
                                ? 3
                                : 0
                            }
                            cornerRadius={
                              pieSegments.length > 1
                                ? 5
                                : 0
                            }
                            stroke="#ffffff"
                            strokeWidth={2}
                            animationDuration={850}
                            labelLine={false}
                            label={({ percent }) =>
                              percent >= 0.05
                                ? `${(
                                    percent * 100
                                  ).toFixed(0)}%`
                                : ""
                            }
                          >

                            {pieSegments.map((entry) => (
                              <Cell
                                key={entry.name}
                                fill={entry.color}
                              />
                            ))}

                          </Pie>

                          <Tooltip
                            content={
                              <PieChartTooltip
                                total={records.length}
                              />
                            }
                          />

                        </PieChart>

                      </ResponsiveContainer>

                      {/* CENTER TOTAL COUNT */}

                      <div className="oc-pie-center">

                        <strong>
                          {records.length}
                        </strong>

                        <span>
                          Total Records
                        </span>

                      </div>

                    </div>

                    {/* PIE CHART LEGEND */}

                    <div className="oc-pie-legend">

                      {pieData
                        .filter(
                          (item) =>
                            item.name !== "Unknown Status" ||
                            item.value > 0
                        )
                        .map((item) => (

                          <div
                            className="oc-pie-legend-item"
                            key={item.name}
                          >

                            <span
                              className="oc-pie-legend-dot"
                              style={{
                                backgroundColor:
                                  item.color,
                              }}
                            />

                            <span className="oc-pie-legend-name">
                              {item.name}
                            </span>

                            <strong>
                              {item.value}
                            </strong>

                            <span className="oc-pie-percentage">
                              {(
                                (item.value /
                                  records.length) *
                                100
                              ).toFixed(1)}%
                            </span>

                          </div>

                        ))}

                    </div>

                  </>

                )}

              </div>

            </ChartCard>
          )}

        </div>

      )}

    </section>
  );
}