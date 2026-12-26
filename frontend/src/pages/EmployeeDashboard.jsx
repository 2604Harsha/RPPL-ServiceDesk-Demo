import React, {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  Link,
  Navigate,
  NavLink,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";

import {
  Bell,
  Layers,
  ChevronDown,
  Hourglass,
  Archive,
  RotateCcw,
  CalendarDays,
  CheckCircle,
  Clock,
  Folder,
  LayoutDashboard,
  MessageSquare,
  PauseCircle,
  Ticket,
  X,
  RefreshCw,
  Plus,
  Search,
  UserCheck,
  Monitor,
  BookOpen,
  Headset,
  Megaphone,
} from "lucide-react";

import api, { errorMessage } from "../api";

import logo from "../assets/Rithwik_logo.jpg.webp";

import "./EmployeeNotification.css";
import "./EmployeeDashboardEnhancements.css";
import EmployeeServices, { SERVICE_PAGES } from "./EmployeeServices";

/* =========================================
   EMPLOYEE SIDEBAR MENU
========================================= */

const MENU = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Create Ticket",
    path: "/tickets/create",
    icon: Ticket,
  },
];

const TICKET_MENU = [
  {
    label: "All Tickets",
    path: "/employee/tickets",
    icon: Folder,
  },
  { label: "New Tickets", path: "/employee/new", icon: Ticket },
  { label: "Assigned Tickets", path: "/employee/assigned", icon: UserCheck },
  {
    label: "Pending User",
    path: "/employee/pending",
    icon: Hourglass,
  },
  {
    label: "In Progress",
    path: "/employee/progress",
    icon: Clock,
  },
  {
    label: "On Hold",
    path: "/employee/hold",
    icon: PauseCircle,
  },
  {
    label: "Resolved",
    path: "/employee/resolved",
    icon: CheckCircle,
  },
  {
    label: "Closed Tickets",
    path: "/employee/closed",
    icon: Archive,
  },
  {
    label: "Reopened Tickets",
    path: "/employee/reopened",
    icon: RotateCcw,
  },
];

const SECONDARY_MENU = [
  {
    label: "Ticket Calendar",
    path: "/employee/calendar",
    icon: CalendarDays,
  },
  {
    label: "Feedback",
    path: "/employee/feedback",
    icon: MessageSquare,
  },
];

/* =========================================
   STATUS FILTERS
========================================= */

const STATUS_FILTERS = {
  new: ["New"],
  assigned: ["Assigned"],
  open: ["New", "Assigned"],
  pending: ["Pending User"],
  progress: ["In Progress"],
  hold: ["On Hold"],
  resolved: ["Resolved"],
  closed: ["Closed"],
  reopened: ["Reopened"],
};

/* =========================================
   PAGE TITLES
========================================= */

const TITLES = {
  dashboard: "Employee Dashboard",
  tickets: "All Tickets",
  new: "New Tickets",
  assigned: "Assigned Tickets",
  open: "Open Tickets",
  pending: "Pending User",
  closed: "Closed Tickets",
  reopened: "Reopened Tickets",
  progress: "In Progress",
  hold: "On Hold",
  resolved: "Resolved Tickets",
  calendar: "Ticket Calendar",
  feedback: "Ticket Feedback",
  profile: "Profile Management",
  password: "Change Password",
};

/* =========================================
   DATE FORMATTERS
========================================= */

const dateFormatter = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }
);

const dateKeyFormatter = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }
);

function dateKey(value) {
  const parts = Object.fromEntries(
    dateKeyFormatter
      .formatToParts(new Date(value))
      .map((part) => [
        part.type,
        part.value,
      ])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

/* =========================================
   ERROR HANDLING
========================================= */

function getError(error) {
  const detail = error.response?.data?.detail;

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = item.loc
          ?.filter((part) => part !== "body")
          .join(".");

        return field
          ? `${field}: ${item.msg}`
          : item.msg;
      })
      .join(" ");
  }

  return errorMessage(error);
}

/* =========================================
   EMPLOYEE SIDEBAR
========================================= */

export function EmployeeSidebar({ user }) {
  const { pathname } = useLocation();
  const panelId = useId();
  const ticketsPanelId = useId();
  const currentPath = pathname.replace(/\/$/, "");
  const activeTicket = TICKET_MENU.some((item) => item.path === currentPath)
    || currentPath === "/employee/open";
  const [ticketsOpen, setTicketsOpen] = useState(activeTicket);

  useEffect(() => {
    if (activeTicket) setTicketsOpen(true);
  }, [pathname, activeTicket]);
  const activeService = SERVICE_PAGES.some(
    (item) => item.path === pathname.replace(/\/$/, "")
  );
  const [servicesOpen, setServicesOpen] = useState(activeService);

  useEffect(() => {
    if (activeService) setServicesOpen(true);
  }, [pathname, activeService]);

  function renderLink({ label, path, icon: Icon }) {
    return (
      <NavLink
        key={path}
        to={path}
        end
        title={label}
        aria-label={label}
        className={({ isActive }) =>
          isActive ? "menu-link active" : "menu-link"
        }
      >
        <Icon size={18} aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
    );
  }

  return (
    <aside className="sidebar employee-sidebar" aria-label="Employee sidebar">
      <div className="brand">
        <div className="sidebar-logo-frame" title="Rithwik Projects">
          <img
            src={logo}
            alt="Rithwik Projects"
            className="sidebar-brand-logo"
          />
        </div>
      </div>
      <div className="department-label">Employee</div>
      <nav aria-label="Employee navigation">
        {MENU.map(renderLink)}

        <div className="employee-sidebar-section">Ticket Management</div>
        <div className="employee-services-menu">
          <button
            type="button"
            className={`menu-link employee-services-toggle${activeTicket ? " active" : ""}`}
            aria-expanded={ticketsOpen}
            aria-controls={ticketsPanelId}
            title="My Tickets"
            onClick={() => setTicketsOpen((previous) => !previous)}
          >
            <Folder size={18} aria-hidden="true" />
            <span>My Tickets</span>
            <ChevronDown size={16} className="employee-services-chevron" aria-hidden="true" />
          </button>
          <div id={ticketsPanelId} className="employee-services-submenu" hidden={!ticketsOpen}>
            {TICKET_MENU.map(renderLink)}
          </div>
        </div>
        {SECONDARY_MENU.filter((item) => item.path === "/employee/calendar").map(renderLink)}
        <div className="employee-sidebar-section">Self Service</div>

        <div className="employee-services-menu">
          <button
            type="button"
            className={`menu-link employee-services-toggle${activeService ? " active" : ""}`}
            aria-expanded={servicesOpen}
            aria-controls={panelId}
            title="Employee Services"
            onClick={() => setServicesOpen((previous) => !previous)}
          >
            <Layers size={18} aria-hidden="true" />
            <span>Employee Services</span>
            <ChevronDown size={16} className="employee-services-chevron" aria-hidden="true" />
          </button>
          <div id={panelId} className="employee-services-submenu" hidden={!servicesOpen}>
            {SERVICE_PAGES.map(renderLink)}
          </div>
        </div>
        {SECONDARY_MENU.filter((item) => item.path === "/employee/feedback").map(renderLink)}
      </nav>
    </aside>
  );
}

