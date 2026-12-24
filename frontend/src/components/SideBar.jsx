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
  ClipboardCheck,
  ClipboardList,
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
  History,
  GitBranch,
  Library,
  Megaphone,
  Siren,
  UserX,
  CircleHelp,
  Activity,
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
   NORMALIZE ROLE
========================================= */

function getUserRole(user) {
  return String(user?.role || "")
    .trim()
    .toLowerCase();
}

/* =========================================
   IT ASSETS PERMISSION
========================================= */

function canManageITAssets(user) {
  if (
    !user ||
    user.is_active === false
  ) {
    return false;
  }

  const role = getUserRole(user);

  const isITDepartment = [
    user.department_code,
    user.department,
    user.department_name,
  ].some((value) =>
    [
      "IT",
      "IT SUPPORT",
      "INFORMATION TECHNOLOGY",
    ].includes(normalize(value))
  );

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
   CURRENT SLA AND ESCALATION PERMISSIONS
========================================= */
function canAccessSLAOperations(user) {
  return Boolean(
    user &&
    user.is_active !== false &&
    ["admin", "manager"].includes(getUserRole(user))
  );
}

/* =========================================
   SAP MODULE SERVICES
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
   TEAM MANAGEMENT
   DEPARTMENT MANAGER ONLY
========================================= */

const TEAM_MANAGEMENT_MENU = [

  {
    name: "Department Agents",
    icon: Users,
    view: "department-agents",
    path: "/dashboard?view=department-agents",
  },

  {
    name: "Agent Performance",
    icon: TrendingUp,
    view: "agent-performance",
    path: "/dashboard?view=agent-performance",
  },

  {
    name: "Workload Management",
    icon: Layers,
    view: "workload-management",
    path: "/dashboard?view=workload-management",
  },

  {
    name: "Task Management",
    icon: ClipboardList,
    view: "task-management",
    path: "/dashboard?view=task-management",
  },

];

/* =========================================
   REPORTS AND ANALYTICS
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
   AGENT PERFORMANCE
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
   ORGANIZATION MANAGEMENT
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
   SERVICE MANAGEMENT
   ADMIN ONLY
========================================= */

const SERVICE_MANAGEMENT_MENU = [

  {
    name: "Service Catalog",
    icon: BookOpen,
    path: "/admin/service-catalog",
  },

  {
    name: "Ticket Configuration",
    icon: SlidersHorizontal,
    path: "/admin/ticket-configuration",
  },

  {
    name: "SLA Configuration",
    icon: Timer,
    path: "/admin/sla-configuration",
  },

  {
    name: "Escalation Rules",
    icon: GitBranch,
    path: "/admin/escalation-rules",
  },

  {
    name: "Knowledge Base",
    icon: Library,
    path: "/admin/knowledge-base",
  },

  {
    name: "Resolution Templates",
    icon: ClipboardList,
    path: "/admin/resolution-templates",
  },

  {
    name: "Announcements",
    icon: Megaphone,
    path: "/admin/announcements",
  },

];

/* =========================================
   MENU QUERY PARAMETERS
========================================= */

const MENU_PARAMS = [

  "status",

  "assignment",

  "category",

  "view",

];

/* =========================================
   AGENT TICKET PATH
========================================= */

function getTicketPath(
  path,
  isAgent
) {
  if (!isAgent) {
    return path;
  }

  const [
    pathname,
    search = "",
  ] = path.split("?");

  const params =
    new URLSearchParams(search);

  params.set(
    "scope",
    "assigned"
  );

  return `${pathname}?${params.toString()}`;
}

/* =========================================
   SERVICE TICKET PATH
========================================= */

function getServicePath(
  service,
  isAgent = false
) {
  const params =
    new URLSearchParams();

  params.set(
    "category",
    service
  );

  if (isAgent) {
    params.set(
      "scope",
      "assigned"
    );
  }

  return `/tickets?${params.toString()}`;
}

/* =========================================
   COMMON SIDEBAR LINK
========================================= */

function SidebarLink({
  to,
  icon: Icon,
  size = 18,
  children,
}) {
  const {
    pathname,
    search,
  } = useLocation();

  const [
    targetPath,
    targetSearch = "",
  ] = to.split("?");

  const currentParams =
    new URLSearchParams(search);

  const targetParams =
    new URLSearchParams(
      targetSearch
    );

  const isSelected =
    pathname.replace(/\/$/, "") ===
      targetPath.replace(/\/$/, "") &&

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
        isSelected
          ? "page"
          : undefined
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

      <span>
        {children}
      </span>

    </Link>
  );
}

