import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  useSearchParams,
} from "react-router-dom";

import {
  Download,
  Search,
  RefreshCw,
  ShieldCheck,
  Building2,
  Database,
  X,
} from "lucide-react";

import api, { errorMessage } from "../api";
import { ResolutionTemplatePicker } from "./ResolutionTemplates";

import "../styles/index.css";

/* =========================================
   CONFIGURATION
========================================= */

const PAGE_SIZE = 20;

const SLA_REFRESH_INTERVAL_MS = 30000;

const IST_OFFSET_MS =
  (5 * 60 + 30) * 60 * 1000;

const APPROVAL_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Not Required",
];

const APPROVAL_TONES = new Map([
  ["Pending", "pending"],
  ["Approved", "approved"],
  ["Rejected", "rejected"],
  ["Not Required", "not-required"],
]);

const PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

/* =========================================
   QUICK STATUS TRANSITIONS (MANAGER + ASSIGNED AGENT)
   Keep in sync with the backend TRANSITIONS.
   Reopening from this table is manager-only.
========================================= */

const QUICK_STATUS_TRANSITIONS = {
  New: ["Assigned", "In Progress"],
  Assigned: ["In Progress", "Pending User", "On Hold"],
  "In Progress": ["Pending User", "On Hold", "Resolved"],
  "Pending User": ["In Progress"],
  "On Hold": ["In Progress"],
  Reopened: ["Assigned", "In Progress"],
  Resolved: ["Reopened"],
  Closed: [],
  Archived: [],
};

const QUICK_STATUS_NOTE_REQUIRED = new Set([
  "Pending User",
  "On Hold",
  "Resolved",
  "Reopened",
]);

const QUICK_STATUS_REQUIRES_ASSIGNMENT = new Set([
  "Assigned",
  "In Progress",
  "Resolved",
]);

const EMPTY_DATA = {
  items: [],
  total: 0,
};

const SLA_COLUMN_KEYS = new Set([
  "sla_elapsed_minutes",
  "sla_remaining_minutes",
  "sla_percentage",
]);

const TERMINAL_SLA_STATUSES = new Set([
  "resolved",
  "closed",
  "archived",
  "rejected",
  "cancelled",
  "canceled",
]);

/* =========================================
   TICKET TABLE COLUMNS
========================================= */

const TICKET_COLUMNS = [
  {
    header: "Ticket ID",
    key: "ticket_number",
    width: 20,
  },
  {
    header: "Subject",
    key: "subject",
    width: 48,
  },
  {
    header: "Requester Email",
    key: "requester_email",
    width: 36,
  },
  {
    header: "Department",
    key: "department",
    width: 22,
  },
  {
    header: "Category",
    key: "category",
    width: 26,
  },
  {
    header: "Priority",
    key: "priority",
    width: 16,
  },
  {
    header: "Approval Status",
    key: "approval_status",
    width: 20,
  },
  {
    header: "Status",
    key: "status",
    width: 20,
  },
  {
    header: "Assigned Agent",
    key: "agent_name",
    width: 24,
  },
  {
    header: "Elapsed Time",
    key: "sla_elapsed_minutes",
    width: 20,
  },
  {
    header: "Remaining Time",
    key: "sla_remaining_minutes",
    width: 23,
  },
  {
    header: "SLA Consumed",
    key: "sla_percentage",
    width: 20,
  },
  {
    header: "Created Date",
    key: "created_at",
    width: 28,
  },
];

/* =========================================
   DATE FORMAT
========================================= */

function parseTicketDate(value) {
  if (!value) return null;

  let timestamp = String(value)
    .trim()
    .replace(" ", "T");

  if (/T.*[+-]\d{2}$/.test(timestamp)) {
    timestamp += ":00";
  }

  if (
    !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
  ) {
    timestamp += "Z";
  }

  const instant = Date.parse(timestamp);

  return Number.isNaN(instant)
    ? null
    : new Date(instant);
}

function formatCreatedDate(value) {
  const date = parseTicketDate(value);

  if (!date) return "—";

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function toExcelIndiaTime(value) {
  const date = parseTicketDate(value);

  if (!date) return null;

  return new Date(
    date.getTime() + IST_OFFSET_MS
  );
}

/* =========================================
   VALIDATE SLA NUMBER
========================================= */

function nonnegativeNumber(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) &&
    number >= 0
    ? number
    : null;
}

/* =========================================
   FORMAT SLA TIME
========================================= */

function formatSlaMinutes(value) {
  const minutes = nonnegativeNumber(value);

  if (minutes === null) {
    return "—";
  }

  if (minutes > 0 && minutes < 1) {
    return "<1m";
  }

  const whole = Math.floor(minutes);

  const hours = Math.floor(whole / 60);

  const mins = whole % 60;

  return hours
    ? `${hours}h ${String(mins).padStart(
        2,
        "0"
      )}m`
    : `${mins}m`;
}

/* =========================================
   FORMAT SLA PERCENTAGE
========================================= */

function formatSlaPercentage(value) {
  if (value === null) {
    return "—";
  }

  const display =
    value < 100
      ? Math.min(
          99.99,
          Math.floor(value * 100 + 1e-8) /
            100
        )
      : Math.round(value * 100) / 100;

  return `${display
    .toFixed(2)
    .replace(/\.?0+$/, "")}%`;
}

/* =========================================
   GET SLA INFORMATION FROM BACKEND
========================================= */

function getSlaSnapshot(ticket) {
  const elapsed = nonnegativeNumber(
    ticket.sla_elapsed_minutes
  );

  const remaining = nonnegativeNumber(
    ticket.sla_remaining_minutes
  );

  const overdue = nonnegativeNumber(
    ticket.sla_overdue_minutes
  );

  const percentage = nonnegativeNumber(
    ticket.sla_percentage
  );

  const terminal =
    TERMINAL_SLA_STATUSES.has(
      String(ticket.status || "")
        .trim()
        .toLowerCase()
    );

  const paused =
    ticket.sla_paused === true;

  const breached =
    typeof ticket.sla_breached === "boolean"
      ? ticket.sla_breached
      : percentage !== null &&
        percentage >= 100;

  const available =
    elapsed !== null &&
    percentage !== null;

  let tone = "inactive";

  let label =
    ticket.sla_status === "Historical" ||
    terminal
      ? "Historical"
      : ticket.sla_status === "Not Started"
      ? "Not started"
      : "Not available";

  if (available) {
    tone = breached
      ? "breached"
      : paused
      ? "paused"
      : percentage >= 75
      ? "risk"
      : "within";

    label = terminal
      ? breached
        ? "Stopped · Breached"
        : "Stopped"
      : breached
      ? paused
        ? "Breached · Paused"
        : "Breached"
      : paused
      ? "Paused"
      : percentage >= 75
      ? "At risk"
      : "Within SLA";
  }

  const remainingText =
    overdue !== null && overdue > 0
      ? `${formatSlaMinutes(overdue)} overdue`
      : formatSlaMinutes(remaining);

  return {
    available,
    elapsedText: formatSlaMinutes(elapsed),
    remainingText,
    percentage,
    percentageText:
      formatSlaPercentage(percentage),
    tone,
    label,
  };
}