/* =========================================
   GLOBAL TOP BAR NOTIFICATION COMPONENT
========================================= */

export function EmployeeNotificationBell({
  items = [],
  total = items.length,
  reload,
  onCleared,
  loading = false,
  loadError = "",
}) {
  const [open, setOpen] = useState(false);

  const [clearing, setClearing] =
    useState(false);

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  const notificationRef = useRef(null);

  const bellRef = useRef(null);

  const location = useLocation();

  const notificationCount = total;

  /* =====================================
     CLOSE WHEN PAGE CHANGES
  ===================================== */

  useEffect(() => {
    setOpen(false);
  }, [
    location.pathname,
    location.search,
  ]);

  /* =====================================
     CLOSE WHEN CLICKING OUTSIDE
  ===================================== */

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  /* =====================================
     OPEN / CLOSE NOTIFICATIONS
  ===================================== */

  function toggleNotifications() {
    if (!open) {
      setNotice("");
      setError("");
    }

    setOpen((previous) => !previous);
  }

  /* =====================================
     CLEAR ALL NOTIFICATIONS
  ===================================== */

  async function clearAll() {
    if (clearing || loading || notificationCount === 0) {
      return;
    }

    setClearing(true);
    setNotice("");
    setError("");

    try {
      const { data } = await api.delete(
        "/notifications/clear-all"
      );

      setNotice(
        data?.message ||
          "All notifications cleared successfully."
      );

      // Clear the shared bell state only after the server commits.
      // A separate GET is not needed.
      onCleared?.();
    } catch (err) {
      setError(getError(err));
    } finally {
      setClearing(false);
    }
  }

  /* =====================================
     NOTIFICATION UI
  ===================================== */

  return (
    <div
      className="employee-notification-wrapper"
      ref={notificationRef}
    >
      {/* NOTIFICATION BELL */}

      <button
        ref={bellRef}
        type="button"
        className={`employee-top-bell ${
          open ? "active" : ""
        }`}
        onClick={toggleNotifications}
        title="Notifications"
        aria-label={`Notifications, ${notificationCount} updates`}
        aria-expanded={open}
        aria-controls="employee-notification-popup"
      >
        <Bell size={22} />

        {notificationCount > 0 && (
          <span className="employee-top-bell-count">
            {notificationCount > 99
              ? "99+"
              : notificationCount}
          </span>
        )}
      </button>

      {/* NOTIFICATION POPUP */}

      {open && (
        <section
          id="employee-notification-popup"
          className="employee-notification-popup"
          aria-label="Ticket notifications"
        >
          {/* POPUP HEADER */}

          <div className="employee-popup-header">

            <div className="employee-popup-title">

              <div className="employee-popup-bell">
                <Bell size={21} />
              </div>

              <div>
                <h3>Notifications</h3>

                <p>
                  {notificationCount} ticket updates
                </p>
              </div>

            </div>

            <button
              type="button"
              className="employee-popup-close"
              onClick={() => {
                setOpen(false);
                bellRef.current?.focus();
              }}
              title="Close notifications"
              aria-label="Close notifications"
            >
              <X size={21} />
            </button>

          </div>

          {/* POPUP TOOLBAR */}

          <div className="employee-popup-toolbar">

            <span>Recent updates</span>

            <button
              type="button"
              className="employee-popup-clear"
              onClick={clearAll}
              disabled={
                clearing || loading || notificationCount === 0
              }
            >
              {clearing
                ? "Clearing..."
                : "Clear All"}
            </button>

          </div>

          {/* SUCCESS MESSAGE */}

          {notice && (
            <div
              className="employee-popup-success"
              role="status"
            >
              {notice}
            </div>
          )}

          {/* ERROR MESSAGE */}

          {(error || loadError) && (
            <div
              className="employee-popup-error"
              role="alert"
            >
              {error || loadError}
            </div>
          )}

          {/* NOTIFICATION LIST */}

          <div className="employee-popup-body">

            {loading && items.length === 0 ? (
              <div
                className="employee-popup-empty"
                role="status"
              >
                <RefreshCw
                  size={26}
                  className="employee-refresh-spinning"
                />

                <p>Loading notifications...</p>
              </div>
            ) : items.length === 0 ? (
              <div className="employee-popup-empty">

                <div className="employee-empty-icon">
                  <Bell size={30} />
                </div>

                <h4>
                  {loadError
                    ? "Unable to load notifications"
                    : "No notifications"}
                </h4>

                <p>
                  {loadError
                    ? "Please refresh and try again."
                    : "New ticket updates will appear here."}
                </p>

              </div>
            ) : (
              items.map((item) => (
                <Link
                  key={item.id}
                  to={`/employee/tickets?id=${item.ticket_id}`}
                  className="employee-popup-item"
                  onClick={() => setOpen(false)}
                >
                  <div className="employee-popup-item-icon">
                    <Bell size={18} />
                  </div>

                  <div className="employee-popup-item-content">

                    <strong>
                      {item.ticket_number}
                    </strong>

                    <h4>{item.subject}</h4>

                    <p>
                      {item.title || "Ticket Update"}
                    </p>

                    {item.message && <p>{item.message}</p>}

                    <small>
                      {new Date(
                        item.created_at
                      ).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      IST
                    </small>

                  </div>

                  {!item.is_read && (
                    <span className="employee-popup-dot" />
                  )}

                </Link>
              ))
            )}

          </div>

          {/* POPUP FOOTER */}

          <div className="employee-popup-footer">

            <button
              type="button"
              onClick={reload}
              disabled={loading || clearing}
            >
              <RefreshCw
                size={15}
                className={
                  loading
                    ? "employee-refresh-spinning"
                    : ""
                }
              />

              {loading
                ? "Refreshing..."
                : "Refresh Notifications"}
            </button>

          </div>

        </section>
      )}

    </div>
  );
}

/* =========================================
   TICKET TABLE
========================================= */

function TicketTable({ tickets }) {
  if (tickets.length === 0) {
    return <p>No tickets to show.</p>;
  }

  return (
    <div className="table-wrapper">

      <table>

        <thead>
          <tr>
            <th>Ticket ID</th>
            <th>Subject</th>
            <th>Category</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Created (IST)</th>
          </tr>
        </thead>

        <tbody>

          {tickets.map((ticket) => (
            <tr key={ticket.id}>

              <td>
                {ticket.ticket_number}
              </td>

              <td>
                <details>

                  <summary>
                    {ticket.subject}
                  </summary>

                  <p
                    style={{
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {ticket.description}
                  </p>

                </details>
              </td>

              <td>{ticket.category}</td>

              <td>{ticket.priority}</td>

              <td>{ticket.status}</td>

              <td>
                {dateFormatter.format(
                  new Date(ticket.created_at)
                )}
              </td>

            </tr>
          ))}

        </tbody>

      </table>

    </div>
  );
}

/* =========================================
   EMPLOYEE TICKET LIST - STAFF TABLE DESIGN
========================================= */

const EMPLOYEE_TICKET_PAGE_SIZE = 20;

const EMPLOYEE_TICKET_STATUSES = [
  "New",
  "Assigned",
  "In Progress",
  "Pending User",
  "On Hold",
  "Resolved",
  "Closed",
  "Reopened",
  "Archived",
];

const EMPLOYEE_TICKET_PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

const EMPLOYEE_APPROVAL_STATUSES = ["Pending", "Approved", "Rejected"];

function employeeApprovalStatus(ticket) {
  const value = String(ticket.approval_status || "").trim().toLowerCase();
  return EMPLOYEE_APPROVAL_STATUSES.find(
    (status) => status.toLowerCase() === value
  ) || (value === "not required" ? "Not Required" : "—");
}

const EMPLOYEE_TICKET_COLUMNS = [
  { key: "ticket_number", label: "Ticket ID" },
  { key: "subject", label: "Subject" },
  { key: "requester_email", label: "Requester Email" },
  { key: "department", label: "Department" },
  { key: "category", label: "Category" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "approval_status", label: "Approval Status" },
  { key: "agent_name", label: "Assigned Agent" },
  { key: "created_at", label: "Created Date (IST)" },
];

function employeeTicketClass(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, "-");
}

function formatEmployeeTicketDate(value) {
  if (!value) return "—";

  // Match the staff Tickets page: timezone-less backend timestamps are UTC.
  let timestamp = String(value).trim().replace(" ", "T");

  if (/T.*[+-]\d{2}$/.test(timestamp)) {
    timestamp += ":00";
  }

  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)) {
    timestamp += "Z";
  }

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function employeeTicketText(ticket, key, user) {
  switch (key) {
    case "requester_email":
      return ticket.requester_email || user?.email || "—";

    case "department": {
      const departmentName = String(
        ticket.department_name ||
        (typeof ticket.department === "string"
          ? ticket.department
          : ticket.department?.name) ||
        ticket.department_code ||
        ""
      ).trim();

      const subDepartmentName = String(
        ticket.sub_department_name ||
        (typeof ticket.sub_department === "string"
          ? ticket.sub_department
          : ticket.sub_department?.name) ||
        ticket.sub_department_code ||
        ticket.sap_module ||
        ""
      ).trim();

      if (departmentName && subDepartmentName) {
        const department = departmentName.toLowerCase();
        const module = subDepartmentName.toLowerCase();

        if (
          module === department ||
          module.startsWith(department + " ") ||
          module.startsWith(department + "-")
        ) {
          return subDepartmentName;
        }

        return `${departmentName} - ${subDepartmentName}`;
      }

      return departmentName || subDepartmentName || "—";
    }

    case "agent_name": {
      const agentName =
        ticket.assigned_agent_name ||
        ticket.agent_name ||
        ticket.assigned_to_name ||
        ticket.assigned_agent?.full_name ||
        ticket.assigned_agent?.name ||
        ticket.assigned_user_name ||
        ticket.assigned_to?.full_name ||
        ticket.assigned_to?.name;

      if (agentName) return agentName;
      if (ticket.assigned_to === null) return "Unassigned";
      if (ticket.assigned_to != null) return "Agent name unavailable";
      return "—";
    }

    case "approval_status":
      return employeeApprovalStatus(ticket);

    case "created_at":
      return formatEmployeeTicketDate(ticket.created_at);

    default:
      return ticket[key] ?? "—";
  }
}

function EmployeeTicketCell({ ticket, column, user }) {
  const value = employeeTicketText(ticket, column, user);

  if (column === "priority" && ticket.priority) {
    return <span className={`priority ${employeeTicketClass(value)}`}>{value}</span>;
  }

  if (column === "status" && ticket.status) {
    return <span className={`ticket-status ${employeeTicketClass(value)}`}>{value}</span>;
  }

  if (column === "approval_status") {
    return (
      <span className={`employee-approval-status ${employeeTicketClass(value)}`}>
        {value}
      </span>
    );
  }

  return value;
}

function getEmployeeFilteredTickets(tickets, search, status, priority, approvalStatus, user) {
  const keyword = search.trim().toLowerCase();

  return tickets.filter((ticket) => {
    const searchableText = [
      ...EMPLOYEE_TICKET_COLUMNS.map(({ key }) =>
        employeeTicketText(ticket, key, user)
      ),
      ticket.description,
    ].map((value) => String(value ?? "")).join(" ").toLowerCase();

    return (
      (!keyword || searchableText.includes(keyword)) &&
      (!status || ticket.status === status) &&
      (!priority || ticket.priority === priority) &&
      (!approvalStatus || employeeApprovalStatus(ticket) === approvalStatus)
    );
  });
}

function EmployeeTicketList({
  tickets,
  user,
  fixedStatus,
  allowedStatuses,
  priority,
  ticketId,
  onPriorityChange,
  onClearFilters,
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedTicketId, setSelectedTicketId] = useState(null);

  const dialogRef = useRef(null);
  const dialogTitleId = useId();

  const statusOptions = allowedStatuses || Array.from(new Set([
    ...EMPLOYEE_TICKET_STATUSES,
    ...tickets.map((ticket) => ticket.status).filter(Boolean),
  ]));

  const priorityOptions = Array.from(new Set([
    ...EMPLOYEE_TICKET_PRIORITIES,
    ...tickets.map((ticket) => ticket.priority).filter(Boolean),
    ...(priority ? [priority] : []),
  ]));

  const activeStatus = fixedStatus || status;
  const filteredTickets = getEmployeeFilteredTickets(
    tickets, search, activeStatus, priority, approvalStatus, user
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredTickets.length / EMPLOYEE_TICKET_PAGE_SIZE)
  );
  const currentPage = Math.min(page, totalPages);
  const visibleTickets = filteredTickets.slice(
    (currentPage - 1) * EMPLOYEE_TICKET_PAGE_SIZE,
    currentPage * EMPLOYEE_TICKET_PAGE_SIZE
  );

  // A priority-card link or browser navigation can change the URL filter.
  useEffect(() => {
    setPage(1);
  }, [priority]);

  // Clamp the page when refreshing or when a ticket disappears.
  useEffect(() => {
    setPage((previous) => Math.min(previous, totalPages));
  }, [totalPages]);

  // Read the selected ticket from the current employee data, not a stale copy.
  const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId);
  const hasSelectedTicket = Boolean(selectedTicket);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (hasSelectedTicket && !dialog.open) {
      dialog.showModal();
    } else if (!hasSelectedTicket && dialog.open) {
      dialog.close();
    }
  }, [hasSelectedTicket]);

  function closeDetails() {
    dialogRef.current?.close();
    setSelectedTicketId(null);
  }

  function clearFilters() {
    setSearch("");
    setStatus("");
    setApprovalStatus("");
    setPage(1);
    onClearFilters();
  }

  const filtersActive = Boolean(search || status || priority || approvalStatus || ticketId);

  return (
    <div className="tickets-page employee-tickets-page">

      <section
        className="glass panel tickets-filter-panel"
        aria-label="Employee ticket filters"
      >
        <div className="filter-bar tickets-filter-bar">
          <div className="search-box">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={search}
              placeholder="Search tickets..."
              aria-label="Search tickets"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="tickets-status-filter">
            {fixedStatus ? (
              <input
                className="status-readonly"
                value={fixedStatus}
                aria-label="Current ticket status"
                readOnly
              />
            ) : (
              <select
                value={status}
                aria-label="Filter by status"
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                {statusOptions.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            )}
          </div>

          <div className="tickets-dropdown-filter">
            <select
              value={priority}
              aria-label="Filter by priority"
              onChange={(event) => {
                setPage(1);
                onPriorityChange(event.target.value);
              }}
            >
              <option value="">All Priorities</option>
              {priorityOptions.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>

          <div className="tickets-dropdown-filter employee-approval-filter">
            <select
              value={approvalStatus}
              aria-label="Filter by approval status"
              onChange={(event) => {
                setApprovalStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All Approval Statuses</option>
              {EMPLOYEE_APPROVAL_STATUSES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>

          {filtersActive && (
            <div className="tickets-filter-actions">
              <button
                type="button"
                className="tickets-clear-filter"
                onClick={clearFilters}
              >
                <X size={15} aria-hidden="true" />
                Clear Filters
              </button>
            </div>
          )}
        </div>

        <div className="tickets-filter-info" role="status">
          <span>Status: <strong>{activeStatus || "All Statuses"}</strong></span>
          <span>Priority: <strong>{priority || "All Priorities"}</strong></span>
          <span>Approval: <strong>{approvalStatus || "All Approval Statuses"}</strong></span>
          {ticketId && <span><strong>Linked ticket only</strong></span>}
          <span>Total Tickets: <strong>{filteredTickets.length}</strong></span>
        </div>
      </section>

      <section
        className="glass panel employee-ticket-results"
        aria-label="Ticket results"
      >
        <div className="table-wrapper">
          <table className="employee-ticket-table">
            <thead>
              <tr>
                {EMPLOYEE_TICKET_COLUMNS.map((column) => (
                  <th key={column.key} scope="col">{column.label}</th>
                ))}
                <th scope="col">Action</th>
              </tr>
            </thead>

            <tbody>
              {visibleTickets.length === 0 ? (
                <tr>
                  <td colSpan={EMPLOYEE_TICKET_COLUMNS.length + 1}
                    className="tickets-empty-state">
                    {filtersActive ? "No tickets match your filters." : "No tickets found."}
                  </td>
                </tr>
              ) : (
                visibleTickets.map((ticket) => (
                  <tr key={ticket.id}>
                    {EMPLOYEE_TICKET_COLUMNS.map((column) => (
                      <td key={column.key}>
                        <EmployeeTicketCell ticket={ticket} column={column.key} user={user} />
                      </td>
                    ))}

                    <td>
                      <div className="pagination tickets-row-action">
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={`View details for ticket ${ticket.ticket_number}`}
                          onClick={() => setSelectedTicketId(ticket.id)}
                        >
                          View Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination" aria-label="Ticket pagination">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>
          <span>Page {currentPage} of {totalPages}</span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </section>

      <dialog
        ref={dialogRef}
        className="glass panel ticket-details-dialog employee-ticket-details-dialog"
        aria-labelledby={dialogTitleId}
        onClose={() => setSelectedTicketId(null)}
      >
        {selectedTicket && (
          <>
            <div className="page-heading">
              <div>
                <h2 id={dialogTitleId}>Ticket {selectedTicket.ticket_number}</h2>
                <p>{selectedTicket.subject}</p>
              </div>
              <button
                type="button"
                className="tickets-dialog-close"
                aria-label="Close ticket details"
                onClick={closeDetails}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Field</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {EMPLOYEE_TICKET_COLUMNS.map((column) => (
                    <tr key={column.key}>
                      <td>{column.label}</td>
                      <td>
                        <EmployeeTicketCell ticket={selectedTicket} column={column.key} user={user} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="employee-ticket-description">
              <h3>Description</h3>
              <p>{selectedTicket.description || "No description available."}</p>
            </div>

            {selectedTicket.resolution_notes && (
              <div className="employee-ticket-description">
                <h3>Resolution Notes</h3>
                <p>{selectedTicket.resolution_notes}</p>
              </div>
            )}

            <div className="pagination">
              <button type="button" onClick={closeDetails}>Close</button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

/* =========================================
   EMPLOYEE DASHBOARD OVERVIEW
========================================= */

function DashboardOverview({ data, revision }) {
  const { counts, tickets } = data;

  const countByView = (view) => tickets.filter(
    (ticket) => STATUS_FILTERS[view].includes(ticket.status)
  ).length;

  const statusCards = [
    {
      label: "Total Tickets",
      value: counts.total,
      tone: "total",
      path: "/employee/tickets",
    },
    {
      label: "Open Tickets",
      value: countByView("open"),
      tone: "total",
      path: "/employee/open",
    },
    {
      label: "Pending User",
      value: countByView("pending"),
      tone: "hold",
      path: "/employee/pending",
    },
    {
      label: "In Progress",
      value: counts.in_progress,
      tone: "progress",
      path: "/employee/progress",
    },
    {
      label: "On Hold",
      value: counts.on_hold,
      tone: "hold",
      path: "/employee/hold",
    },
    {
      label: "Resolved",
      value: counts.resolved,
      tone: "resolved",
      path: "/employee/resolved",
    },
    {
      label: "Closed Tickets",
      value: countByView("closed"),
      tone: "resolved",
      path: "/employee/closed",
    },
    {
      label: "Reopened Tickets",
      value: countByView("reopened"),
      tone: "total",
      path: "/employee/reopened",
    },
  ];

  const priorityCards = [
    "Critical",
    "High",
    "Medium",
    "Low",
  ].map((priority) => ({
    label: priority,
    value: counts.priority?.[priority] ?? 0,
    tone: priority.toLowerCase(),
    path: `/employee/tickets?priority=${priority}`,
  }));

  const groups = [
    {
      title: "Ticket overview",
      cards: statusCards,
    },
    {
      title: "Tickets by priority",
      cards: priorityCards,
    },
  ];

  const servicePath = (view) => SERVICE_PAGES.find((page) => page.view === view)?.path;
  const announcementPage = SERVICE_PAGES.find((page) => page.view === "announcements");
  const quickActions = [
    { label: "Create Ticket", description: "Raise a support request", icon: Ticket,
      path: "/tickets/create", tone: "purple" },
    { label: "My IT Assets", description: "View assigned assets", icon: Monitor,
      path: servicePath("my-it-assets"), tone: "blue" },
    { label: "Knowledge Base", description: "Find helpful articles", icon: BookOpen,
      path: servicePath("knowledge-base"), tone: "green" },
    { label: "Help & Support", description: "Get assistance", icon: Headset,
      path: servicePath("help-support"), tone: "orange" },
  ].filter((action) => action.path);

  const formatCount =
    new Intl.NumberFormat("en-IN");

  return (
    <div className="employee-overview">

      {/* TICKET COUNTS */}

      {groups.map(({ title, cards }) => (
        <section
          key={title}
          className="employee-count-section"
        >
          <h2 className="employee-count-heading">
            {title}
          </h2>

          <div className="employee-count-grid">

            {cards.map((card) => {
              const count = formatCount.format(
                card.value ?? 0
              );

              return (
                <Link
                  key={card.path}
                  to={card.path}
                  className={`employee-count-card employee-count-card--${card.tone}`}
                  aria-label={`${title}, ${card.label}: ${count}. View tickets`}
                >
                  <span className="employee-count-label">
                    {card.label}
                  </span>

                  <strong className="employee-count-value">
                    {count}
                  </strong>

                  <span
                    className="employee-count-arrow"
                    aria-hidden="true"
                  >
                    ↗
                  </span>

                </Link>
              );
            })}

          </div>

        </section>
      ))}

      <section className="employee-quick-section" aria-label="Quick actions">
        <h2 className="employee-count-heading">Quick Actions</h2>
        <div className="employee-quick-grid">
          {quickActions.map(({ label, description, icon: Icon, path, tone }) => (
            <Link key={path} to={path} className="employee-quick-card">
              <span className={`employee-quick-icon employee-quick-icon--${tone}`}>
                <Icon size={23} aria-hidden="true" />
              </span>
              <span className="employee-quick-content">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              <span className="employee-quick-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>

      {announcementPage && (
        <LatestEmployeeAnnouncements page={announcementPage} revision={revision} />
      )}

      {/* RECENT TICKETS */}

      <section className="glass panel employee-recent-tickets">

        <div className="employee-recent-heading">

          <h2 className="employee-count-heading">
            Recent tickets
          </h2>

          <Link to="/employee/tickets">
            View all tickets
          </Link>

        </div>

        <TicketTable
          tickets={[...tickets].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5)}
        />

      </section>

    </div>
  );
}

/* Employee-facing announcements use the same authorized endpoint as EmployeeServices. */
function LatestEmployeeAnnouncements({ page, revision }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const endpoint = page.endpoint || "/employee/services/announcements";

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    async function load() {
      try {
        const { data } = await api.get(endpoint, { signal: controller.signal });
        const records = Array.isArray(data) ? data : data?.items;
        if (!Array.isArray(records)) throw new Error("Unexpected announcement data.");
        const unique = new Map();
        for (const item of records) {
          if (!item || typeof item !== "object" || Array.isArray(item)) continue;
          const key = String(item.id ?? item.announcement_code ??
            JSON.stringify([item.title, item.description, item.start_at]));
          if (!unique.has(key)) unique.set(key, item);
        }
        const time = (item) => Date.parse(item.start_at || item.created_at || "") || 0;
        const latest = [...unique.values()].sort((a, b) => time(b) - time(a)).slice(0, 3);
        if (!controller.signal.aborted) setItems(latest);
      } catch (err) {
        if (!controller.signal.aborted) {
          setItems([]);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [endpoint, revision]);

  return (
    <section className="glass panel employee-announcement-panel" aria-label="Latest announcements">
      <header className="employee-announcement-heading">
        <div className="employee-announcement-title">
          <span className="employee-announcement-icon"><Megaphone size={23} aria-hidden="true" /></span>
          <h2>Latest Announcements</h2>
        </div>
        <Link to={page.path}>View All</Link>
      </header>
      {loading ? (
        <p className="employee-announcement-message" role="status">Loading announcements…</p>
      ) : error ? (
        <p className="employee-announcement-message" role="alert">Announcements could not be loaded. Please refresh or open View All.</p>
      ) : items.length === 0 ? (
        <p className="employee-announcement-message">No active announcements.</p>
      ) : (
        <ul className="employee-announcement-list">
          {items.map((item) => {
            const date = new Date(item.start_at || item.created_at || "");
            return (
              <li key={item.id ?? item.announcement_code ?? JSON.stringify([item.title, item.description, item.start_at])}>
                <Link to={page.path} className="employee-announcement-row">
                  <div className="employee-announcement-copy">
                    <strong>{item.title || item.name || "Announcement"}</strong>
                    {item.description && <p>{item.description}</p>}
                    {!Number.isNaN(date.getTime()) && <small>{dateFormatter.format(date)} (IST)</small>}
                  </div>
                  <span className="employee-announcement-tag">{item.announcement_type || "Information"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* =========================================
   EMPLOYEE TICKET CALENDAR
========================================= */

function TicketCalendar({ tickets }) {
  const today = dateKey(new Date());

  const [month, setMonth] = useState(
    today.slice(0, 7)
  );

  const [selectedDate, setSelectedDate] =
    useState(today);

  const [year, monthNumber] =
    month.split("-").map(Number);

  const firstWeekday = new Date(
    year,
    monthNumber - 1,
    1
  ).getDay();

  const daysInMonth = new Date(
    year,
    monthNumber,
    0
  ).getDate();

  const ticketsByDate = new Map();

  for (const ticket of tickets) {
    const key = dateKey(ticket.created_at);

    if (!ticketsByDate.has(key)) {
      ticketsByDate.set(key, []);
    }

    ticketsByDate.get(key).push(ticket);
  }

  function changeMonth(event) {
    const value = event.target.value;

    if (!value) return;

    setMonth(value);

    setSelectedDate(
      value === today.slice(0, 7)
        ? today
        : `${value}-01`
    );
  }

  return (
    <section className="glass panel">

      <label>
        Select month

        <input
          type="month"
          value={month}
          onChange={changeMonth}
        />
      </label>

      <div className="employee-calendar-grid">

        {[
          "Sun",
          "Mon",
          "Tue",
          "Wed",
          "Thu",
          "Fri",
          "Sat",
        ].map((day) => (
          <strong
            key={day}
            style={{
              textAlign: "center",
            }}
          >
            {day}
          </strong>
        ))}

        {Array.from(
          { length: firstWeekday },
          (_, index) => (
            <span key={`blank-${index}`} />
          )
        )}

        {Array.from(
          { length: daysInMonth },
          (_, index) => {
            const day = index + 1;

            const key = `${month}-${String(
              day
            ).padStart(2, "0")}`;

            const count =
              ticketsByDate.get(key)?.length || 0;

            const selected =
              key === selectedDate;

            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                aria-label={`${key}, ${count} tickets`}
                onClick={() =>
                  setSelectedDate(key)
                }
                className={
                  selected
                    ? "employee-calendar-day selected"
                    : "employee-calendar-day"
                }
              >
                {day}

                {count > 0 && (
                  <small>
                    {count}{" "}
                    {count === 1
                      ? "ticket"
                      : "tickets"}
                  </small>
                )}

              </button>
            );
          }
        )}

      </div>

      <h3>
        Tickets created on {selectedDate}
      </h3>

      <TicketTable
        tickets={
          ticketsByDate.get(selectedDate) || []
        }
      />

    </section>
  );
}

/* =========================================
   EMPLOYEE FEEDBACK
========================================= */

function FeedbackForm({
  tickets,
  reload,
}) {
  const resolved = tickets.filter(
    (ticket) => ticket.status === "Resolved"
  );

  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();

    if (saving) return;

    const form = event.currentTarget;

    const fields = Object.fromEntries(
      new FormData(form)
    );

    setSaving(true);
    setNotice("");
    setError("");

    try {
      const { data } = await api.post(
        `/employee/tickets/${fields.ticket_id}/feedback`,
        {
          rating: Number(fields.rating),

          issue_resolved:
            fields.issue_resolved === "yes",

          comments: fields.comments.trim(),
        }
      );

      form.reset();

      setNotice(
        `Feedback submitted. Your ticket is now ${data.status}.`
      );

      reload();

    } catch (err) {
      setError(getError(err));

      if (err.response?.status === 409) {
        reload();
      }

    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="glass panel">

      {/* SUCCESS MESSAGE */}

      {notice && (
        <p
          className="notice"
          role="status"
        >
          {notice}
        </p>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}

      {resolved.length === 0 ? (
        <p>
          No resolved tickets are awaiting
          your feedback.
        </p>
      ) : (
        <form onSubmit={submit}>

          <div className="form-grid">

            {/* RESOLVED TICKET */}

            <label>
              Resolved ticket

              <select
                name="ticket_id"
                defaultValue=""
                required
              >
                <option value="">
                  Select ticket
                </option>

                {resolved.map((ticket) => (
                  <option
                    key={ticket.id}
                    value={ticket.id}
                  >
                    {ticket.ticket_number}
                    {" · "}
                    {ticket.subject}
                  </option>
                ))}

              </select>

            </label>

            {/* RATING */}

            <label>
              Rating

              <select
                name="rating"
                defaultValue=""
                required
              >
                <option value="">
                  Select rating
                </option>

                {[1, 2, 3, 4, 5].map(
                  (value) => (
                    <option
                      key={value}
                      value={value}
                    >
                      {value} / 5
                    </option>
                  )
                )}

              </select>

            </label>

            {/* ISSUE RESOLVED */}

            <label>
              Was your issue resolved?

              <select
                name="issue_resolved"
                defaultValue=""
                required
              >
                <option value="">
                  Select answer
                </option>

                <option value="yes">
                  Yes — close my ticket
                </option>

                <option value="no">
                  No — reopen my ticket
                </option>

              </select>

            </label>

            {/* COMMENTS */}

            <label>
              Comments

              <textarea
                name="comments"
                maxLength={2000}
                rows={3}
              />

            </label>

          </div>

          <button
            className="primary-button"
            disabled={saving}
          >
            {saving
              ? "Submitting..."
              : "Submit Feedback"}
          </button>

        </form>
      )}

    </section>
  );
}

/* =========================================
   ACCOUNT MANAGEMENT
========================================= */

function AccountForm({
  view,
  user,
  onUserChange,
  onPasswordChanged,
}) {
  const isProfile = view === "profile";

  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();

    if (saving) return;

    const fields = Object.fromEntries(
      new FormData(event.currentTarget)
    );

    setNotice("");
    setError("");

    /* VALIDATE PASSWORD */

    if (
      !isProfile &&
      fields.new_password !==
        fields.confirm_password
    ) {
      setError(
        "The new password and confirmation must match."
      );

      return;
    }

    setSaving(true);

    try {
      if (isProfile) {
        const { data } = await api.patch(
          "/employee/profile",
          {
            full_name:
              fields.full_name.trim(),
          }
        );

        onUserChange(data);

        setNotice(
          "Your profile has been updated."
        );

      } else {
        await api.post(
          "/employee/change-password",
          {
            current_password:
              fields.current_password,

            new_password:
              fields.new_password,
          }
        );

        onPasswordChanged();
      }

    } catch (err) {
      setError(getError(err));

    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="glass panel"
      onSubmit={submit}
    >
      {/* SUCCESS MESSAGE */}

      {notice && (
        <p
          className="notice"
          role="status"
        >
          {notice}
        </p>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* PROFILE MANAGEMENT */}

      {isProfile ? (
        <>

          <dl>

            <dt>Employee ID</dt>
            <dd>{user.employee_id}</dd>

            <dt>Official email</dt>
            <dd>{user.email}</dd>

            <dt>Department</dt>
            <dd>{user.department || "—"}</dd>

            <dt>Designation</dt>
            <dd>{user.designation || "—"}</dd>

          </dl>

          <label>
            Full name

            <input
              name="full_name"
              defaultValue={user.full_name}
              maxLength={150}
              required
            />

          </label>

        </>
      ) : (
        <div className="form-grid">

          {/* CURRENT PASSWORD */}

          <label>
            Current password

            <input
              type="password"
              name="current_password"
              autoComplete="current-password"
              required
            />

          </label>

          {/* NEW PASSWORD */}

          <label>
            New password
            (at least 12 characters)

            <input
              type="password"
              name="new_password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />

          </label>

          {/* CONFIRM PASSWORD */}

          <label>
            Confirm new password

            <input
              type="password"
              name="confirm_password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />

          </label>

        </div>
      )}

      {/* SUBMIT BUTTON */}

      <button
        className="primary-button"
        disabled={saving}
      >
        {saving
          ? "Saving..."
          : isProfile
          ? "Save Profile"
          : "Change Password"}
      </button>

    </form>
  );
}

/* =========================================
   MAIN EMPLOYEE DASHBOARD

   NOTIFICATION BELL REMOVED FROM DASHBOARD

   NOTIFICATIONS ARE NOW DISPLAYED
   IN APP.JSX GLOBAL TOP BAR
========================================= */

function EmployeeTicketWorkspace({
  user,
  onUserChange,
  onPasswordChanged,
}) {
  const { view = "dashboard" } = useParams();

  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);

  const [error, setError] = useState("");

  const [loading, setLoading] = useState(true);

  const [revision, setRevision] = useState(0);

  const accountPage =
    view === "profile" ||
    view === "password";

  const priority = params.get("priority") || "";

  const ticketId = params.get("id");

  const needsTickets =
    !accountPage &&
    Object.hasOwn(TITLES, view) &&
    view !== "notifications";

  /* =====================================
     RELOAD DASHBOARD DATA
  ===================================== */

  function reload() {
    setRevision(
      (previous) => previous + 1
    );
  }

  /* =====================================
     LOAD TICKET WORKSPACE
  ===================================== */

  useEffect(() => {
    if (!needsTickets) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        const { data: workspace } = await api.get(
          "/employee/workspace",
          { signal: controller.signal }
        );

        if (!controller.signal.aborted) {
          setData(workspace);
        }

      } catch (err) {
        if (
          !controller.signal.aborted &&
          err.code !== "ERR_CANCELED"
        ) {
          setError(getError(err));
        }

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    setLoading(true);
    const timer = setTimeout(load, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    needsTickets,
    view,
    revision,
    user.id,
  ]);

  /* =====================================
     OLD NOTIFICATION ROUTE

     REDIRECT TO DASHBOARD
  ===================================== */

  if (view === "notifications") {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }

  /* =====================================
     INVALID PAGE
  ===================================== */

  if (!Object.hasOwn(TITLES, view)) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }

  /* =====================================
     FILTER TICKETS
  ===================================== */

  const tickets = data?.tickets || [];

  const filteredTickets = tickets.filter(
    (ticket) => {
      const statuses = STATUS_FILTERS[view];

      if (
        statuses &&
        !statuses.includes(ticket.status)
      ) {
        return false;
      }

      if (
        ticketId &&
        String(ticket.id) !== ticketId
      ) {
        return false;
      }

      return true;
    }
  );

  function changeTicketPriority(value) {
    const nextParams = new URLSearchParams(params);
    if (value) nextParams.set("priority", value);
    else nextParams.delete("priority");
    setParams(nextParams, { replace: true });
  }

  function clearTicketListFilters() {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("priority");
    nextParams.delete("id");
    setParams(nextParams, { replace: true });
  }

  /* =====================================
     DASHBOARD CONTENT
  ===================================== */

  return (
    <div className="admin-dashboard">

      {/* =================================
          EMPLOYEE DASHBOARD HEADING

          ONLY CREATE TICKET AND REFRESH

          NO NOTIFICATION BELL HERE
      ================================= */}

      <div className="page-heading employee-page-heading">

        <h1>{TITLES[view]}</h1>

        <div className="employee-topbar-actions">

          {/* CREATE TICKET */}

          {view === "dashboard" && (
            <Link
              className="primary-button employee-top-create"
              to="/tickets/create"
            >
              <Plus size={17} />

              <span>Create Ticket</span>
            </Link>
          )}

          {/* REFRESH BUTTON */}

          {!accountPage && (
            <button
              type="button"
              className="employee-top-refresh"
              onClick={reload}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh dashboard"
            >
              <RefreshCw
                size={19}
                className={
                  loading
                    ? "employee-refresh-spinning"
                    : ""
                }
              />
            </button>
          )}

        </div>

      </div>

      {/* =================================
          ACCOUNT PAGES
      ================================= */}

      {accountPage ? (
        <AccountForm
          key={view}
          view={view}
          user={user}
          onUserChange={onUserChange}
          onPasswordChanged={onPasswordChanged}
        />
      ) : (
        <>

          {/* ERROR MESSAGE */}

          {error && (
            <p
              className="error"
              role="alert"
            >
              {error}
            </p>
          )}

          {/* LOADING */}

          {!data && !error && (
            <p role="status">
              Loading your tickets...
            </p>
          )}

          {/* =================================
              DASHBOARD OVERVIEW
          ================================= */}

          {data && view === "dashboard" && (
            <DashboardOverview
              data={data}
              revision={revision}
            />
          )}

          {/* =================================
              TICKET LIST
          ================================= */}

          {data &&
            (
              view === "tickets" ||
              STATUS_FILTERS[view]
            ) && (
              <EmployeeTicketList
                key={`${user.id}-${view}-${ticketId || ""}`}
                tickets={filteredTickets}
                user={user}
                fixedStatus={STATUS_FILTERS[view]?.length === 1 ? STATUS_FILTERS[view][0] : ""}
                allowedStatuses={STATUS_FILTERS[view]}
                priority={priority}
                ticketId={ticketId}
                onPriorityChange={changeTicketPriority}
                onClearFilters={clearTicketListFilters}
              />
            )}

          {/* =================================
              TICKET CALENDAR
          ================================= */}

          {data && view === "calendar" && (
            <TicketCalendar
              tickets={tickets}
            />
          )}

          {/* =================================
              FEEDBACK
          ================================= */}

          {data && view === "feedback" && (
            <FeedbackForm
              tickets={tickets}
              reload={reload}
            />
          )}

        </>
      )}

    </div>
  );
}

/* Employee-only dynamic routes already defined in App.jsx */
export default function EmployeeDashboard(props) {
  const { view = "dashboard" } = useParams();
  const service = SERVICE_PAGES.find((item) => item.view === view);

  if (service) {
    return <EmployeeServices key={`${props.user.id}-${view}`} page={service} />;
  }

  return <EmployeeTicketWorkspace key={props.user.id} {...props} />;
}
