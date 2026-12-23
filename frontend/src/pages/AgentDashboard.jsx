
import React, { useEffect, useState } from "react";

import { Link } from "react-router-dom";

import {
  Ticket,
  Clock,
  CheckCircle,
  PauseCircle,
  RefreshCw,
  AlertCircle,
  CalendarDays,
  ArrowRight,
  Activity,
  Eye,
  Monitor,
  Wifi,
  Mail,
  ShieldCheck,
  Database,
  Settings,
  Package,
  Wallet,
  FolderTree,
  Wrench,
  Layers,
  Headset,
  Building2,
  BriefcaseBusiness,
  Siren,
  Timer,
  History,
  BookOpen,
  ClipboardList,
  Megaphone,
} from "lucide-react";

import api, { errorMessage } from "../api";

/* =========================================
   DEPARTMENT SERVICES
========================================= */

const DEPARTMENT_SERVICES = {
  IT: [
    {
      name: "Hardware Support",
      description: "Desktop, laptop and hardware issues",
      icon: Monitor,
      color: "blue",
    },
    {
      name: "Network & Wi-Fi",
      description: "Internet and connectivity issues",
      icon: Wifi,
      color: "purple",
    },
    {
      name: "Software Support",
      description: "Software installation and support",
      icon: Settings,
      color: "cyan",
    },
    {
      name: "Outlook & Email",
      description: "Email and Outlook support",
      icon: Mail,
      color: "orange",
    },
    {
      name: "Access & Password",
      description: "Account access and password issues",
      icon: ShieldCheck,
      color: "green",
    },
    {
      name: "IT Assets",
      description: "IT asset-related requests",
      icon: Database,
      color: "purple",
    },
    {
      name: "System Errors",
      description: "System and application errors",
      icon: AlertCircle,
      color: "red",
    },
  ],

  PS: [
    {
      name: "Project Creation",
      description: "SAP project creation requests",
      icon: FolderTree,
      color: "blue",
    },
    {
      name: "WBS Elements",
      description: "Work breakdown structure support",
      icon: Layers,
      color: "purple",
    },
    {
      name: "Project Budget",
      description: "Budget allocation and control",
      icon: Wallet,
      color: "green",
    },
    {
      name: "Project Scheduling",
      description: "Project planning and scheduling",
      icon: CalendarDays,
      color: "orange",
    },
    {
      name: "Project Settlement",
      description: "Project cost settlement support",
      icon: CheckCircle,
      color: "cyan",
    },
    {
      name: "Project Reports",
      description: "Project reporting and analysis",
      icon: Activity,
      color: "blue",
    },
  ],

  MM: [
    {
      name: "Purchase Requisition",
      description: "PR creation and related issues",
      icon: Ticket,
      color: "blue",
    },
    {
      name: "Purchase Order",
      description: "PO creation and processing",
      icon: Package,
      color: "purple",
    },
    {
      name: "Material Master",
      description: "Material master data support",
      icon: Database,
      color: "cyan",
    },
    {
      name: "Goods Receipt",
      description: "Goods receipt and posting issues",
      icon: CheckCircle,
      color: "green",
    },
    {
      name: "Inventory Management",
      description: "Stock and inventory support",
      icon: Layers,
      color: "orange",
    },
    {
      name: "Vendor Management",
      description: "Vendor-related SAP support",
      icon: BriefcaseBusiness,
      color: "blue",
    },
  ],

  FI: [
    {
      name: "General Ledger",
      description: "General ledger accounting",
      icon: Database,
      color: "blue",
    },
    {
      name: "Accounts Payable",
      description: "Vendor invoice and payment issues",
      icon: Wallet,
      color: "purple",
    },
    {
      name: "Accounts Receivable",
      description: "Customer accounting support",
      icon: Wallet,
      color: "cyan",
    },
    {
      name: "Asset Accounting",
      description: "Fixed asset accounting support",
      icon: Package,
      color: "orange",
    },
    {
      name: "Payment Processing",
      description: "Payment and posting issues",
      icon: CheckCircle,
      color: "green",
    },
    {
      name: "Financial Reports",
      description: "Financial reporting support",
      icon: Activity,
      color: "blue",
    },
  ],

  PM: [
    {
      name: "Equipment Master",
      description: "Equipment master data support",
      icon: Database,
      color: "blue",
    },
    {
      name: "Maintenance Notification",
      description: "Maintenance notification issues",
      icon: AlertCircle,
      color: "orange",
    },
    {
      name: "Maintenance Order",
      description: "Maintenance order processing",
      icon: Ticket,
      color: "purple",
    },
    {
      name: "Preventive Maintenance",
      description: "Preventive maintenance planning",
      icon: CalendarDays,
      color: "green",
    },
    {
      name: "Breakdown Maintenance",
      description: "Equipment breakdown support",
      icon: Wrench,
      color: "red",
    },
    {
      name: "Maintenance Reports",
      description: "Maintenance reporting support",
      icon: Activity,
      color: "cyan",
    },
  ],
};