/* =========================================
   TICKET TABLE CELL
========================================= */

function ticketCell(ticket, key) {
  if (key === "approval_status") {
    const approval = ticket.approval_status;
    const tone = APPROVAL_TONES.get(approval) || "unknown";

    return (
      <span className={`rppl-ticket-approval-badge rppl-ticket-approval-badge--${tone}`}>
        {approval || "—"}
      </span>
    );
  }

  /* =====================================
     SLA COLUMNS
  ===================================== */

  if (SLA_COLUMN_KEYS.has(key)) {
    const sla = getSlaSnapshot(ticket);

    // ELAPSED TIME

    if (key === "sla_elapsed_minutes") {
      return (
        <span className="ticket-sla-time">
          {sla.elapsedText}
        </span>
      );
    }

    // REMAINING TIME

    if (key === "sla_remaining_minutes") {
      return (
        <span
          className={`ticket-sla-time ticket-sla-tone--${sla.tone}`}
        >
          {sla.remainingText}
        </span>
      );
    }

    // SLA CONSUMED

    return (
      <div
        className={`ticket-sla-consumed ticket-sla-tone--${sla.tone}`}
      >
        <span className="ticket-sla-percentage">
          {sla.percentageText}
        </span>

        {sla.available && (
          <span
            className="ticket-sla-track"
            aria-hidden="true"
          >
            <span
              className="ticket-sla-fill"
              style={{
                width: `${Math.min(
                  100,
                  sla.percentage
                )}%`,
              }}
            />
          </span>
        )}

        <span className="ticket-sla-label">
          {sla.label}
        </span>
      </div>
    );
  }

  /* =====================================
     CREATED DATE
  ===================================== */

  if (key === "created_at") {
    return formatCreatedDate(
      ticket.created_at
    );
  }

  /* =====================================
     PRIORITY
  ===================================== */

  if (key === "priority" && ticket.priority) {
    return (
      <span
        className={`priority ${String(
          ticket.priority
        ).toLowerCase()}`}
      >
        {ticket.priority}
      </span>
    );
  }

  /* =====================================
     STATUS
  ===================================== */

  if (key === "status" && ticket.status) {
    const statusClass = String(ticket.status)
      .toLowerCase()
      .replace(/\s+/g, "-");

    return (
      <span
        className={`ticket-status ${statusClass}`}
      >
        {ticket.status}
      </span>
    );
  }

  /* =====================================
     ASSIGNED AGENT
  ===================================== */

  if (key === "agent_name") {
    return ticket.agent_name || "Unassigned";
  }

  return ticket[key] ?? "—";
}

/* =========================================
   REMOVE DUPLICATE TICKETS
========================================= */

function uniqueTickets(tickets = []) {
  return Array.from(
    new Map(
      tickets.map((ticket) => [
        ticket.id,
        ticket,
      ])
    ).values()
  );
}

/* =========================================
   GET TICKETS
========================================= */

async function getTicketsPage(
  filters,
  page,
  signal
) {
  const response = await api.get("/tickets", {
    signal,

    params: {
      ...filters,
      page,
      limit: PAGE_SIZE,
    },
  });

  if (
    filters.assignment === "unassigned" &&
    response.data?.assignment !== "unassigned"
  ) {
    throw new Error(
      "Update the backend to enable unassigned ticket filtering."
    );
  }

  return response.data;
}

/* =========================================
   GET ALL FILTERED TICKETS FOR EXPORT
========================================= */

async function getTicketsForExport(filters) {
  const firstPage = await getTicketsPage(
    filters,
    1
  );

  const tickets = [
    ...(firstPage.items || []),
  ];

  const totalPages = Math.ceil(
    firstPage.total / PAGE_SIZE
  );

  for (
    let page = 2;
    page <= totalPages;
    page += 1
  ) {
    const result = await getTicketsPage(
      filters,
      page
    );

    tickets.push(
      ...(result.items || [])
    );
  }

  const unique = uniqueTickets(tickets);

  if (
    tickets.length !== firstPage.total ||
    unique.length !== tickets.length
  ) {
    throw new Error(
      "The ticket list changed during export. Please try again."
    );
  }

  return unique;
}

/* =========================================
   EXCEL EXPORT
========================================= */

async function downloadTicketsExcel(tickets) {
  const { default: ExcelJS } =
    await import("exceljs");

  const workbook =
    new ExcelJS.Workbook();

  workbook.creator =
    "RPPL Service Desk";

  const sheet = workbook.addWorksheet(
    "Tickets"
  );

  sheet.columns = TICKET_COLUMNS.map(
    (column) => ({
      ...column,

      header:
        column.key === "created_at"
          ? "Created Date (IST)"
          : column.header,
    })
  );

  /* =====================================
     EXPORT SLA INFORMATION
  ===================================== */

  for (const ticket of tickets) {
    const sla = getSlaSnapshot(ticket);

    sheet.addRow({
      ...ticket,

      agent_name:
        ticket.agent_name || "Unassigned",

      sla_elapsed_minutes:
        sla.elapsedText,

      sla_remaining_minutes:
        sla.remainingText,

      sla_percentage:
        sla.percentage === null
          ? sla.label
          : `${sla.percentageText} (${sla.label})`,

      created_at: toExcelIndiaTime(
        ticket.created_at
      ),
    });
  }

  sheet.getColumn("created_at").numFmt =
    "dd-mm-yyyy hh:mm:ss AM/PM";

  sheet.getRow(1).height = 26;

  sheet.getRow(1).font = {
    bold: true,

    color: {
      argb: "FFFFFFFF",
    },
  };

  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",

    fgColor: {
      argb: "FF172554",
    },
  };

  sheet.getRow(1).alignment = {
    vertical: "middle",
    horizontal: "center",
  };

  sheet.views = [
    {
      state: "frozen",
      ySplit: 1,
    },
  ];

  sheet.autoFilter = {
    from: {
      row: 1,
      column: 1,
    },

    to: {
      row: 1,
      column: TICKET_COLUMNS.length,
    },
  };

  const buffer =
    await workbook.xlsx.writeBuffer();

  const blob = new Blob([buffer], {
    type:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const indiaDate = new Date(
    Date.now() + IST_OFFSET_MS
  )
    .toISOString()
    .slice(0, 10);

  const url = URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = url;

  link.download =
    `RPPL-Tickets-${indiaDate}.xlsx`;

  document.body.appendChild(link);

  link.click();

  link.remove();

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );
}

