import React, {
  useEffect,
  useId,
  useState,
} from "react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import api from "../api";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

import {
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
  RefreshCw,
  Package,
  Wallet,
  Wrench,
  Settings,
  BookOpen,
  SlidersHorizontal,
  Timer,
  GitBranch,
  Library,
  Megaphone,

} from "lucide-react";

/* =========================================
   NORMALIZE VALUES
========================================= */

function normalize(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, " ");
}

/* =========================================
   IT ASSETS PERMISSION
========================================= */

function canManageITAssets(user) {
  if (!user || user.is_active === false) {
    return false;
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  const isITDepartment = [
    user.department_code,
    user.department,
    user.department_name,
  ].some((value) => {
    const department = normalize(value);

    return [
      "IT",
      "IT SUPPORT",
      "INFORMATION TECHNOLOGY",
    ].includes(department);
  });

  return (
    isITDepartment &&
    [
      "manager",
      "ho_admin",
      "agent",
      "admin",
    ].includes(role)
  );
}

/* =========================================
   SAP MODULE SERVICES

   NESTED MENU FOR SAP MANAGER ONLY
========================================= */

const SAP_MODULE_SERVICES = [
  {
    code: "PS",
    name: "SAP PS",
    description: "Project System",
    icon: FolderTree,

    services: [
      "Project Creation",
      "WBS Elements",
      "Project Budget",
      "Project Scheduling",
      "Project Settlement",
      "Project Reports",
    ],
  },

  {
    code: "MM",
    name: "SAP MM",
    description: "Materials Management",
    icon: Package,

    services: [
      "Purchase Requisition",
      "Purchase Order",
      "Material Master",
      "Goods Receipt",
      "Inventory Management",
      "Vendor Management",
    ],
  },

  {
    code: "FI",
    name: "SAP FI",
    description: "Financial Accounting",
    icon: Wallet,

    services: [
      "General Ledger",
      "Accounts Payable",
      "Accounts Receivable",
      "Asset Accounting",
      "Payment Processing",
      "Financial Reports",
    ],
  },

  {
    code: "PM",
    name: "SAP PM",
    description: "Plant Maintenance",
    icon: Wrench,

    services: [
      "Equipment Master",
      "Maintenance Notification",
      "Maintenance Order",
      "Preventive Maintenance",
      "Breakdown Maintenance",
      "Maintenance Reports",
    ],
  },
];

/* =========================================
   SAP MODULE MAPPING
========================================= */

const SAP_MODULE_MAPPING = {
  PS: "PS",
  "SAP PS": "PS",
  "PROJECT SYSTEM": "PS",
  "SAP PROJECT SYSTEM": "PS",

  MM: "MM",
  "SAP MM": "MM",
  "MATERIAL MANAGEMENT": "MM",
  "MATERIALS MANAGEMENT": "MM",
  "SAP MATERIAL MANAGEMENT": "MM",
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

const SERVICE_MANAGEMENT_MENU = [
  { name: "Service Catalog", icon: BookOpen, path: "/admin/service-catalog" },
  { name: "Ticket Configuration", icon: SlidersHorizontal, path: "/admin/ticket-configuration" },
  { name: "SLA Configuration", icon: Timer, path: "/admin/sla-configuration" },
  { name: "Escalation Rules", icon: GitBranch, path: "/admin/escalation-rules" },
  { name: "Knowledge Base", icon: Library, path: "/admin/knowledge-base" },
  { name: "Announcements", icon: Megaphone, path: "/admin/announcements" },
];

const MENU_PARAMS = [
  "status",
  "category",
  "view",
];

/* =========================================
   AGENT TICKET PATH
========================================= */

function getTicketPath(path, isAgent) {
  if (!isAgent) {
    return path;
  }

  const [pathname, search = ""] =
    path.split("?");

  const params = new URLSearchParams(search);

  params.set("scope", "assigned");

  return `${pathname}?${params.toString()}`;
}

/* =========================================
   SERVICE TICKET PATH
========================================= */

function getServicePath(service, isAgent = false) {
  const params = new URLSearchParams();

  params.set("category", service);

  if (isAgent) {
    params.set("scope", "assigned");
  }

  return `/tickets?${params.toString()}`;
}

/* =========================================
   SIDEBAR LINK
========================================= */

function SidebarLink({
  to,
  icon: Icon,
  size = 18,
  children,
}) {
  const { pathname, search } = useLocation();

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

      <button
        type="button"
        className={`menu-link sidebar-dropdown-toggle ${activePath ? "active" : ""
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
   DYNAMIC DEPARTMENT SERVICES HOOK
========================================= */

function useDepartmentServices(user) {

  const [result, setResult] = useState({
    key: "",
    services: [],
    loading: false,
    error: "",
  });

  const [refreshCount, setRefreshCount] =
    useState(0);

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const userId = user?.id;

  const departmentId =
    user?.department_id;

  const subDepartmentId =
    user?.sub_department_id;

  const isActive =
    user?.is_active !== false;

  const canLoadServices = Boolean(
    userId &&
    isActive &&
    [
      "agent",
      "manager",
      "ho_admin",
    ].includes(role)
  );

  const requestKey = JSON.stringify([
    userId,
    role,
    departmentId,
    subDepartmentId,
    isActive,
    refreshCount,
  ]);

  useEffect(() => {

    let cancelled = false;

    if (!canLoadServices) {
      return;
    }

    setResult({
      key: requestKey,
      services: [],
      loading: true,
      error: "",
    });

    async function loadServices() {

      try {

        const { data } = await api.get(
          "/department-services"
        );

        if (!Array.isArray(data?.services)) {
          throw new Error(
            "Invalid department services response."
          );
        }

        const services = data.services
          .filter(
            (service) =>
              typeof service === "string"
          )
          .map((service) => service.trim())
          .filter(
            (service) =>
              service &&
              normalize(service) !== "UNCLASSIFIED"
          );
        const uniqueServices = [
          ...new Set(services),
        ];

        if (!cancelled) {

          setResult({
            key: requestKey,
            services: uniqueServices,
            loading: false,
            error: "",
          });

        }

      } catch (error) {

        console.error(
          "Department services error:",
          error
        );

        if (!cancelled) {

          setResult({
            key: requestKey,
            services: [],
            loading: false,
            error:
              "Unable to load department services.",
          });

        }

      }

    }

    loadServices();

    return () => {
      cancelled = true;
    };

  }, [requestKey, canLoadServices]);

  const isCurrentResult =
    canLoadServices &&
    result.key === requestKey;

  return {

    services: isCurrentResult
      ? result.services
      : [],

    loading:
      canLoadServices &&
      (!isCurrentResult || result.loading),

    error: isCurrentResult
      ? result.error
      : "",

    refresh: () =>
      setRefreshCount((value) => value + 1),

  };
}

/* =========================================
   COMMON SERVICE LOADING MESSAGE
========================================= */

function ServicesLoading({
  message = "Loading services...",
}) {
  return (
    <div
      className="sidebar-service-message"
      role="status"
    >
      <RefreshCw
        size={15}
        className="sidebar-service-spinner"
        aria-hidden="true"
      />

      <span>{message}</span>
    </div>
  );
}

/* =========================================
   COMMON SERVICE ERROR MESSAGE
========================================= */

function ServicesError({
  error,
  refresh,
}) {
  return (
    <div className="sidebar-service-error">

      <span>{error}</span>

      <button
        type="button"
        className="sidebar-service-retry"
        onClick={refresh}
      >
        <RefreshCw size={14} />

        Retry
      </button>

    </div>
  );
}

/* =========================================
   COMMON DEPARTMENT SERVICES MENU

   IT AGENT
   IT MANAGER
   HR AGENT
   HR MANAGER
   SAP AGENT - ASSIGNED MODULE ONLY
========================================= */

function DepartmentServicesMenu({
  categories = [],
  loading,
  error,
  refresh,
  activePath,
  isAgent,
}) {

  return (

    <SidebarDropdown
      label="Department Services"
      icon={Folder}
      activePath={activePath}
    >

      {/* LOADING SERVICES */}

      {loading && (
        <ServicesLoading />
      )}

      {/* SERVICE ERROR */}

      {!loading && error && (
        <ServicesError
          error={error}
          refresh={refresh}
        />
      )}

      {/* EMPTY SERVICES */}

      {!loading &&
        !error &&
        categories.length === 0 && (

          <div className="sidebar-service-message">

            <Folder size={15} />

            <span>No services assigned</span>

          </div>

        )}

      {/* DEPARTMENT SERVICES */}

      {!loading &&
        !error &&
        categories.map((service) => (

          <SidebarLink
            key={service}
            to={getServicePath(
              service,
              isAgent
            )}
            icon={Folder}
            size={16}
          >

            {service}

          </SidebarLink>

        ))}

    </SidebarDropdown>

  );

}

/* =========================================
   SAP DEPARTMENT MANAGER SERVICES MENU

   SAP PS
   SAP MM
   SAP FI
   SAP PM

   ONLY FOR SAP DEPARTMENT MANAGERS
========================================= */

function SAPManagerServicesMenu({
  categories = [],
  loading,
  error,
  refresh,
  activePath,
}) {

  const modulePanelId = useId();

  /* =====================================
     IDENTIFY ACTIVE SAP MODULE
  ===================================== */

  const activeModule =
    SAP_MODULE_SERVICES.find((module) =>
      module.services.some(
        (service) =>
          normalize(service) ===
          normalize(activePath)
      )
    )?.code || "";

  /* =====================================
     EXPANDED MODULE
  ===================================== */

  const [
    expandedModule,
    setExpandedModule,
  ] = useState(activeModule);

  useEffect(() => {

    if (activeModule) {
      setExpandedModule(activeModule);
    }

  }, [activeModule]);

  /* =====================================
     AUTHORIZED BACKEND SERVICES
  ===================================== */

  const authorizedServices = new Map(
    categories.map((service) => [
      normalize(service),
      service,
    ])
  );

  /* =====================================
     GROUP SERVICES BY SAP MODULE
  ===================================== */

  const modules = SAP_MODULE_SERVICES.map(
    (module) => ({

      ...module,

      services: module.services
        .map((service) =>
          authorizedServices.get(
            normalize(service)
          )
        )
        .filter(Boolean),

    })
  );

  /* =====================================
     OTHER AUTHORIZED SERVICES
  ===================================== */

  const mappedServices = new Set(
    modules.flatMap(
      (module) => module.services
    )
  );

  const otherServices = categories.filter(
    (service) =>
      !mappedServices.has(service)
  );

  /* =====================================
     TOGGLE SAP MODULE
  ===================================== */

  function toggleModule(moduleCode) {

    setExpandedModule((current) =>
      current === moduleCode
        ? ""
        : moduleCode
    );

  }

  /* =====================================
     SAP MANAGER MENU UI
  ===================================== */

  return (

    <SidebarDropdown
      label="Department Services"
      icon={Folder}
      activePath={activePath}
    >

      {/* LOADING */}

      {loading && (
        <ServicesLoading
          message="Loading SAP services..."
        />
      )}

      {/* ERROR */}

      {!loading && error && (
        <ServicesError
          error={error}
          refresh={refresh}
        />
      )}

      {/* EMPTY SERVICES */}

      {!loading &&
        !error &&
        categories.length === 0 && (

          <div className="sidebar-service-message">

            <Folder size={15} />

            <span>
              No SAP services available
            </span>

          </div>

        )}

      {/* SAP MODULE DROPDOWNS */}

      {!loading &&
        !error &&
        categories.length > 0 &&
        modules.map((module) => {

          const ModuleIcon = module.icon;

          const isOpen =
            expandedModule === module.code;

          const isActive =
            activeModule === module.code;

          const panelId =
            `${modulePanelId}-${module.code}`;

          return (

            <div
              key={module.code}
              className="sap-manager-module"
            >

              {/* MODULE BUTTON */}

              <button
                type="button"
                className={`menu-link sap-module-toggle ${isOpen
                    ? "sap-module-open"
                    : ""
                  } ${isActive
                    ? "sap-module-active"
                    : ""
                  }`}
                aria-expanded={isOpen}
                aria-controls={panelId}
                aria-label={`${module.name} - ${module.description}`}
                title={`${module.name} - ${module.description}`}
                onClick={() =>
                  toggleModule(module.code)
                }
              >

                <ModuleIcon
                  size={16}
                  aria-hidden="true"
                />

                <span>
                  {module.name}
                </span>

                {/* SERVICE COUNT */}

                <span className="sap-module-count">
                  {module.services.length}
                </span>

                {/* DROPDOWN ARROW */}

                <ChevronDown
                  size={14}
                  className={`sap-module-chevron ${isOpen
                      ? "rotated"
                      : ""
                    }`}
                  aria-hidden="true"
                />

              </button>

              {/* MODULE SERVICES */}

              <div
                id={panelId}
                className="sap-module-services"
                hidden={!isOpen}
              >

                {/* EMPTY MODULE */}

                {module.services.length === 0 && (

                  <div className="sidebar-service-message">

                    <span>
                      No services available
                    </span>

                  </div>

                )}

                {/* SERVICE LINKS */}

                {module.services.map(
                  (service) => (

                    <SidebarLink
                      key={service}
                      to={getServicePath(
                        service,
                        false
                      )}
                      icon={Folder}
                      size={14}
                    >

                      {service}

                    </SidebarLink>

                  )
                )}

              </div>

            </div>

          );

        })}

      {/* OTHER AUTHORIZED SERVICES */}

      {!loading &&
        !error &&
        otherServices.map((service) => (

          <SidebarLink
            key={service}
            to={getServicePath(
              service,
              false
            )}
            icon={Folder}
            size={16}
          >

            {service}

          </SidebarLink>

        ))}

    </SidebarDropdown>

  );

}

/* =========================================
   MAIN SIDEBAR

   ADMIN
   DEPARTMENT MANAGER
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
     ASSIGNED DEPARTMENT
  ===================================== */

  const departmentCode = normalize(
    user?.department_code
  );

  const departmentName = normalize(
    user?.department
  );

  const isSAPDepartment = [
    departmentCode,
    departmentName,
    normalize(user?.department_name),
  ].some((value) =>
    [
      "SAP",
      "SAP SUPPORT",
      "SAP SERVICES",
    ].includes(value)
  );

  /* =====================================
     SAP DEPARTMENT MANAGER PERMISSION

     NESTED SAP MODULES ONLY FOR MANAGER
  ===================================== */

  const isSAPManager = Boolean(
    isManager &&
    isSAPDepartment &&
    user?.is_active !== false
  );

  /* =====================================
     ASSIGNED SAP MODULE

     PROFILE BASED
     NOT SESSION STORAGE BASED
  ===================================== */

  const assignedSAPModule = [
    user?.sub_department_code,
    user?.sub_department_name,
    user?.sub_department,
    user?.sap_module,
  ]
    .map(
      (value) =>
        SAP_MODULE_MAPPING[
        normalize(value)
        ]
    )
    .find(Boolean) || "";

  /* =====================================
     ACCOUNT MENU VISIBILITY
  ===================================== */

  const shouldHideAccountMenu =
    hideAccountMenu || isManager;

  /* =====================================
     IT ASSETS PERMISSION
  ===================================== */

  const showITAssets =
    !isSAPDepartment &&
    canManageITAssets(user);

  /* =====================================
     DYNAMIC DEPARTMENT SERVICES
  ===================================== */

  const {
    services: categories,
    loading: servicesLoading,
    error: servicesError,
    refresh: refreshServices,
  } = useDepartmentServices(user);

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

  const activeServiceManagementPath = SERVICE_MANAGEMENT_MENU.some(
    (item) => item.path === normalizedPath
  ) ? normalizedPath : null;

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
          ASSIGNED SAP AGENT MODULE

          NO SWITCH WORKSPACE
      ================================= */}

      {isAgent &&
        isSAPDepartment &&
        assignedSAPModule && (

          <div className="department-label">

            SAP {assignedSAPModule} Tickets

          </div>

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
                to={getTicketPath(
                  item.path,
                  true
                )}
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
              AGENT DEPARTMENT SERVICES

              IT AGENT - IT SERVICES
              SAP AGENT - ASSIGNED MODULE
              NO SAP MODULE DROPDOWNS
          ================================= */}

          <DepartmentServicesMenu
            categories={categories}
            loading={servicesLoading}
            error={servicesError}
            refresh={refreshServices}
            activePath={activeDepartmentPath}
            isAgent={true}
          />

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
              IT DEPARTMENT ONLY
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
              DEPARTMENT MANAGER SERVICES

              SAP MANAGER:
                SAP PS
                SAP MM
                SAP FI
                SAP PM

              OTHER MANAGERS:
                NORMAL DEPARTMENT SERVICES

              ADMIN:
                NO DEPARTMENT SERVICES MENU
          ================================= */}

          {isManager && !isAdmin && (

            isSAPManager ? (

              <SAPManagerServicesMenu
                key={`sap-manager-${user?.id}`}
                categories={categories}
                loading={servicesLoading}
                error={servicesError}
                refresh={refreshServices}
                activePath={activeDepartmentPath}
              />

            ) : (

              <DepartmentServicesMenu
                categories={categories}
                loading={servicesLoading}
                error={servicesError}
                refresh={refreshServices}
                activePath={activeDepartmentPath}
                isAgent={false}
              />

            )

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

              {/* AGENT PERFORMANCE */}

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

              {/* ORGANIZATION MANAGEMENT */}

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

              {/* USER MANAGEMENT */}

              <SidebarLink
                to="/admin/users"
                icon={Users}
              >

                User Management

              </SidebarLink>

              <SidebarDropdown
                label="Service Management"
                icon={Settings}
                activePath={activeServiceManagementPath}
              >
                {SERVICE_MANAGEMENT_MENU.map((item) => (
                  <SidebarLink key={item.path} to={item.path} icon={item.icon} size={16}>
                    {item.name}
                  </SidebarLink>
                ))}
              </SidebarDropdown>

            </>

          )}

        </>

      )}

      {/* =================================
          ACCOUNT MENU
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