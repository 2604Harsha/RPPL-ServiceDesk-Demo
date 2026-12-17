import React, {
  useEffect,
  useId,
  useState,
} from "react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

import {
  ArrowLeftRight,
  Archive,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle,
  ChevronDown,
  Clock,
  FileText,
  Folder,
  FolderTree,
  Gauge,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageSquare,
  Ticket,
  Users,
  UserCircle,
  Monitor,
  TrendingUp,
  Layers,
  MapPin,
  ShieldCheck,
} from "lucide-react";

/* =========================================
   IT ASSETS PERMISSION
========================================= */

function canManageITAssets(user) {
  if (!user) return false;

  if (user.is_active === false) {
    return false;
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  const isITDepartment = [
    user.department_code,
    user.department,
  ].some((value) => {
    const department = String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[-_\s]+/g, " ");

    return (
      department === "it" ||
      department === "it support"
    );
  });

  return (
    isITDepartment &&
    (
      role === "manager" ||
      role === "agent" ||
      role === "admin"
    )
  );
}

/* =========================================
   IT DEPARTMENT SERVICES
========================================= */

const IT_SERVICES = [
  "Hardware Support",
  "Network & Wi-Fi",
  "Software Support",
  "Outlook & Email",
  "Access & Password",
  "IT Assets",
  "System Errors",
];

/* =========================================
   HR DEPARTMENT SERVICES
========================================= */

const HR_SERVICES = [
  "Onboarding",
  "Attendance",
  "Leave Requests",
  "Payroll & Payslips",
  "HR Letters",
  "Employee Master",
  "Exit Clearance",
];

/* =========================================
   TICKET MENU
========================================= */

const TICKET_MENU = [
  {
    name: "All Tickets",
    icon: Ticket,
    path: "/tickets",
  },
  {
    name: "New Tickets",
    icon: Mail,
    path: "/tickets?status=New",
  },
  {
    name: "Assigned Tickets",
    icon: Users,
    path: "/tickets?status=Assigned",
  },
  {
    name: "In Progress",
    icon: Clock,
    path: "/tickets?status=In+Progress",
  },
  {
    name: "Pending User",
    icon: Clock,
    path: "/tickets?status=Pending+User",
  },
  {
    name: "On Hold",
    icon: Clock,
    path: "/tickets?status=On+Hold",
  },
  {
    name: "Resolved Tickets",
    icon: CheckCircle,
    path: "/tickets?status=Resolved",
  },
  {
    name: "Closed Tickets",
    icon: Archive,
    path: "/tickets?status=Closed",
  },
  {
    name: "Reopened Tickets",
    icon: Ticket,
    path: "/tickets?status=Reopened",
  },
];

/* =========================================
   REPORT MENU
========================================= */

const REPORT_MENU = [
  {
    name: "Reports",
    icon: FileText,
    path: "/reports",
  },
  {
    name: "Analytics",
    icon: BarChart3,
    path: "/analytics",
  },
  {
    name: "SLA Measurement",
    icon: Gauge,
    path: "/sla-measurement",
  },
  {
    name: "Ticket Feedback",
    icon: MessageSquare,
    path: "/feedback-results",
  },
];

/* =========================================
   AGENT PERFORMANCE MENU
   ADMIN ONLY
========================================= */

const AGENT_PERFORMANCE_MENU = [
  {
    name: "Performance Overview",
    icon: BarChart3,
    path: "/admin/agent-performance",
  },
  {
    name: "Agent Performance Report",
    icon: FileText,
    path: "/admin/agent-performance-report",
  },
];

/* =========================================
   ORGANIZATION MANAGEMENT MENU
   ADMIN ONLY
========================================= */

const ORGANIZATION_MENU = [
  {
    name: "All Departments",
    icon: Building2,
    path: "/admin/departments",
  },
  {
    name: "Sub-Departments",
    icon: Layers,
    path: "/admin/sub-departments",
  },
  {
    name: "Site Management",
    icon: MapPin,
    path: "/admin/site-management",
  },
  {
    name: "Roles & Permissions",
    icon: ShieldCheck,
    path: "/admin/roles-permissions",
  },
];

/* =========================================
   MENU QUERY PARAMETERS
========================================= */

const MENU_PARAMS = [
  "status",
  "category",
  "view",
];

/* =========================================
   SIDEBAR LINK
========================================= */