/* =========================================
   MAIN TICKETS COMPONENT
========================================= */

export default function Tickets({ user }) {
  const [params, setParams] =
    useSearchParams();

  const status =
    params.get("status") || "";

  const assignment =
    params.get("assignment") || "";

  const isUnassigned =
    assignment === "unassigned";

  const category =
    params.get("category") || "";

  /* ======================================
     USER PERMISSIONS
  ====================================== */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isAdmin = role === "admin";

  const isAgent = role === "agent";

  const isManager = [
    "manager",
    "ho_admin",
  ].includes(role);

  // Match the actual roles accepted by the backend status endpoint.
  // Admins intentionally remain read-only in this ticket table.
  const canQuickUpdate = isAgent || role === "manager";

  /* ======================================
     FILTER STATES
  ====================================== */

  const [search, setSearch] =
    useState("");

  const [priority, setPriority] =
    useState("");

  const [approvalStatus, setApprovalStatus] = useState("");

  const [departmentId, setDepartmentId] =
    useState("");

  const [departments, setDepartments] =
    useState([]);

  const [
    departmentError,
    setDepartmentError,
  ] = useState("");

  /* ======================================
     DEPARTMENT SERVICES
  ====================================== */

  const [workspace, setWorkspace] =
    useState(null);

  const [services, setServices] =
    useState([]);

  const [serviceError, setServiceError] =
    useState("");

  const [
    servicesLoading,
    setServicesLoading,
  ] = useState(true);

  /* ======================================
     TICKET STATES
  ====================================== */

  const [page, setPage] =
    useState(1);

  const [data, setData] =
    useState(EMPTY_DATA);

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [lastUpdated, setLastUpdated] =
    useState(null);

  /* ======================================
     EXPORT STATES
  ====================================== */

  const [exporting, setExporting] =
    useState(false);

  const [
    exportMessage,
    setExportMessage,
  ] = useState("");

  /* ======================================
     TICKET DETAILS
  ====================================== */

  const [
    selectedTicket,
    setSelectedTicket,
  ] = useState(null);

  const detailsDialog = useRef(null);

  /* ======================================
     QUICK TICKET STATUS UPDATE
  ====================================== */

  const [quickStatus, setQuickStatus] = useState(null);
  const [quickNotes, setQuickNotes] = useState("");
  const [quickStatusError, setQuickStatusError] = useState("");
  const [statusFeedback, setStatusFeedback] = useState(null);
  const [savingTicketId, setSavingTicketId] = useState(null);

  const quickStatusDialog = useRef(null);
  const quickStatusLock = useRef(false);
  const quickStatusAccount = useRef(user?.id);

  // Prevent results from a previous account reaching a new account.
  quickStatusAccount.current = user?.id;

  useEffect(() => {
    const dialog = quickStatusDialog.current;
    if (!dialog) return;

    if (quickStatus && !dialog.open) {
      dialog.showModal();
    } else if (!quickStatus && dialog.open) {
      dialog.close();
    }
  }, [quickStatus]);

  useEffect(() => {
    setQuickStatus(null);
    setQuickNotes("");
    setQuickStatusError("");
    setStatusFeedback(null);
  }, [user?.id]);


  /* ======================================
     WORKSPACE INFORMATION
  ====================================== */

  const departmentCode = String(
    workspace?.department_code ||
      user?.department_code ||
      ""
  )
    .trim()
    .toUpperCase();

  const isSAP = [
    "SAP",
    "SAP SUPPORT",
  ].includes(departmentCode);

  const sapModule =
    workspace?.sub_department_code ||
    user?.sub_department_code ||
    "";

  const departmentName =
    workspace?.department ||
    user?.department?.name ||
    user?.department ||
    "Assigned Department";

  const subDepartmentName =
    workspace?.sub_department ||
    user?.sub_department ||
    "";

  const effectiveDepartmentId =
    isAdmin
      ? departmentId
      : workspace?.department_id ||
        user?.department_id ||
        "";

  /* ======================================
     ACTIVE FILTERS
  ====================================== */

  const activeFilters = {
    status,

    assignment:
      assignment || undefined,

    category,

    priority,
    approval_status: approvalStatus,
    department_id:
      effectiveDepartmentId || undefined,

    search: search.trim(),
  };

  const invalidCategory =
    !isAdmin &&
    !servicesLoading &&
    !serviceError &&
    Boolean(category) &&
    !services.includes(category);

  const canLoadTickets =
    Boolean(user) &&
    (
      isAdmin ||
      (
        (isAgent || isManager) &&
        !servicesLoading &&
        !serviceError &&
        Boolean(effectiveDepartmentId)
      )
    ) &&
    !invalidCategory;

  /* ======================================
     LOAD DEPARTMENTS
     ADMIN ONLY
  ====================================== */

  useEffect(() => {
    let active = true;

    if (!isAdmin) {
      setDepartments([]);

      setDepartmentError("");

      return;
    }

    async function loadDepartments() {
      try {
        const response = await api.get(
          "/departments"
        );

        if (active) {
          const items = Array.isArray(
            response.data
          )
            ? response.data
            : [];

          setDepartments(
            Array.from(
              new Map(
                items.map((item) => [
                  item.id,
                  item,
                ])
              ).values()
            )
          );

          setDepartmentError("");
        }
      } catch (err) {
        if (active) {
          setDepartmentError(
            errorMessage(err)
          );
        }
      }
    }

    loadDepartments();

    return () => {
      active = false;
    };
  }, [isAdmin, user?.id]);

  /* ======================================
     LOAD AUTHORIZED DEPARTMENT SERVICES
  ====================================== */

  useEffect(() => {
    let active = true;

    setServicesLoading(true);

    setServiceError("");

    setServices([]);

    setWorkspace(null);

    setData(EMPTY_DATA);

    if (!user) {
      setServicesLoading(false);

      return;
    }

    async function loadServices() {
      try {
        const response = await api.get(
          "/department-services"
        );

        if (active) {
          const result =
            response.data || {};

          setWorkspace(result);

          setServices(
            Array.isArray(result.services)
              ? [...new Set(result.services)]
              : []
          );

          setServiceError("");
        }
      } catch (err) {
        if (active) {
          setWorkspace(null);

          setServices([]);

          setServiceError(
            errorMessage(err)
          );
        }
      } finally {
        if (active) {
          setServicesLoading(false);
        }
      }
    }

    loadServices();

    return () => {
      active = false;
    };
  }, [
    user?.id,
    user?.role,
    user?.department_id,
    user?.sub_department_id,
  ]);

  /* ======================================
     RESET PAGINATION
  ====================================== */

  useEffect(() => {
    setPage(1);

    setExportMessage("");
  }, [
    status,
    assignment,
    category,
    search,
    priority,
    approvalStatus,
    effectiveDepartmentId,
    user?.id,
  ]);

  /* ======================================
     FETCH TICKETS
     AUTOMATIC SLA REFRESH
  ====================================== */

  useEffect(() => {
    if (!canLoadTickets) {
      setData(EMPTY_DATA);

      setLastUpdated(null);

      setLoading(false);

      return;
    }

    let active = true;

    let timeout;

    let hasSnapshot = false;

    const controller =
      new AbortController();

    setLoading(true);

    setError("");

    const filters = {
      status,

      assignment:
        assignment || undefined,

      category,

      priority,
      approval_status: approvalStatus,
      department_id:
        effectiveDepartmentId || undefined,

      search: search.trim(),
    };

    /* ====================================
       GET UPDATED SLA VALUES FROM BACKEND
    ==================================== */

    async function fetchTickets(
      initial = false
    ) {
      if (!active) return;

      // Skip background refresh when
      // the browser tab is hidden.

      if (
        !initial &&
        document.visibilityState === "hidden"
      ) {
        timeout = window.setTimeout(
          fetchTickets,
          SLA_REFRESH_INTERVAL_MS
        );

        return;
      }

      try {
        const result =
          await getTicketsPage(
            filters,
            page,
            controller.signal
          );

        if (!active) return;

        const items = uniqueTickets(
          result.items || []
        );

        setData({
          items,

          total: result.total || 0,
        });

        // Update SLA information in the
        // currently opened ticket dialog.

        setSelectedTicket((current) =>
          current
            ? items.find(
                (ticket) =>
                  ticket.id === current.id
              ) || current
            : null
        );

        setLastUpdated(new Date());

        setError("");

        hasSnapshot = true;
      } catch (err) {
        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        if (!hasSnapshot) {
          setData(EMPTY_DATA);

          setLastUpdated(null);

          setError(
            errorMessage(err)
          );
        } else {
          setError(
            "SLA refresh failed. Showing the last successful update."
          );
        }
      } finally {
        if (active) {
          setLoading(false);

          timeout = window.setTimeout(
            fetchTickets,
            SLA_REFRESH_INTERVAL_MS
          );
        }
      }
    }

    // Initial request with search debounce.

    timeout = window.setTimeout(
      () => fetchTickets(true),
      250
    );

    // Prevent duplicate polling requests.

    return () => {
      active = false;

      controller.abort();

      window.clearTimeout(timeout);
    };
  }, [
    status,
    assignment,
    category,
    search,
    priority,
    approvalStatus,
    effectiveDepartmentId,
    page,
    refreshCount,
    user?.id,
    canLoadTickets,
  ]);

  /* ======================================
     OPEN TICKET DETAILS DIALOG
  ====================================== */

  useEffect(() => {
    const dialog =
      detailsDialog.current;

    if (
      selectedTicket &&
      dialog &&
      !dialog.open
    ) {
      dialog.showModal();
    }
  }, [selectedTicket]);

  /* ======================================
     CLOSE DETAILS ON ACCOUNT CHANGE
  ====================================== */

  useEffect(() => {
    if (detailsDialog.current?.open) {
      detailsDialog.current.close();
    }

    setSelectedTicket(null);
  }, [user?.id]);

  /* ======================================
     SERVICE SELECTION
  ====================================== */

  function handleServiceChange(event) {
    const value = event.target.value;

    const nextParams =
      new URLSearchParams(params);

    if (value) {
      nextParams.set(
        "category",
        value
      );
    } else {
      nextParams.delete("category");
    }

    setPage(1);

    setExportMessage("");

    setParams(nextParams);
  }

  /* ======================================
     DEPARTMENT SELECTION
  ====================================== */

  function handleDepartmentChange(event) {
    setDepartmentId(
      event.target.value
    );

    setPage(1);

    const nextParams =
      new URLSearchParams(params);

    nextParams.delete("category");

    setParams(nextParams);
  }

  /* ======================================
     MANUAL REFRESH
  ====================================== */

  /* ======================================
     MANAGER AND AGENT QUICK STATUS UPDATE
  ====================================== */

  function getQuickStatusOptions(ticket) {
    if (
      !canQuickUpdate ||
      user?.is_active === false ||
      user?.id == null ||
      !ticket
    ) {
      return [];
    }

    // Managers may process any ticket in their authenticated department.
    // Agents must be the assigned agent; the existing scoped API also
    // enforces department/SAP module access for every request.
    if (role === "manager") {
      const managerDepartmentId =
        user?.department_id ?? workspace?.department_id;

      if (
        managerDepartmentId == null ||
        managerDepartmentId === "" ||
        ticket.department_id == null ||
        String(ticket.department_id) !== String(managerDepartmentId)
      ) {
        return [];
      }
    } else if (
      ticket.assigned_to == null ||
      String(ticket.assigned_to) !== String(user.id)
    ) {
      return [];
    }

    const available = QUICK_STATUS_TRANSITIONS[ticket.status] || [];

    return available.filter((nextStatus) => {
      // Reopening starts a new SLA cycle and is manager-only here.
      if (nextStatus === "Reopened" && role !== "manager") {
        return false;
      }

      // Match existing backend assignment/category validation.
      if (
        QUICK_STATUS_REQUIRES_ASSIGNMENT.has(nextStatus) &&
        !ticket.assigned_to
      ) {
        return false;
      }

      if (
        nextStatus === "Resolved" &&
        ticket.category === "Unclassified"
      ) {
        return false;
      }

      return true;
    });
  }

  function closeQuickStatusDialog() {
    if (quickStatusLock.current) return;

    setQuickStatus(null);
    setQuickNotes("");
    setQuickStatusError("");
  }

  function handleQuickStatusChange(ticket, nextStatus) {
    if (
      quickStatusLock.current ||
      nextStatus === ticket.status ||
      !getQuickStatusOptions(ticket).includes(nextStatus)
    ) {
      return;
    }

    setStatusFeedback(null);
    setQuickStatusError("");

    // Open only a notes dialog, never the full ticket details page.
    if (QUICK_STATUS_NOTE_REQUIRED.has(nextStatus)) {
      setQuickStatus({ ticket, nextStatus });
      setQuickNotes("");
      return;
    }

    void saveQuickStatus(ticket, nextStatus);
  }

  async function saveQuickStatus(
    ticket,
    nextStatus,
    notes = "",
    fromDialog = false
  ) {
    if (quickStatusLock.current) return;

    const accountId = user?.id;

    function showError(message) {
      if (quickStatusAccount.current !== accountId) return;

      if (fromDialog) {
        setQuickStatusError(message);
      } else {
        setStatusFeedback({ type: "error", message });
      }
    }

    if (!getQuickStatusOptions(ticket).includes(nextStatus)) {
      showError("This status change is not permitted.");
      return;
    }

    const cleanNotes = notes.trim();

    if (
      QUICK_STATUS_NOTE_REQUIRED.has(nextStatus) &&
      !cleanNotes
    ) {
      showError(
        nextStatus === "Resolved"
          ? "Please enter resolution notes."
          : "Please enter a reason."
      );
      return;
    }

    const maximumLength = nextStatus === "Resolved" ? 20000 : 2000;

    if (cleanNotes.length > maximumLength) {
      showError(`Notes cannot exceed ${maximumLength} characters.`);
      return;
    }

    quickStatusLock.current = true;
    setSavingTicketId(ticket.id);
    setQuickStatusError("");
    setStatusFeedback(null);

    try {
      const payload = {
        status: nextStatus,
        // The backend checks this under the existing row lock.
        expected_status: ticket.status,
      };

      if (nextStatus === "Resolved") {
        payload.resolution_notes = cleanNotes;
      } else if (
        nextStatus === "Pending User" ||
        nextStatus === "On Hold" ||
        nextStatus === "Reopened"
      ) {
        payload.remarks = cleanNotes;
      }

      const response = await api.patch(
        `/tickets/${ticket.id}/status`,
        payload
      );

      if (quickStatusAccount.current !== accountId) return;

      const updatedTicket = response.data?.ticket;

      // Update the visible row immediately if it still belongs to
      // the current status filter. Re-fetch to restore correct
      // pagination, counters and server-managed SLA values.
      if (updatedTicket) {
        setData((previous) => {
          if (!previous.items.some((item) => item.id === ticket.id)) {
            return previous;
          }

          if (
            (status && updatedTicket.status !== status) ||
            (approvalStatus && updatedTicket.approval_status !== approvalStatus)
          ) {
            return {
              ...previous,
              total: Math.max(0, previous.total - 1),
              items: previous.items.filter((item) => item.id !== ticket.id),
            };
          }

          return {
            ...previous,
            items: previous.items.map((item) =>
              item.id === ticket.id
                ? { ...item, ...updatedTicket }
                : item
            ),
          };
        });
      }

      setQuickStatus(null);
      setQuickNotes("");
      setStatusFeedback({
        type: "success",
        message: `${ticket.ticket_number} updated to ${nextStatus} successfully.`,
      });

      // Preserve the current list, route, filters and pagination.
      setRefreshCount((previous) => previous + 1);

    } catch (err) {
      // If another user changed this ticket while notes were being
      // entered, refresh the list and let the agent select the new
      // available transition rather than overwrite a newer status.
      if (err?.response?.status === 409) {
        if (quickStatusAccount.current === accountId) {
          setQuickStatus(null);
          setQuickNotes("");
          setStatusFeedback({
            type: "error",
            message: errorMessage(err) ||
              "The ticket changed. Please select a status again.",
          });
          setRefreshCount((previous) => previous + 1);
        }
      } else {
        showError(errorMessage(err) || "Unable to update ticket status.");
      }

    } finally {
      quickStatusLock.current = false;
      setSavingTicketId(null);
    }
  }

  function renderTicketStatus(ticket) {
    const options = getQuickStatusOptions(ticket);

    // Admins and tickets with no permitted transitions retain
    // the original read-only status badge.
    if (options.length === 0) {
      return ticketCell(ticket, "status");
    }

    const statusClass = String(ticket.status)
      .toLowerCase()
      .replace(/\s+/g, "-");

    return (
      <select
        className={`quick-status-select ${statusClass}`}
        value={ticket.status}
        disabled={savingTicketId !== null}
        aria-label={`Change status for ${ticket.ticket_number}`}
        onChange={(event) =>
          handleQuickStatusChange(ticket, event.target.value)
        }
      >
        <option value={ticket.status}>
          {savingTicketId === ticket.id ? "Updating..." : ticket.status}
        </option>

        {options.map((nextStatus) => (
          <option key={nextStatus} value={nextStatus}>
            {nextStatus}
          </option>
        ))}
      </select>
    );
  }

  function handleRefresh() {
    setRefreshCount(
      (current) => current + 1
    );

    setExportMessage("");
  }

  /* ======================================
     CLEAR FILTERS
  ====================================== */

  function handleClearFilters() {
    setSearch("");

    setPriority("");
    setApprovalStatus("");

    setDepartmentId("");

    setPage(1);

    setExportMessage("");

    const nextParams =
      new URLSearchParams(params);

    nextParams.delete("category");

    // Preserve sidebar status and assignment.

    setParams(nextParams);
  }

  /* ======================================
     EXPORT FILTERED TICKETS
  ====================================== */

  async function handleExport() {
    if (
      exporting ||
      loading ||
      !canLoadTickets
    ) {
      return;
    }

    setExporting(true);

    setExportMessage("");

    try {
      const tickets =
        await getTicketsForExport(
          activeFilters
        );

      if (tickets.length === 0) {
        setExportMessage(
          "No tickets match the selected filters."
        );

        return;
      }

      await downloadTicketsExcel(tickets);

      setExportMessage(
        `${tickets.length} tickets exported successfully.`
      );
    } catch (err) {
      setExportMessage(
        err.response
          ? errorMessage(err)
          : err.message ||
            "Excel export failed. Please try again."
      );
    } finally {
      setExporting(false);
    }
  }

  /* ======================================
     PAGINATION
  ====================================== */

  const totalPages = Math.max(
    1,
    Math.ceil(
      data.total / PAGE_SIZE
    )
  );

  useEffect(() => {
    if (
      !loading &&
      page > totalPages
    ) {
      setPage(totalPages);
    }
  }, [page, totalPages, loading]);

  const selectedDepartment =
    departments.find(
      (department) =>
        String(department.id) ===
        String(departmentId)
    );

  /* ======================================
     PAGE TITLE
  ====================================== */

  const pageTitle =
    (isUnassigned
      ? "Unassigned Tickets"
      : "") ||
    category ||
    status ||
    (isAgent
      ? "My Tickets"
      : "All Tickets");

  /* ======================================
     RENDER
  ====================================== */

  return (
    <div className="tickets-page">

      {/* ==================================
          PAGE HEADING
      ================================== */}

      <div className="page-heading">
        <div>
          <h1>{pageTitle}</h1>

          <p>
            {isUnassigned
              ? "Manage active tickets awaiting agent assignment"
              : isAgent
              ? "Manage tickets assigned to your workspace"
              : "Manage incoming departmental support requests"}
          </p>
        </div>

        {lastUpdated && (
          <span className="tickets-last-updated">
            Last updated:{" "}

            {lastUpdated.toLocaleTimeString(
              "en-IN",
              {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              }
            )}
          </span>
        )}
      </div>

      {/* ==================================
          AGENT / MANAGER WORKSPACE
      ================================== */}

      {(isAgent || isManager) && (
        <section className="tickets-workspace-banner">

          <div className="tickets-workspace-icon">
            {isSAP ? (
              <Database size={25} />
            ) : (
              <Building2 size={25} />
            )}
          </div>

          <div className="tickets-workspace-content">

            <span className="tickets-workspace-label">
              ASSIGNED WORKSPACE
            </span>

            <h3>
              {departmentName}

              {isSAP && sapModule
                ? ` - ${sapModule}`
                : ""}
            </h3>

            <p>
              {isSAP && isAgent
                ? subDepartmentName ||
                  "SAP module-based ticket access"
                : isAgent
                ? "Access to assigned department services"
                : "Department-level ticket management"}
            </p>

          </div>

          <div className="tickets-workspace-right">

            <span className="tickets-workspace-access">
              <ShieldCheck size={16} />

              Department Access
            </span>

            <span className="tickets-workspace-count">
              {servicesLoading
                ? "Loading..."
                : `${services.length} Services`}
            </span>

          </div>

        </section>
      )}

      {/* ==================================
          FILTER PANEL
      ================================== */}

      <section
        className="glass panel tickets-filter-panel"
        aria-label="Ticket filters"
      >

        <div className="filter-bar tickets-filter-bar">

          {/* SEARCH */}

          <div className="search-box">

            <Search
              size={18}
              aria-hidden="true"
            />

            <input
              type="search"
              aria-label="Search tickets"
              placeholder="Search tickets..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />

          </div>

          {/* STATUS */}

          <div className="tickets-status-filter">

            <input
              type="text"
              className="status-readonly"
              value={
                isUnassigned
                  ? "Unassigned"
                  : status || "All Statuses"
              }
              readOnly
              aria-label="Selected ticket status"
            />

          </div>

          {/* PRIORITY */}

          <div className="tickets-dropdown-filter">

            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(event) =>
                setPriority(
                  event.target.value
                )
              }
            >

              <option value="">
                All Priorities
              </option>

              {PRIORITIES.map((value) => (
                <option
                  key={value}
                  value={value}
                >
                  {value}
                </option>
              ))}

            </select>

          </div>

          {/* APPROVAL STATUS — read-only decision, filter only */}
          <div className="tickets-dropdown-filter">
            <select
              aria-label="Filter by approval status"
              value={approvalStatus}
              onChange={(event) => {
                setApprovalStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All Approvals</option>
              {APPROVAL_STATUSES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>

          {/* DEPARTMENT */}

          <div className="tickets-dropdown-filter">

            {isAdmin ? (

              <select
                aria-label="Filter by department"
                value={departmentId}
                onChange={
                  handleDepartmentChange
                }
              >

                <option value="">
                  All Departments
                </option>

                {departments.map(
                  (department) => (
                    <option
                      key={department.id}
                      value={department.id}
                    >
                      {department.name}
                    </option>
                  )
                )}

              </select>

            ) : (

              <input
                type="text"
                className="status-readonly"
                value={departmentName}
                readOnly
                aria-label="Assigned department"
              />

            )}

          </div>

          {/* SAP MODULE */}

          {isSAP && isAgent && (
            <div className="tickets-dropdown-filter">

              <input
                type="text"
                className="status-readonly"
                value={
                  sapModule
                    ? `SAP ${sapModule}`
                    : "Module Not Assigned"
                }
                readOnly
                aria-label="Assigned SAP module"
              />

            </div>
          )}

          {/* DEPARTMENT SERVICES */}

          <div className="tickets-dropdown-filter">

            <select
              aria-label="Filter by department service"
              value={category}
              onChange={handleServiceChange}
              disabled={
                servicesLoading ||
                Boolean(serviceError)
              }
            >

              <option value="">
                {servicesLoading
                  ? "Loading Services..."
                  : "All Services"}
              </option>

              {category &&
                !services.includes(category) && (
                  <option
                    value={category}
                    disabled
                  >
                    {category}
                  </option>
                )}

              {services.map((service) => (
                <option
                  key={service}
                  value={service}
                >
                  {service}
                </option>
              ))}

            </select>

          </div>

          {/* FILTER ACTION BUTTONS */}

          <div className="tickets-filter-actions">

            {/* CLEAR FILTERS */}

            {(search ||
              priority ||
              approvalStatus ||
              departmentId ||
              category) && (

              <button
                type="button"
                className="tickets-clear-filter"
                onClick={handleClearFilters}
              >
                <X size={15} />

                Clear Filters
              </button>

            )}

            {/* REFRESH */}

            <button
              type="button"
              className="tickets-refresh-btn"
              onClick={handleRefresh}
              disabled={
                loading ||
                !canLoadTickets
              }
            >

              <RefreshCw
                size={16}
                className={
                  loading
                    ? "tickets-refresh-spin"
                    : ""
                }
              />

              {loading
                ? "Refreshing..."
                : "Refresh"}

            </button>

            {/* EXPORT EXCEL */}

            <button
              type="button"
              className="tickets-export-btn"
              onClick={handleExport}
              disabled={
                exporting ||
                loading ||
                !canLoadTickets ||
                Boolean(error) ||
                data.total === 0
              }
              aria-busy={exporting}
            >

              <Download
                size={16}
                aria-hidden="true"
              />

              {exporting
                ? "Exporting..."
                : "Export Excel"}

            </button>

          </div>

        </div>

        {/* =================================
            FILTER INFORMATION
        ================================= */}

        <div className="tickets-filter-info">

          {isUnassigned && (
            <span>
              Assignment:{" "}
              <strong>Unassigned</strong>
            </span>
          )}

          <span>
            Status:{" "}

            <strong>
              {isUnassigned
                ? "Unassigned"
                : status || "All Statuses"}
            </strong>
          </span>

          <span>
            Priority:{" "}

            <strong>
              {priority || "All Priorities"}
            </strong>
          </span>

          <span>
            Approval:{" "}
            <strong>{approvalStatus || "All Approvals"}</strong>
          </span>

          <span>
            Department:{" "}

            <strong>
              {isAdmin
                ? selectedDepartment?.name ||
                  "All Departments"
                : departmentName}
            </strong>
          </span>

          {isSAP && sapModule && (
            <span>
              SAP Module:{" "}
              <strong>{sapModule}</strong>
            </span>
          )}

          <span>
            Service:{" "}

            <strong>
              {category || "All Services"}
            </strong>
          </span>

          <span>
            Total Tickets:{" "}

            <strong>{data.total}</strong>
          </span>

        </div>

        {/* DEPARTMENT ERROR */}

        {departmentError && (
          <p
            className="error"
            role="alert"
          >
            Could not load departments:{" "}
            {departmentError}
          </p>
        )}

        {/* SERVICE ERROR */}

        {serviceError && (
          <p
            className="error"
            role="alert"
          >
            Could not load department services:{" "}
            {serviceError}
          </p>
        )}

        {/* INVALID CATEGORY */}

        {invalidCategory && (
          <p
            className="error"
            role="alert"
          >
            This service is not available
            in your assigned workspace.
            Please select an authorized service.
          </p>
        )}

        {/* SAP MODULE ERROR */}

        {!servicesLoading &&
          !serviceError &&
          isSAP &&
          isAgent &&
          !sapModule && (
            <p
              className="error"
              role="alert"
            >
              No SAP module has been assigned.
              Contact your administrator.
            </p>
          )}

        {/* EXPORT MESSAGE */}

        {exportMessage && (
          <p
            className="tickets-export-message"
            role="status"
          >
            {exportMessage}
          </p>
        )}

      </section>

      {/* ==================================
          TICKET RESULTS
      ================================== */}

      <section
        className="glass panel"
        aria-label="Ticket results"
      >

        {error && (
          <div
            className="error"
            role="alert"
          >
            {error}
          </div>
        )}

        {statusFeedback && (
          <div
            className={`quick-status-message ${statusFeedback.type}`}
            role={statusFeedback.type === "error" ? "alert" : "status"}
          >
            <span>{statusFeedback.message}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setStatusFeedback(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="table-wrapper tickets-sla-table-wrapper">

          <table
            className={`tickets-sla-table ${canQuickUpdate ? "quick-status-enabled" : ""}`}
          >

            {/* TABLE HEADER */}

            <thead>
              <tr>

                {TICKET_COLUMNS.map(
                  (column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={
                        SLA_COLUMN_KEYS.has(
                          column.key
                        )
                          ? "ticket-sla-column"
                          : undefined
                      }
                    >
                      {column.header}
                    </th>
                  )
                )}

                <th scope="col">
                  Action
                </th>

              </tr>
            </thead>

            {/* TABLE BODY */}

            <tbody>

              {loading || servicesLoading ? (

                <tr>
                  <td
                    colSpan={
                      TICKET_COLUMNS.length + 1
                    }
                    className="tickets-empty-state"
                  >
                    Loading tickets...
                  </td>
                </tr>

              ) : data.items.length > 0 &&
                canLoadTickets ? (

                data.items.map((ticket) => (

                  <tr key={ticket.id}>

                    {TICKET_COLUMNS.map(
                      (column) => (

                        <td
                          key={column.key}
                          className={
                            SLA_COLUMN_KEYS.has(
                              column.key
                            )
                              ? "ticket-sla-column"
                              : undefined
                          }
                        >

                          {column.key === "status"
                            ? renderTicketStatus(ticket)
                            : ticketCell(ticket, column.key)}

                        </td>

                      )
                    )}

                    {/* VIEW DETAILS */}

                    <td>

                      <div className="pagination tickets-row-action">

                        <button
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={`View details for ticket ${ticket.ticket_number}`}
                          onClick={() =>
                            setSelectedTicket(
                              ticket
                            )
                          }
                        >
                          View Details
                        </button>

                      </div>

                    </td>

                  </tr>

                ))

              ) : (

                <tr>

                  <td
                    colSpan={
                      TICKET_COLUMNS.length + 1
                    }
                    className="tickets-empty-state"
                  >

                    {invalidCategory
                      ? "Service access is restricted."
                      : !canLoadTickets
                      ? "Workspace unavailable."
                      : error
                      ? "Unable to load tickets."
                      : isUnassigned
                      ? "No unassigned tickets found."
                      : "No tickets found."}

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        {/* =================================
            PAGINATION
        ================================= */}

        <div className="pagination tickets-pagination">

          <button
            type="button"
            disabled={
              page <= 1 ||
              loading ||
              !canLoadTickets
            }
            onClick={() =>
              setPage(
                (current) => current - 1
              )
            }
          >
            Previous
          </button>

          <span>
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            disabled={
              page >= totalPages ||
              loading ||
              !canLoadTickets
            }
            onClick={() =>
              setPage(
                (current) => current + 1
              )
            }
          >
            Next
          </button>

        </div>

      </section>

      {/* ==================================
          QUICK STATUS UPDATE DIALOG
      ================================== */}

      <dialog
        ref={quickStatusDialog}
        className="quick-status-dialog"
        aria-labelledby="quick-status-title"
        onCancel={(event) => {
          event.preventDefault();
          closeQuickStatusDialog();
        }}
      >
        {quickStatus && (
          <>
            <div className="quick-status-dialog-header">
              <div>
                <h2 id="quick-status-title">
                  {quickStatus.nextStatus === "Resolved"
                    ? "Resolve Ticket"
                    : quickStatus.nextStatus === "Reopened"
                    ? "Reopen Ticket"
                    : "Update Ticket Status"}
                </h2>
                <p>{quickStatus.ticket.ticket_number}</p>
              </div>

              <button
                type="button"
                className="quick-status-close"
                aria-label="Close dialog"
                disabled={savingTicketId !== null}
                onClick={closeQuickStatusDialog}
              >
                <X size={20} />
              </button>
            </div>

            <div className="quick-status-transition">
              <span>{quickStatus.ticket.status}</span>
              <span aria-hidden="true">→</span>
              <strong>{quickStatus.nextStatus}</strong>
            </div>

            <form
              className="quick-status-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveQuickStatus(
                  quickStatus.ticket,
                  quickStatus.nextStatus,
                  quickNotes,
                  true
                );
              }}
            >
              {quickStatus.nextStatus === "Reopened" && (
                <p>
                  Reopening this ticket starts a new SLA cycle and
                  invalidates unused feedback links.
                </p>
              )}

              {isAgent && quickStatus.nextStatus === "Resolved" && (
                <ResolutionTemplatePicker
                  ticketId={quickStatus.ticket.id}
                  onApply={(body) =>
                    setQuickNotes((previous) =>
                      (
                        previous.trim()
                          ? previous + "\n\n" + body
                          : body
                      ).slice(0, 20000)
                    )
                  }
                />
              )}

              <label htmlFor="quick-status-notes">
                {quickStatus.nextStatus === "Resolved"
                  ? "Resolution Notes"
                  : quickStatus.nextStatus === "On Hold"
                  ? "Hold Reason"
                  : quickStatus.nextStatus === "Reopened"
                  ? "Reopen Reason"
                  : "Pending User Reason"}
                <span className="quick-required"> *</span>
              </label>

              <textarea
                id="quick-status-notes"
                rows={6}
                required
                value={quickNotes}
                disabled={savingTicketId !== null}
                maxLength={
                  quickStatus.nextStatus === "Resolved" ? 20000 : 2000
                }
                placeholder={
                  quickStatus.nextStatus === "Resolved"
                    ? "Describe the issue, solution and verification..."
                    : "Enter the reason for changing the ticket status..."
                }
                onChange={(event) => setQuickNotes(event.target.value)}
              />

              {quickStatusError && (
                <div className="quick-status-message error" role="alert">
                  {quickStatusError}
                </div>
              )}

              <div className="quick-status-actions">
                <button
                  type="button"
                  className="quick-cancel-button"
                  disabled={savingTicketId !== null}
                  onClick={closeQuickStatusDialog}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="quick-save-button"
                  disabled={savingTicketId !== null || !quickNotes.trim()}
                >
                  {savingTicketId !== null
                    ? "Updating..."
                    : quickStatus.nextStatus === "Resolved"
                    ? "Resolve Ticket"
                    : quickStatus.nextStatus === "Reopened"
                    ? "Reopen Ticket"
                    : "Update Status"}
                </button>
              </div>
            </form>
          </>
        )}
      </dialog>

      {/* ==================================
          READ-ONLY TICKET DETAILS DIALOG
      ================================== */}

      <dialog
        ref={detailsDialog}
        className="glass panel ticket-details-dialog"
        aria-labelledby="ticket-details-title"
        onClose={() =>
          setSelectedTicket(null)
        }
      >

        {selectedTicket && (

          <>

            <div className="page-heading">

              <div>

                <h2 id="ticket-details-title">
                  Ticket{" "}
                  {selectedTicket.ticket_number}
                </h2>

                <p>
                  {selectedTicket.subject}
                </p>

              </div>

              <button
                type="button"
                className="tickets-dialog-close"
                aria-label="Close ticket details"
                onClick={() =>
                  detailsDialog.current?.close()
                }
              >
                <X size={20} />
              </button>

            </div>

            {/* TICKET DETAILS TABLE */}

            <div className="table-wrapper">

              <table>

                <thead>
                  <tr>
                    <th scope="col">
                      Field
                    </th>

                    <th scope="col">
                      Details
                    </th>
                  </tr>
                </thead>

                <tbody>

                  {TICKET_COLUMNS.map(
                    (column) => (

                      <tr key={column.key}>

                        <td>
                          {column.header}
                        </td>

                        <td>

                          {ticketCell(
                            selectedTicket,
                            column.key
                          )}

                        </td>

                      </tr>

                    )
                  )}

                </tbody>

              </table>

            </div>

            {/* DETAILS ACTIONS */}

            <div className="pagination">

              <Link
                to={`/tickets/${selectedTicket.id}`}
                onClick={() => {
                  if (
                    detailsDialog.current?.open
                  ) {
                    detailsDialog.current.close();
                  }
                }}
              >
                Open Full Ticket
              </Link>

              <form method="dialog">
                <button type="submit">
                  Close
                </button>
              </form>

            </div>

          </>

        )}

      </dialog>

    </div>
  );
}