/* =========================================
   SAP MODULE CONFIGURATION
========================================= */

const SAP_MODULE_NAMES = {
  PS: "Project System",
  MM: "Materials Management",
  FI: "Financial Accounting",
  PM: "Plant Maintenance",
};

const SAP_MODULE_MAPPING = {
  PS: "PS",
  "SAP PS": "PS",
  "PROJECT SYSTEM": "PS",
  "SAP PROJECT SYSTEM": "PS",

  MM: "MM",
  "SAP MM": "MM",
  "MATERIAL MANAGEMENT": "MM",
  "MATERIALS MANAGEMENT": "MM",
  "SAP MATERIALS MANAGEMENT": "MM",

  FI: "FI",
  "SAP FI": "FI",
  "FINANCIAL ACCOUNTING": "FI",
  "SAP FINANCIAL ACCOUNTING": "FI",

  PM: "PM",
  "SAP PM": "PM",
  "PLANT MAINTENANCE": "PM",
  "SAP PLANT MAINTENANCE": "PM",
};

/* =========================================
   NORMALIZE VALUES
========================================= */

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, " ");
}

/* =========================================
   GET AGENT DEPARTMENT
========================================= */

function getAgentDepartment(user) {
  if (!user) return "";

  const departments = [
    user.department_code,
    user.department_name,

    typeof user.department === "string"
      ? user.department
      : user.department?.name,

    user.department?.code,
  ].map(normalize);

  const isIT = departments.some((value) =>
    ["IT", "IT SUPPORT", "INFORMATION TECHNOLOGY"].includes(value)
  );

  if (isIT) {
    return "IT";
  }

  const isSAP = departments.some((value) =>
    ["SAP", "SAP SUPPORT", "SAP SERVICES"].includes(value)
  );

  if (isSAP) {
    return "SAP";
  }

  return "";
}

/* =========================================
   GET ASSIGNED SAP MODULE
========================================= */

function getSAPModule(user) {
  if (!user) return "";

  const modules = [
    user.sub_department_code,
    user.sub_department_name,
    user.sap_module,

    typeof user.sub_department === "string"
      ? user.sub_department
      : user.sub_department?.name,

    user.sub_department?.code,

    user.subdepartment_code,
    user.subdepartment_name,
  ].map(normalize);

  return (
    modules
      .map((value) => SAP_MODULE_MAPPING[value])
      .find(Boolean) || ""
  );
}

/* =========================================
   GET DEPARTMENT BASED SERVICES
========================================= */

function getAgentServices(user) {
  if (
    !user ||
    normalize(user.role) !== "AGENT" ||
    user.is_active === false
  ) {
    return [];
  }

  const department = getAgentDepartment(user);

  // IT Support agents get all IT services.
  if (department === "IT") {
    return DEPARTMENT_SERVICES.IT;
  }

  // SAP agents get only their assigned module.
  if (department === "SAP") {
    const moduleCode = getSAPModule(user);

    return DEPARTMENT_SERVICES[moduleCode] || [];
  }

  return [];
}

/* =========================================
   GET WORKSPACE NAME
========================================= */

function getWorkspaceName(user) {
  const department = getAgentDepartment(user);

  if (department === "IT") {
    return "IT Support";
  }

  if (department === "SAP") {
    const moduleCode = getSAPModule(user);

    return moduleCode
      ? `SAP ${moduleCode} - ${SAP_MODULE_NAMES[moduleCode]}`
      : "SAP Support";
  }

  return (
    user?.department_name ||
    user?.department?.name ||
    (typeof user?.department === "string"
      ? user.department
      : "Department")
  );
}