/* =========================================
   COMMON MENU LIST
========================================= */

function SidebarMenuItems({
  items,
  isAgent = false,
  size = 18,
}) {
  return (
    <>
      {items.map((item) => (

        <SidebarLink
          key={item.path}
          to={
            isAgent
              ? getTicketPath(
                  item.path,
                  true
                )
              : item.path
          }
          icon={item.icon}
          size={size}
        >

          {item.name}

        </SidebarLink>

      ))}
    </>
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
        className={`menu-link sidebar-dropdown-toggle ${
          activePath
            ? "active"
            : ""
        }`}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={label}
        title={label}
        onClick={() =>
          setIsOpen(
            (open) => !open
          )
        }
      >

        <Icon
          size={18}
          aria-hidden="true"
        />

        <span>
          {label}
        </span>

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
  const [result, setResult] =
    useState({

      key: "",

      services: [],

      loading: false,

      error: "",

    });

  const [refreshCount, setRefreshCount] =
    useState(0);

  const role =
    getUserRole(user);

  const userId =
    user?.id;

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

  /* =====================================
     LOAD DEPARTMENT SERVICES
  ===================================== */

  useEffect(() => {

    if (!canLoadServices) {
      return;
    }

    const controller =
      new AbortController();

    setResult({

      key: requestKey,

      services: [],

      loading: true,

      error: "",

    });

    async function loadServices() {
      try {

        const { data } = await api.get(
          "/department-services",
          {
            signal:
              controller.signal,
          }
        );

        if (controller.signal.aborted) {
          return;
        }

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

          .map(
            (service) =>
              service.trim()
          )

          .filter(
            (service) =>

              service &&

              normalize(service) !==
                "UNCLASSIFIED"
          );

        const uniqueServices = [
          ...new Set(services),
        ];

        setResult({

          key: requestKey,

          services: uniqueServices,

          loading: false,

          error: "",

        });

      } catch (error) {

        if (controller.signal.aborted) {
          return;
        }

        console.error(
          "Department services error:",
          error
        );

        setResult({

          key: requestKey,

          services: [],

          loading: false,

          error:
            "Unable to load department services.",

        });
      }
    }

    void loadServices();

    return () => {

      controller.abort();

    };

  }, [
    requestKey,
    canLoadServices,
  ]);

  const isCurrentResult =

    canLoadServices &&

    result.key === requestKey;

  return {

    services: isCurrentResult

      ? result.services

      : [],

    loading:

      canLoadServices &&

      (
        !isCurrentResult ||
        result.loading
      ),

    error: isCurrentResult

      ? result.error

      : "",

    refresh: () =>

      setRefreshCount(
        (value) => value + 1
      ),

  };
}

/* =========================================
   SERVICE LOADING MESSAGE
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

      <span>
        {message}
      </span>

    </div>
  );
}

/* =========================================
   SERVICE ERROR MESSAGE
========================================= */

function ServicesError({
  error,
  refresh,
}) {
  return (
    <div className="sidebar-service-error">

      <span>
        {error}
      </span>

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
   SAP AGENT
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

      {loading && (

        <ServicesLoading />

      )}

      {!loading && error && (

        <ServicesError
          error={error}
          refresh={refresh}
        />

      )}

      {!loading &&
        !error &&
        categories.length === 0 && (

          <div className="sidebar-service-message">

            <Folder size={15} />

            <span>
              No services assigned
            </span>

          </div>

        )}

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
========================================= */

function SAPManagerServicesMenu({
  categories = [],
  loading,
  error,
  refresh,
  activePath,
}) {
  const modulePanelId =
    useId();

  const activeModule =

    SAP_MODULE_SERVICES.find((module) =>

      module.services.some(
        (service) =>

          normalize(service) ===

          normalize(activePath)
      )

    )?.code || "";

  const [
    expandedModule,
    setExpandedModule,
  ] = useState(activeModule);

  useEffect(() => {

    if (activeModule) {
      setExpandedModule(
        activeModule
      );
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
     GROUP AUTHORIZED SAP SERVICES
  ===================================== */

  const modules =
    SAP_MODULE_SERVICES.map(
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
     OTHER AUTHORIZED CATALOG SERVICES
  ===================================== */

  const mappedServices = new Set(

    modules.flatMap(
      (module) => module.services
    )

  );

  const otherServices =
    categories.filter(
      (service) =>
        !mappedServices.has(service)
    );

  /* =====================================
     TOGGLE SAP MODULE
  ===================================== */

  function toggleModule(moduleCode) {

    setExpandedModule(
      (current) =>

        current === moduleCode

          ? ""

          : moduleCode
    );
  }

  return (
    <SidebarDropdown
      label="Department Services"
      icon={Folder}
      activePath={activePath}
    >

      {loading && (

        <ServicesLoading
          message="Loading SAP services..."
        />

      )}

      {!loading && error && (

        <ServicesError
          error={error}
          refresh={refresh}
        />

      )}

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

      {/* =================================
          SAP MODULES
      ================================= */}

      {!loading &&
        !error &&
        categories.length > 0 &&
        modules.map((module) => {

          const ModuleIcon =
            module.icon;

          const isOpen =

            expandedModule ===
              module.code;

          const isActive =

            activeModule ===
              module.code;

          const panelId =

            `${modulePanelId}-${module.code}`;

          return (
            <div
              key={module.code}
              className="sap-manager-module"
            >

              {/* SAP MODULE BUTTON */}

              <button
                type="button"
                className={`menu-link sap-module-toggle ${
                  isOpen
                    ? "sap-module-open"
                    : ""
                } ${
                  isActive
                    ? "sap-module-active"
                    : ""
                }`}
                aria-expanded={isOpen}
                aria-controls={panelId}
                aria-label={`${module.name} - ${module.description}`}
                title={`${module.name} - ${module.description}`}
                onClick={() =>
                  toggleModule(
                    module.code
                  )
                }
              >

                <ModuleIcon
                  size={16}
                  aria-hidden="true"
                />

                <span>

                  {module.name}

                </span>

                <span className="sap-module-count">

                  {module.services.length}

                </span>

                <ChevronDown
                  size={14}
                  className={`sap-module-chevron ${
                    isOpen
                      ? "rotated"
                      : ""
                  }`}
                  aria-hidden="true"
                />

              </button>

              {/* SAP MODULE SERVICES */}

              <div
                id={panelId}
                className="sap-module-services"
                hidden={!isOpen}
              >

                {module.services.length === 0 && (

                  <div className="sidebar-service-message">

                    <span>

                      No services available

                    </span>

                  </div>

                )}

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

      {/* ADDITIONAL CATALOG SERVICES */}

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
   TEAM MANAGEMENT MENU
   DEPARTMENT MANAGER ONLY
========================================= */

function TeamManagementMenu({
  activePath,
}) {
  return (
    <SidebarDropdown
      label="Team Management"
      icon={Users}
      activePath={activePath}
    >

      <SidebarMenuItems
        items={TEAM_MANAGEMENT_MENU}
        size={16}
      />

    </SidebarDropdown>
  );
}

/* =========================================
   LIVE SLA AND ESCALATION MENUS
   ADMIN / MANAGER ONLY
========================================= */
function SLAOperationsMenu({ user }) {
  if (!canAccessSLAOperations(user)) return null;
  return (
    <>
      <SidebarLink to="/current-sla" icon={Clock}>
        Current SLA
      </SidebarLink>
      <SidebarLink to="/escalation" icon={Siren}>
        Escalation
      </SidebarLink>
    </>
  );
}

/* =========================================
   MAIN SIDEBAR
========================================= */

export default function Sidebar({
  user,
  logout,
  hideAccountMenu = false,
}) {

  const {
    pathname,
    search,
  } = useLocation();

  /* =====================================
     USER ROLES
  ===================================== */

  const role =
    getUserRole(user);

  const isAdmin =

    role === "admin" &&

    user?.is_active !== false;

  const isAgent =

    role === "agent";

  const isManager =

    role === "manager" ||

    role === "ho_admin";

  const canAccessTeamManagement =

    role === "manager" &&

    user?.is_active !== false;

  /* =====================================
     ASSIGNED DEPARTMENT
  ===================================== */

  const departmentCode =
    normalize(
      user?.department_code
    );

  const departmentName =
    normalize(
      user?.department
    );

  const isSAPDepartment = [

    departmentCode,

    departmentName,

    normalize(
      user?.department_name
    ),

  ].some((value) =>

    [
      "SAP",
      "SAP SUPPORT",
      "SAP SERVICES",
    ].includes(value)

  );

  /* =====================================
     SAP MANAGER PERMISSION
  ===================================== */

  const isSAPManager = Boolean(

    isManager &&

    isSAPDepartment &&

    user?.is_active !== false

  );

  /* =====================================
     ASSIGNED SAP MODULE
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

    hideAccountMenu ||

    isManager;

  /* =====================================
     IT ASSETS PERMISSION
  ===================================== */

  const showITAssets =

    !isSAPDepartment &&

    canManageITAssets(user);

  /* =====================================
     LOAD DEPARTMENT SERVICES
  ===================================== */

  const {

    services: categories,

    loading: servicesLoading,

    error: servicesError,

    refresh: refreshServices,

  } = useDepartmentServices(user);

  /* =====================================
     CURRENT ACTIVE ROUTE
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

  const assignment =

    currentParams.get("assignment");

  const currentView =

    currentParams.get("view");

  /* =====================================
     ACTIVE TICKET MENU
  ===================================== */

  const activeTicketPath =

    isTicketPage && !category

      ? assignment ||
        status ||
        "/tickets"

      : null;

  /* =====================================
     ACTIVE DEPARTMENT SERVICES MENU
  ===================================== */

  const activeDepartmentPath =

    isTicketPage &&

    categories.includes(category)

      ? category

      : null;

  /* =====================================
     ACTIVE TEAM MANAGEMENT MENU
  ===================================== */

  const activeTeamManagementPath =

    normalizedPath === "/dashboard" &&

    TEAM_MANAGEMENT_MENU.some(
      (item) =>
        item.view === currentView
    )

      ? currentView

      : null;

  /* =====================================
     ACTIVE ADMIN AGENT PERFORMANCE MENU
  ===================================== */

  const activeAgentPerformancePath =

    AGENT_PERFORMANCE_MENU.some(
      (item) =>
        item.path === normalizedPath
    )

      ? normalizedPath

      : null;

  /* =====================================
     ACTIVE ORGANIZATION MENU
  ===================================== */

  const activeOrganizationPath =

    ORGANIZATION_MENU.some(
      (item) =>
        item.path === normalizedPath
    )

      ? normalizedPath

      : null;

  /* =====================================
     ACTIVE SERVICE MANAGEMENT MENU
  ===================================== */

  const activeServiceManagementPath =

    SERVICE_MANAGEMENT_MENU.some(
      (item) =>
        item.path === normalizedPath
    )

      ? normalizedPath

      : null;

  /* =====================================
     PROFILE PATH
  ===================================== */

  const profilePath =

    isAgent

      ? "/agent/profile"

      : "/profile";

  /* =====================================
     MANAGER TICKET MENU

     Adds Unassigned Tickets only for
     active department managers.
  ===================================== */

  const staffTicketMenu =
    TICKET_MENU.flatMap((item) =>

      item.name === "New Tickets" &&

      role === "manager" &&

      user?.is_active !== false

        ? [

            item,

            {
              name: "Unassigned Tickets",

              icon: UserX,

              path: "/tickets?assignment=unassigned",
            },

          ]

        : [item]
    );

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

      {/* DEPARTMENT AND WORKSPACE LABEL */}
      <div className="department-label">
        {isAdmin
          ? "System Administration"
          : isAgent && isSAPDepartment
            ? assignedSAPModule
              ? `SAP ${assignedSAPModule} Agent`
              : "SAP Agent"
            : isAgent
              ? `${user?.department || "Service Desk"} Agent`
              : user?.department || "Service Desk"}
      </div>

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

            <SidebarMenuItems
              items={TICKET_MENU}
              isAgent={true}
              size={16}
            />

          </SidebarDropdown>

          {/* AGENT-SCOPED ESCALATED TICKETS */}
          {user?.is_active !== false && (
            <SidebarLink
              to="/dashboard?view=escalated"
              icon={Siren}
            >
              Escalated Tickets
            </SidebarLink>
          )}

          {/* TICKET CALENDAR */}

          <SidebarLink
            to="/ticket-calendar"
            icon={CalendarDays}
          >

            Ticket Calendar

          </SidebarLink>

          {/* AGENT DEPARTMENT SERVICES */}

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

          <SidebarMenuItems
            items={REPORT_MENU}
          />

          {user?.is_active !== false && (
            <>
              <SidebarLink to="/agent/sla-alerts" icon={Timer}>
                SLA Alerts
              </SidebarLink>
              <SidebarLink to="/agent/activity-history" icon={History}>
                Activity History
              </SidebarLink>

              <div className="menu-heading">RESOURCES</div>
              <SidebarLink to="/agent/knowledge-base" icon={BookOpen}>Knowledge Base</SidebarLink>
              <SidebarLink to="/agent/resolution-templates" icon={ClipboardList}>Resolution Templates</SidebarLink>
              <SidebarLink to="/agent/announcements" icon={Megaphone}>Announcements</SidebarLink>
            </>
          )}

          {/* IT ASSETS */}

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

          {/* TICKET MANAGEMENT */}

          <SidebarDropdown
            label="Tickets"
            icon={Ticket}
            activePath={activeTicketPath}
          >

            <SidebarMenuItems
              items={staffTicketMenu}
              size={16}
            />

          </SidebarDropdown>

          {/* =================================
              APPROVALS
              MANAGER ONLY
          ================================= */}

          {role === "manager" &&
            user?.is_active !== false && (

              <SidebarLink
                to="/dashboard?view=approvals"
                icon={ClipboardCheck}
              >

                Approvals

              </SidebarLink>

            )}

          {/* TICKET CALENDAR */}

          <SidebarLink
            to="/ticket-calendar"
            icon={CalendarDays}
          >

            Ticket Calendar

          </SidebarLink>

          {/* =================================
              DEPARTMENT SERVICES
          ================================= */}

          {isManager && !isAdmin && (

            isSAPManager ? (

              <SAPManagerServicesMenu
                key={`sap-manager-${user?.id}-${user?.sub_department_id}`}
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

          {canAccessTeamManagement && <div className="menu-heading">TEAM MANAGEMENT</div>}

          {/* =================================
              TEAM MANAGEMENT
              MANAGER ONLY
          ================================= */}

          {canAccessTeamManagement && (

            <TeamManagementMenu
              activePath={
                activeTeamManagementPath
              }
            />

          )}

          {canAccessTeamManagement && <div className="menu-heading">PERFORMANCE</div>}

          {/* =================================
              REPORTS AND ANALYTICS
          ================================= */}

          <SidebarMenuItems
            items={REPORT_MENU}
          />

          {canAccessTeamManagement && (
            <SidebarLink to="/dashboard?view=activity-history" icon={Activity}>
              Activity History
            </SidebarLink>
          )}

          {canAccessTeamManagement && <div className="menu-heading">SLA &amp; ESCALATION</div>}

          <SLAOperationsMenu user={user} />

          {canAccessTeamManagement && (
            <>
              <SidebarLink to="/dashboard?view=escalated" icon={Siren}>Escalated Tickets</SidebarLink>
              {/* <SidebarLink to="/dashboard?view=sla-alerts" icon={Timer}>SLA Alerts</SidebarLink> */}
              <SidebarLink to="/dashboard?view=escalation-history" icon={History}>Escalation History</SidebarLink>
              <div className="menu-heading">RESOURCES</div>
            </>
          )}


          {/* MANAGER RESOURCES */}
          {role === "manager" && user?.is_active !== false && (
            <SidebarDropdown
              label="Resources"
              icon={Library}
              activePath={["/manager/knowledge-base", "/manager/announcements", "/manager/audit-history"].includes(normalizedPath) ? normalizedPath : null}
            >
              <SidebarLink to="/manager/knowledge-base" icon={BookOpen} size={16}>
                Knowledge Base
              </SidebarLink>
              <SidebarLink to="/manager/announcements" icon={Megaphone} size={16}>
                Announcements
              </SidebarLink>
              <SidebarLink to="/manager/audit-history" icon={History} size={16}>
                Audit History
              </SidebarLink>
            </SidebarDropdown>
          )}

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

          {canAccessTeamManagement && (
            <>
              <div className="menu-heading">SUPPORT</div>
              <SidebarLink to="/dashboard?view=help-support" icon={CircleHelp}>
                Help &amp; Support
              </SidebarLink>
            </>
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
                  ADMIN AGENT PERFORMANCE
              ================================= */}

              <SidebarDropdown
                label="Agent Performance"
                icon={TrendingUp}
                activePath={
                  activeAgentPerformancePath
                }
              >

                <SidebarMenuItems
                  items={AGENT_PERFORMANCE_MENU}
                  size={16}
                />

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

                <SidebarMenuItems
                  items={ORGANIZATION_MENU}
                  size={16}
                />

              </SidebarDropdown>

              {/* USER MANAGEMENT */}

              <SidebarLink
                to="/admin/users"
                icon={Users}
              >

                User Management

              </SidebarLink>

              {/* =================================
                  SERVICE MANAGEMENT

                  Service Catalog

                  Ticket Configuration

                  SLA Configuration

                  Escalation Rules

                  Knowledge Base

                  Announcements
              ================================= */}

              <SidebarDropdown
                label="Service Management"
                icon={Settings}
                activePath={
                  activeServiceManagementPath
                }
              >

                <SidebarMenuItems
                  items={SERVICE_MANAGEMENT_MENU}
                  size={16}
                />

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

            <span>
              Logout
            </span>

          </button>

        </>

      )}

    </aside>
  );
}