function SidebarLink({
  to,
  icon: Icon,
  size = 18,
  children,
}) {
  const { pathname, search } =
    useLocation();

  const [targetPath, targetSearch = ""] =
    to.split("?");

  const currentParams =
    new URLSearchParams(search);

  const targetParams =
    new URLSearchParams(targetSearch);

  const isSelected =
    pathname.replace(/\/$/, "") ===
      targetPath &&
    MENU_PARAMS.every(
      (key) =>
        currentParams.get(key) ===
        targetParams.get(key)
    );

  return (
    <Link
      to={to}
      className={
        isSelected
          ? "menu-link active"
          : "menu-link"
      }
      aria-current={
        isSelected ? "page" : undefined
      }
      title={
        typeof children === "string"
          ? children
          : undefined
      }
      aria-label={
        typeof children === "string"
          ? children
          : undefined
      }
    >
      <Icon
        size={size}
        aria-hidden="true"
      />

      <span>{children}</span>

    </Link>
  );
}

/* =========================================
   COMMON SIDEBAR DROPDOWN
========================================= */

function SidebarDropdown({
  label,
  icon: Icon,
  activePath,
  children,
}) {
  const panelId = useId();

  const [isOpen, setIsOpen] =
    useState(Boolean(activePath));

  useEffect(() => {
    if (activePath) {
      setIsOpen(true);
    }
  }, [activePath]);

  return (
    <div className="sidebar-dropdown">

      {/* DROPDOWN BUTTON */}

      <button
        type="button"
        className={`menu-link sidebar-dropdown-toggle ${
          activePath ? "active" : ""
        }`}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={label}
        title={label}
        onClick={() =>
          setIsOpen((open) => !open)
        }
      >
        <Icon
          size={18}
          aria-hidden="true"
        />

        <span>{label}</span>

        <ChevronDown
          size={16}
          className="sidebar-dropdown-chevron"
          aria-hidden="true"
        />

      </button>

      {/* DROPDOWN CONTENT */}

      <div
        id={panelId}
        className="sidebar-submenu"
        hidden={!isOpen}
      >
        {children}
      </div>

    </div>
  );
}

/* =========================================
   MAIN SIDEBAR

   ADMIN
   MANAGER
   AGENT
========================================= */