/* =========================================
   TICKET STATISTIC CARDS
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

/* =========================================
   STATUS LABELS
========================================= */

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
   FORMAT DATE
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
   AGENT DASHBOARD
========================================= */

export default function AgentDashboard({ user }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [refreshCount, setRefreshCount] = useState(0);

  const [lastUpdated, setLastUpdated] = useState(null);

  // The dedicated agent endpoint uses the same SLA calculation as SLA Alerts.
  const [slaSummary, setSlaSummary] = useState(null);
  const [slaLoading, setSlaLoading] = useState(true);
  const [slaError, setSlaError] = useState(false);

  const department = getAgentDepartment(user);

  const sapModule = getSAPModule(user);

  const services = getAgentServices(user);

  const workspaceName = getWorkspaceName(user);

  /* =========================================
     LOAD DASHBOARD
  ========================================= */

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const response = await api.get("/dashboard");

        if (active) {
          setData(response.data);
          setLastUpdated(new Date());
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(errorMessage(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, [
    refreshCount,
    user?.id,
    user?.employee_id,
    department,
    sapModule,
  ]);

  /* =========================================
     LOAD PERSONAL SLA COUNTS

     Keep this separate so a temporary SLA API failure does not
     prevent the rest of the agent dashboard from loading.
  ========================================= */

  useEffect(() => {
    if (
      !user ||
      normalize(user.role) !== "AGENT" ||
      user.is_active === false
    ) {
      setSlaSummary(null);
      setSlaLoading(false);
      setSlaError(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadSlaSummary() {
      setSlaLoading(true);
      setSlaError(false);
      setSlaSummary(null);

      try {
        const { data: result } = await api.get("/agent/sla-alerts", {
          signal: controller.signal,
        });

        const summary = result?.summary;
        if (
          !summary ||
          !Number.isFinite(summary.breached) ||
          !Number.isFinite(summary.due_soon)
        ) {
          throw new Error("Invalid SLA summary");
        }

        if (active) setSlaSummary(summary);
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setSlaSummary(null);
          setSlaError(true);
        }
      } finally {
        if (active) setSlaLoading(false);
      }
    }

    loadSlaSummary();

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshCount, user?.id, user?.role, user?.is_active, department, sapModule]);

  /* =========================================
     REFRESH DASHBOARD
  ========================================= */

  function refreshDashboard() {
    setRefreshCount((previous) => previous + 1);
  }

  /* =========================================
     LOADING STATE
  ========================================= */

  if (loading && !data) {
    return (
      <div className="agent-loading">
        <RefreshCw
          size={24}
          className="agent-refresh-spin"
        />

        Loading agent dashboard...
      </div>
    );
  }

  /* =========================================
     ERROR STATE
  ========================================= */

  if (error) {
    return (
      <div className="agent-dashboard">
        <div className="agent-panel">
          <div className="error">{error}</div>

          <button
            type="button"
            className="agent-refresh-button"
            onClick={refreshDashboard}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="agent-dashboard">

      {/* =====================================
          WELCOME SECTION
      ===================================== */}

      <section className="agent-welcome">

        <div>

          <span className="agent-eyebrow">
            {department === "SAP"
              ? `SAP ${sapModule} AGENT WORKSPACE`
              : department === "IT"
              ? "IT SUPPORT AGENT WORKSPACE"
              : "AGENT WORKSPACE"}
          </span>

          <h1>
            Welcome,{" "}
            {user?.full_name?.split(" ")[0] || "Agent"}!
          </h1>

          <p>
            Manage your assigned tickets, department
            services, service requests and SLA performance.
          </p>

          <div className="agent-welcome-meta">

            <span>
              <Building2 size={15} />
              {workspaceName}
            </span>

          </div>

        </div>

        <div className="agent-welcome-icon">

          {department === "SAP" ? (
            <Database size={46} />
          ) : (
            <Headset size={46} />
          )}

        </div>

      </section>


      {/* =====================================
          TICKET OVERVIEW
      ===================================== */}

      <div className="agent-section-heading">

        <div>

          <h2>My Ticket Overview</h2>

          <p>
            Statistics of tickets assigned to your account
          </p>

        </div>

        <div className="agent-overview-actions">

          {lastUpdated && (
            <span className="agent-last-updated">

              Updated:{" "}

              {lastUpdated.toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
              })}

            </span>
          )}

          <button
            type="button"
            className="agent-refresh-button"
            disabled={loading}
            onClick={refreshDashboard}
          >

            <RefreshCw
              size={16}
              className={
                loading ? "agent-refresh-spin" : ""
              }
            />

            {loading ? "Refreshing..." : "Refresh"}

          </button>

          <Link
            to="/tickets?scope=assigned"
            className="agent-text-link"
          >
            View My Tickets
            <ArrowRight size={16} />
          </Link>

        </div>

      </div>

      {/* =====================================
          TICKET STATISTICS
      ===================================== */}

      <section className="agent-stat-grid">

        <div className="agent-stat-card total-card">

          <div className="agent-stat-top">

            <span>Total My Tickets</span>

            <Ticket size={21} />

          </div>

          <strong>{data.total ?? 0}</strong>

          <small>Tickets assigned to me</small>

        </div>

        {cards.map(
          ({ key, label, color, icon: Icon }) => (

            <Link
              key={key}
              to={`/tickets?scope=assigned&status=${encodeURIComponent(
                statusLabels[key]
              )}`}
              className={`agent-stat-card ${color}`}
            >

              <div className="agent-stat-top">

                <span>{label}</span>

                <Icon size={21} />

              </div>

              <strong>{data[key] ?? 0}</strong>

              <small>

                View assigned tickets

                <ArrowRight size={12} />

              </small>

            </Link>

          )
        )}

        {/* ESCALATED TICKETS: only the signed-in agent's assigned tickets */}
        <Link
          to="/dashboard?view=escalated"
          className="agent-stat-card red"
        >
          <div className="agent-stat-top">
            <span>Escalated Tickets</span>
            <Siren size={21} />
          </div>

          <strong>{data.escalated ?? "—"}</strong>

          <small>
            View escalated tickets
            <ArrowRight size={12} />
          </small>
        </Link>

        {/* SLA ALERTS: breached + due-soon tickets, not all SLA tickets */}
        <Link
          to="/agent/sla-alerts"
          className="agent-stat-card orange"
        >
          <div className="agent-stat-top">
            <span>SLA Alerts</span>
            <Timer size={21} />
          </div>

          <strong>
            {slaSummary
              ? slaSummary.breached + slaSummary.due_soon
              : "—"}
          </strong>

          <small>
            {slaLoading
              ? "Loading SLA alerts…"
              : slaError
              ? "SLA data unavailable"
              : "Breached and due soon"}
            <ArrowRight size={12} />
          </small>
        </Link>

      </section>

      {/* =====================================
          RECENT ASSIGNED TICKETS
      ===================================== */}

      <section className="agent-content-grid">

        <div className="agent-panel">

          <div className="agent-panel-heading">

            <div>

              <h3>My Recent Tickets</h3>

              <p>Latest tickets assigned to you</p>

            </div>

            <Link to="/tickets?scope=assigned">
              View My Tickets
            </Link>

          </div>

          <div className="agent-table-wrap">

            <table className="agent-table">

              <thead>

                <tr>
                  <th>Ticket ID</th>
                  <th>Subject</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>

              </thead>

              <tbody>

                {(data.recent_tickets || []).map(
                  (ticket) => (

                    <tr key={ticket.id}>

                      <td className="agent-ticket-number">

                        {ticket.ticket_number}

                      </td>

                      <td>{ticket.subject}</td>

                      <td>

                        <span
                          className={`agent-priority ${String(
                            ticket.priority || ""
                          ).toLowerCase()}`}
                        >

                          {ticket.priority}

                        </span>

                      </td>

                      <td>

                        <span className="agent-status">

                          {ticket.status}

                        </span>

                      </td>

                      <td>

                        {formatDate(ticket.created_at)}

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

                  )
                )}

                {(!data.recent_tickets ||
                  data.recent_tickets.length === 0) && (

                  <tr>

                    <td
                      colSpan="6"
                      className="agent-empty"
                    >

                      No tickets assigned to you yet.

                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </div>

        {/* =====================================
            QUICK ACCESS
        ===================================== */}

        <div className="agent-panel agent-quick-panel">

          <h3>Quick Access</h3>

          <p>Frequently used agent tools</p>

          <Link to="/tickets?scope=assigned&status=New">

            <span className="quick-icon blue">

              <Ticket />

            </span>

            <span>

              <strong>New Tickets</strong>

              <small>View new assigned tickets</small>

            </span>

            <ArrowRight size={17} />

          </Link>

          <Link to="/dashboard?view=escalated">
            <span className="quick-icon red">
              <Siren />
            </span>
            <span>
              <strong>Escalated Tickets</strong>
              <small>Review your active escalations</small>
            </span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/agent/sla-alerts">
            <span className="quick-icon orange">
              <Timer />
            </span>
            <span>
              <strong>SLA Alerts</strong>
              <small>Monitor your ticket deadlines</small>
            </span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/agent/activity-history">
            <span className="quick-icon purple">
              <History />
            </span>
            <span>
              <strong>Activity History</strong>
              <small>Review your ticket activity</small>
            </span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/agent/knowledge-base">
            <span className="quick-icon blue"><BookOpen /></span>
            <span><strong>Knowledge Base</strong><small>Browse support guides</small></span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/agent/resolution-templates">
            <span className="quick-icon purple"><ClipboardList /></span>
            <span><strong>Resolution Templates</strong><small>Prepare resolution notes</small></span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/agent/announcements">
            <span className="quick-icon orange"><Megaphone /></span>
            <span><strong>Announcements</strong><small>Read department updates</small></span>
            <ArrowRight size={17} />
          </Link>

          <Link to="/ticket-calendar">

            <span className="quick-icon purple">

              <CalendarDays />

            </span>

            <span>

              <strong>Ticket Calendar</strong>

              <small>View ticket schedules</small>

            </span>

            <ArrowRight size={17} />

          </Link>

          <Link to="/reports">

            <span className="quick-icon green">

              <Activity />

            </span>

            <span>

              <strong>My Reports</strong>

              <small>View your performance</small>

            </span>

            <ArrowRight size={17} />

          </Link>

          <Link to="/sla-measurement">

            <span className="quick-icon orange">

              <Clock />

            </span>

            <span>

              <strong>SLA Measurement</strong>

              <small>View service targets</small>

            </span>

            <ArrowRight size={17} />

          </Link>

        </div>

      </section>

      {/* =====================================
          TICKET STATUS SUMMARY
      ===================================== */}

      <section className="agent-bottom-grid">

        <div className="agent-panel">

          <h3>Ticket Status Summary</h3>

          <p>Distribution of your assigned tickets</p>

          {(data.status_chart || []).map((item) => {

            const percentage = data.total
              ? Math.min(
                  100,
                  Math.max(
                    0,
                    Math.round(
                      (item.value / data.total) * 100
                    )
                  )
                )
              : 0;

            return (

              <div
                className="agent-progress-item"
                key={item.name}
              >

                <div>

                  <span>{item.name}</span>

                  <strong>{item.value}</strong>

                </div>

                <div className="agent-progress-track">

                  <div
                    style={{
                      width: `${percentage}%`,
                    }}
                  />

                </div>

              </div>

            );
          })}

        </div>

        {/* =====================================
            SLA MONITORING
        ===================================== */}

        <div className="agent-panel agent-sla-panel">

          <div className="agent-sla-icon">

            <Clock size={26} />

          </div>

          <h3>SLA Monitoring</h3>

          <p>
            Resolution SLA alerts for your assigned tickets
          </p>

          <strong>

            {slaSummary ? slaSummary.breached : "—"}

          </strong>

          <span>Breached tickets</span>

          <p>
            {slaLoading
              ? "Loading SLA status…"
              : slaError
              ? "SLA data unavailable. Refresh to retry."
              : `${slaSummary?.due_soon ?? 0} ticket(s) due soon`}
          </p>

          <Link to="/agent/sla-alerts">

            View SLA Alerts

            <ArrowRight size={15} />

          </Link>

        </div>

      </section>

    </div>
  );
}