export default function Sidebar({
  user,
  logout,
  hideAccountMenu = false,
}) {
  const { pathname, search } =
    useLocation();

  /* =====================================
     USER ROLES
  ===================================== */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isAdmin =
    role === "admin" &&
    user?.is_active !== false;

  const isAgent =
    role === "agent";

  const isManager =
    role === "manager" ||
    role === "ho_admin";

  /* =====================================
     SELECTED WORKSPACE

     FIXED: WORKSPACE VARIABLE DECLARED
  ===================================== */

  const workspace = String(
    sessionStorage.getItem(
      "rppl_selected_service"
    ) || ""
  )
    .trim()
    .toUpperCase();

  /* =====================================
     SELECTED SAP MODULE
  ===================================== */

  const sapModule = String(
    sessionStorage.getItem(
      "rppl_selected_sap_module"
    ) || ""
  )
    .trim()
    .toUpperCase();

  /* =====================================
     WORKSPACE DISPLAY LABEL
  ===================================== */

  const workspaceLabel =
    workspace === "SAP"
      ? sapModule === "OTHER"
        ? "Other SAP Tickets"
        : sapModule
          ? `SAP ${sapModule} Tickets`
          : "SAP Tickets"
      : workspace === "IT"
        ? "IT Tickets"
        : "Select Workspace";

  /* =====================================
     WORKSPACE SWITCH PERMISSION

     ADMIN   - HIDDEN
     MANAGER - VISIBLE
     AGENT   - VISIBLE
  ===================================== */

  const showWorkspaceSwitch =
    user?.is_active !== false &&
    (isManager || isAgent);

  /* =====================================
     ACCOUNT MENU VISIBILITY
  ===================================== */

  const shouldHideAccountMenu =
    hideAccountMenu || isManager;

  /* =====================================
     IT ASSETS PERMISSION
  ===================================== */

  const showITAssets =
    workspace !== "SAP" &&
    canManageITAssets(user);

  /* =====================================
     DEPARTMENT SERVICES
  ===================================== */

  const categories =
    user?.department_code === "HR"
      ? HR_SERVICES
      : IT_SERVICES;

  /* =====================================
     ACTIVE MENU
  ===================================== */

  const normalizedPath =
    pathname.replace(/\/$/, "");

  const isTicketPage =
    normalizedPath === "/tickets";

  const currentParams =
    new URLSearchParams(search);

  const category =
    currentParams.get("category");

  const status =
    currentParams.get("status");

  const activeTicketPath =
    isTicketPage && !category
      ? status || "/tickets"
      : null;

  const activeDepartmentPath =
    isTicketPage &&
    categories.includes(category)
      ? category
      : null;

  /* =====================================
     ACTIVE AGENT PERFORMANCE MENU
  ===================================== */

  const activeAgentPerformancePath =
    AGENT_PERFORMANCE_MENU.some(
      (item) =>
        item.path === normalizedPath
    )
      ? normalizedPath
      : null;

  /* =====================================
     ACTIVE ORGANIZATION MANAGEMENT MENU
  ===================================== */

  const activeOrganizationPath =
    ORGANIZATION_MENU.some(
      (item) =>
        item.path === normalizedPath
    )
      ? normalizedPath
      : null;

  /* =====================================
     PROFILE PATH
  ===================================== */

  const profilePath = isAgent
    ? "/agent/profile"
    : "/profile";

  /* =====================================
     SIDEBAR UI
  ===================================== */

  return (
    <aside
      className="sidebar"
      aria-label="Staff sidebar"
    >

      {/* =================================
          COMPANY LOGO
      ================================= */}

      <div className="brand">

        <div
          className="sidebar-logo-frame"
          title="Rithwik Projects"
        >

          <img
            src={rithwikLogo}
            alt="Rithwik Projects Service Desk"
            className="sidebar-brand-logo"
          />

        </div>

      </div>

      {/* =================================
          DEPARTMENT LABEL
      ================================= */}

      <div className="department-label">

        {isAdmin
          ? "System Administration"
          : user?.department ||
            "Service Desk"}

      </div>

      {/* =================================
          SELECTED WORKSPACE

          ADMIN   - NOT DISPLAYED
          MANAGER - DISPLAYED
          AGENT   - DISPLAYED
      ================================= */}

      {showWorkspaceSwitch && (
        <>

          <div className="department-label">

            {workspaceLabel}

          </div>

          <SidebarLink
            to="/select-service"
            icon={ArrowLeftRight}
          >
            Switch Workspace
          </SidebarLink>

        </>
      )}

      {/* =================================
          AGENT SIDEBAR
      ================================= */}

      {isAgent && (
        <>

          <div className="menu-heading">
            AGENT WORKSPACE
          </div>

          {/* DASHBOARD */}

          <SidebarLink
            to="/dashboard"
            icon={LayoutDashboard}
          >
            Dashboard
          </SidebarLink>

          {/* MY TICKETS */}

          <SidebarDropdown
            label="My Tickets"
            icon={Ticket}
            activePath={activeTicketPath}
          >

            {TICKET_MENU.map((item) => (

              <SidebarLink
                key={item.path}
                to={item.path}
                icon={item.icon}
                size={16}
              >
                {item.name}
              </SidebarLink>

            ))}

          </SidebarDropdown>

          {/* TICKET CALENDAR */}

          <SidebarLink
            to="/ticket-calendar"
            icon={CalendarDays}
          >
            Ticket Calendar
          </SidebarLink>

          {/* DEPARTMENT SERVICES */}

          <SidebarDropdown
            label="Department Services"
            icon={Folder}
            activePath={activeDepartmentPath}
          >

            {categories.map((service) => (

              <SidebarLink
                key={service}
                to={`/tickets?category=${encodeURIComponent(
                  service
                )}`}
                icon={Folder}
                size={16}
              >
                {service}
              </SidebarLink>

            ))}

          </SidebarDropdown>

          {/* =================================
              AGENT PERFORMANCE
          ================================= */}

          <div className="menu-heading">
            PERFORMANCE
          </div>

          {REPORT_MENU.map((item) => (

            <SidebarLink
              key={item.path}
              to={item.path}
              icon={item.icon}
            >
              {item.name}
            </SidebarLink>

          ))}

          {/* =================================
              IT ASSETS

              IT WORKSPACE ONLY
          ================================= */}

          {showITAssets && (

            <SidebarLink
              to="/it-assets"
              icon={Monitor}
            >
              IT Assets
            </SidebarLink>

          )}

        </>
      )}

      {/* =================================
          ADMIN AND MANAGER SIDEBAR
      ================================= */}

      {!isAgent && (
        <>

          <div className="menu-heading">
            WORKSPACE
          </div>

          {/* DASHBOARD */}

          <SidebarLink
            to="/dashboard"
            icon={LayoutDashboard}
          >
            Dashboard
          </SidebarLink>

          {/* TICKETS */}

          <SidebarDropdown
            label="Tickets"
            icon={Ticket}
            activePath={activeTicketPath}
          >

            {TICKET_MENU.map((item) => (

              <SidebarLink
                key={item.path}
                to={item.path}
                icon={item.icon}
                size={16}
              >
                {item.name}
              </SidebarLink>

            ))}

          </SidebarDropdown>

          {/* TICKET CALENDAR */}

          <SidebarLink
            to="/ticket-calendar"
            icon={CalendarDays}
          >
            Ticket Calendar
          </SidebarLink>

          {/* =================================
              DEPARTMENT SERVICES
              MANAGER ONLY
          ================================= */}

          {!isAdmin && (

            <SidebarDropdown
              label="Department Services"
              icon={Folder}
              activePath={activeDepartmentPath}
            >

              {categories.map((service) => (

                <SidebarLink
                  key={service}
                  to={`/tickets?category=${encodeURIComponent(
                    service
                  )}`}
                  icon={Folder}
                  size={16}
                >
                  {service}
                </SidebarLink>

              ))}

            </SidebarDropdown>

          )}

          {/* =================================
              REPORTS AND ANALYTICS
          ================================= */}

          {REPORT_MENU.map((item) => (

            <SidebarLink
              key={item.path}
              to={item.path}
              icon={item.icon}
            >
              {item.name}
            </SidebarLink>

          ))}

          {/* =================================
              IT ASSETS REGISTER
          ================================= */}

          {showITAssets && (

            <SidebarLink
              to="/it-assets?view=register"
              icon={Monitor}
            >
              IT Assets
            </SidebarLink>

          )}

          {/* =================================
              ADMINISTRATION
              ADMIN ONLY
          ================================= */}

          {isAdmin && (
            <>

              <div className="menu-heading">
                ADMINISTRATION
              </div>

              {/* =================================
                  AGENT PERFORMANCE DROPDOWN
              ================================= */}

              <SidebarDropdown
                label="Agent Performance"
                icon={TrendingUp}
                activePath={
                  activeAgentPerformancePath
                }
              >

                {AGENT_PERFORMANCE_MENU.map(
                  (item) => (

                    <SidebarLink
                      key={item.path}
                      to={item.path}
                      icon={item.icon}
                      size={16}
                    >
                      {item.name}
                    </SidebarLink>

                  )
                )}

              </SidebarDropdown>

              {/* =================================
                  ORGANIZATION MANAGEMENT
              ================================= */}

              <SidebarDropdown
                label="Organization"
                icon={FolderTree}
                activePath={
                  activeOrganizationPath
                }
              >

                {ORGANIZATION_MENU.map(
                  (item) => (

                    <SidebarLink
                      key={item.path}
                      to={item.path}
                      icon={item.icon}
                      size={16}
                    >
                      {item.name}
                    </SidebarLink>

                  )
                )}

              </SidebarDropdown>

              {/* =================================
                  USER MANAGEMENT
              ================================= */}

              <SidebarLink
                to="/admin/users"
                icon={Users}
              >
                User Management
              </SidebarLink>

            </>
          )}

        </>
      )}

      {/* =================================
          ACCOUNT MENU

          HIDDEN WHEN PROFILE AND LOGOUT
          ARE AVAILABLE IN TOP BAR
      ================================= */}

      {!shouldHideAccountMenu && (
        <>

          <div className="menu-heading">
            ACCOUNT
          </div>

          {/* PROFILE MANAGEMENT */}

          <SidebarLink
            to={profilePath}
            icon={UserCircle}
          >
            Profile Management
          </SidebarLink>

          {/* LOGOUT */}

          <button
            type="button"
            className="logout-button"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
          >

            <LogOut
              size={18}
              aria-hidden="true"
            />

            <span>Logout</span>

          </button>

        </>
      )}

    </aside>
  );
}