import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  PanelLeftOpen,
  PanelLeftClose,
  ChevronDown,
  UserRound,
  KeyRound,
  LogOut,
} from "lucide-react";

import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
  useSearchParams,
  useLocation,
} from "react-router-dom";

import api, { errorMessage } from "./api";

import Sidebar from "./components/SideBar";
import StaffNotificationBell from "./components/StaffNotificationBell";

import AgentPerformance from "./pages/AgentPerformance";
import AgentPerformanceReport from "./pages/AgenPerformanceReport";

import EmployeeDashboard, {
  EmployeeSidebar,
  EmployeeNotificationBell,
} from "./pages/EmployeeDashboard";

import EmployeeProfile from "./pages/EmployeeProfile";
import SAPDashboard from "./pages/SAPDashboard";

import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

import Feedback from "./pages/Feedback";
import FeedbackResults from "./pages/FeedbackResults";
import ProfilePage from "./pages/ProfilePage";

import ITDashboard from "./pages/ITDashboard";
import HRDashboard from "./pages/HRDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import AgentDashboard from "./pages/AgentDashboard";

import AgentEscalatedTickets from "./pages/AgentEscalatedTickets";
import AgentSLAAlerts from "./pages/AgentSLAAlerts";
import AgentActivityHistory from "./pages/AgentActivityHistory";
import AgentKnowledgeBase from "./pages/AgentKnowledgeBase";
import ResolutionTemplates from "./pages/ResolutionTemplates";
import AgentAnnouncements from "./pages/AgentAnnouncements";
import ManagerResources from "./pages/ManagerResources";
import AgentProfile from "./pages/AgentProfile";

import CreateTicket from "./pages/CreateTicket";
import Tickets from "./pages/Tickets";
import TicketDetails from "./pages/TicketDetails";
import TicketCalendar from "./pages/TicketCalendar";

import ServiceDeskInsights, {
  SLAOperationsPage,
  canAccessSLAOperations,
} from "./pages/ServiceDeskInsights";

import UserManagement from "./pages/UserManagement";

import AllDepartments from "./pages/AllDepartments";
import SubDepartments from "./pages/SubDepartment";
import SiteManagement from "./pages/SiteManagement";
import RolesPermissions from "./pages/RolesPermission";

import ServiceCatalog from "./pages/service-management/ServiceCatlog";
import TicketConfiguration from "./pages/service-management/TicketConfiguration";
import SLAConfiguration from "./pages/service-management/SLAConfiguration";
import EscalationRules from "./pages/service-management/EscalationRules";
import KnowledgeBase from "./pages/service-management/KnowledgeBase";
import Announcements from "./pages/service-management/Anouncements";

import SelectService from "./pages/SelectService";

import ITAssets, {
  isITSupport,
} from "./pages/ITAssets";

import "./pages/EmployeeNotification.css";
import "./pages/ProfileDropdown.css";

/* =========================================
   SAP WORKSPACE CONFIGURATION
========================================= */

const SAP_MODULE_CODES = [
  "PS",
  "MM",
  "FI",
  "PM",
];

function normalizeSAPValue(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, "");
}

function getAssignedSAPModule(user) {
  const values = [
    user?.sap_module,
    user?.module_code,
    user?.sub_department_code,
    user?.sub_department_name,
    user?.sub_department?.module_code,
    user?.sub_department?.code,
    user?.sub_department?.name,
    typeof user?.sub_department === "string"
      ? user.sub_department
      : "",
  ];

  const names = {
    PS: "PROJECTSYSTEM",
    MM: "MATERIALSMANAGEMENT",
    FI: "FINANCIALACCOUNTING",
    PM: "PLANTMAINTENANCE",
  };

  for (const value of values) {
    const normalized = normalizeSAPValue(value);

    const match = SAP_MODULE_CODES.find(
      (code) =>
        normalized === code ||
        normalized === `SAP${code}` ||
        normalized === names[code]
    );

    if (match) return match;
  }

  return "";
}

/* =========================================
   WORKSPACE VALIDATION
========================================= */

function hasValidWorkspace(user) {
  if (!user || user.is_active === false) {
    return false;
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  const workspace = sessionStorage.getItem(
    "rppl_selected_service"
  );

  const sapModule = sessionStorage.getItem(
    "rppl_selected_sap_module"
  );

  if (role === "admin") {
    return workspace === "ADMIN" && !sapModule;
  }

  if (!["employee", "agent", "manager"].includes(role)) {
    return false;
  }

  const department = String(
    user.department_code ||
    user.department?.code ||
    user.department ||
    ""
  )
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, " ");

  const isSAP = [
    "SAP",
    "SAP SUPPORT",
    "SAP SERVICES",
  ].includes(department);

  if (workspace === "IT") {
    return (
      !sapModule &&
      (
        role === "employee" ||
        ["IT", "IT SUPPORT"].includes(department)
      )
    );
  }

  if (
    workspace !== "SAP" ||
    !SAP_MODULE_CODES.includes(sapModule)
  ) {
    return false;
  }

  if (role === "manager") {
    return isSAP;
  }

  if (role === "agent" && !isSAP) {
    return false;
  }

  return getAssignedSAPModule(user) === sapModule;
}

/* =========================================
   PROTECTED WORKSPACE
========================================= */

function RequireService({ user, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!hasValidWorkspace(user)) {
    return <Navigate to="/select-service" replace />;
  }

  return children;
}

/* =========================================
   COMMON PROFILE DROPDOWN
========================================= */

function EmployeeProfileDropdown({
  user,
  logout,
}) {
  const [open, setOpen] = useState(false);

  const [loggingOut, setLoggingOut] =
    useState(false);

  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);

  const location = useLocation();

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isEmployee = role === "employee";
  const isAdmin = role === "admin";
  const isAgent = role === "agent";

  const isManager =
    role === "manager" ||
    role === "ho_admin";

  const initial =
    String(user?.full_name || "")
      .trim()
      .charAt(0)
      .toUpperCase() || "U";

  const roleLabel = isAdmin
    ? "System Administrator"
    : isManager
      ? "Department Manager"
      : isAgent
        ? "Support Agent"
        : isEmployee
          ? "Employee"
          : user.role;

  const departmentLabel = isAdmin
    ? "All Departments"
    : user.department || roleLabel;

  const profilePath = isEmployee
    ? "/employee/profile"
    : isAgent
      ? "/agent/profile"
      : "/profile";

  /* CLOSE WHEN ROUTE CHANGES */

  useEffect(() => {
    setOpen(false);
  }, [
    location.pathname,
    location.search,
  ]);

  /* CLOSE WHEN CLICKING OUTSIDE */

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  /* DIRECT LOGOUT */

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setOpen(false);

    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div
      className="rppl-profile-wrapper"
      ref={dropdownRef}
    >
      <button
        ref={buttonRef}
        type="button"
        className={`profile rppl-profile-trigger ${
          open ? "is-open" : ""
        }`}
        onClick={() =>
          setOpen((previous) => !previous)
        }
        aria-expanded={open}
        aria-controls="rppl-profile-dropdown"
        aria-label="Open profile options"
        disabled={loggingOut}
      >
        <div className="avatar">
          {initial}
        </div>

        <div className="rppl-profile-trigger-info">
          <strong>{user.full_name}</strong>
          <small>{departmentLabel}</small>
        </div>

        <ChevronDown
          size={17}
          className={`rppl-profile-chevron ${
            open ? "rotated" : ""
          }`}
        />
      </button>

      {open && (
        <section
          id="rppl-profile-dropdown"
          className="rppl-profile-dropdown"
          aria-label="Profile options"
        >
          <div className="rppl-dropdown-header">
            <div className="rppl-dropdown-avatar">
              {initial}
            </div>

            <div className="rppl-dropdown-user-info">
              <h4>{user.full_name}</h4>
              <p>{departmentLabel}</p>
              <small>{user.email}</small>

              <span className="rppl-dropdown-role">
                {roleLabel}
              </span>
            </div>
          </div>

          <div className="rppl-dropdown-menu">

            {/* PROFILE MANAGEMENT */}

            <Link
              to={profilePath}
              className="rppl-dropdown-item"
              onClick={() => setOpen(false)}
            >
              <span className="rppl-dropdown-icon">
                <UserRound size={19} />
              </span>

              <span className="rppl-dropdown-item-text">
                <strong>Profile Management</strong>

                <small>
                  View and update your profile
                </small>
              </span>
            </Link>

            {/* EMPLOYEE CHANGE PASSWORD */}

            {isEmployee && (
              <Link
                to="/employee/password"
                className="rppl-dropdown-item"
                onClick={() => setOpen(false)}
              >
                <span className="rppl-dropdown-icon">
                  <KeyRound size={19} />
                </span>

                <span className="rppl-dropdown-item-text">
                  <strong>Change Password</strong>

                  <small>
                    Manage your account security
                  </small>
                </span>
              </Link>
            )}
          </div>

          {/* LOGOUT */}

          <div className="rppl-dropdown-footer">
            <button
              type="button"
              className="rppl-dropdown-item rppl-dropdown-logout"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <span className="rppl-dropdown-icon">
                <LogOut size={19} />
              </span>

              <span className="rppl-dropdown-item-text">
                <strong>
                  {loggingOut
                    ? "Logging out..."
                    : "Logout"}
                </strong>

                <small>
                  Sign out of your account
                </small>
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/* =========================================
   COMMON ATTACHED APPLICATION LAYOUT

   ADMIN / MANAGER / AGENT / EMPLOYEE
========================================= */

function AppLayout({ user, logout }) {
  const [sidebarOpen, setSidebarOpen] =
    useState(() =>
      typeof window === "undefined"
        ? true
        : window.innerWidth > 768
    );

  const [notifications, setNotifications] =
    useState([]);

  const [notificationTotal, setNotificationTotal] =
    useState(0);

  const [notificationLoading, setNotificationLoading] =
    useState(true);

  const [notificationError, setNotificationError] =
    useState("");

  const [notificationRevision, setNotificationRevision] =
    useState(0);

  const pageContentRef = useRef(null);
  const location = useLocation();

  /* USER ROLES */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isEmployee = role === "employee";
  const isAdmin = role === "admin";
  const isAgent = role === "agent";

  const isManager =
    role === "manager" ||
    role === "ho_admin";

  const showStaffNotifications =
    isAdmin || isAgent || isManager;

  /* SIDEBAR TOGGLE */

  function toggleSidebar() {
    setSidebarOpen(
      (previous) => !previous
    );
  }

  /* RESET PAGE SCROLL WHEN NAVIGATING */

  useEffect(() => {
    if (pageContentRef.current) {
      pageContentRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  /* REFRESH EMPLOYEE NOTIFICATIONS */

  function reloadNotifications() {
    setNotificationRevision(
      (previous) => previous + 1
    );
  }

  /* CLEAR NOTIFICATIONS */

  function handleNotificationsCleared() {
    setNotifications([]);
    setNotificationTotal(0);
    setNotificationError("");
  }

  /* LOAD EMPLOYEE NOTIFICATIONS */

  useEffect(() => {
    if (!isEmployee || !user?.id) {
      setNotifications([]);
      setNotificationTotal(0);
      setNotificationLoading(false);
      setNotificationError("");
      return;
    }

    const controller = new AbortController();

    async function loadNotifications() {
      setNotificationLoading(true);
      setNotificationError("");

      try {
        const { data } = await api.get(
          "/notifications",
          {
            params: {
              page: 1,
              limit: 100,
            },
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) {
          return;
        }

        const items = Array.isArray(data?.items)
          ? data.items
          : [];

        const uniqueItems = Array.from(
          new Map(
            items.map((item) => [item.id, item])
          ).values()
        );

        setNotifications(uniqueItems);

        setNotificationTotal(
          Number.isFinite(data?.total)
            ? data.total
            : uniqueItems.length
        );

      } catch (error) {
        if (
          controller.signal.aborted ||
          error.code === "ERR_CANCELED"
        ) {
          return;
        }

        setNotificationError(
          errorMessage(error)
        );

        console.error(
          "Notification loading failed:",
          error
        );

      } finally {
        if (!controller.signal.aborted) {
          setNotificationLoading(false);
        }
      }
    }

    setNotificationLoading(true);

    const timer = setTimeout(
      loadNotifications,
      0
    );

    return () => {
      clearTimeout(timer);
      controller.abort();
    };

  }, [
    user?.id,
    isEmployee,
    notificationRevision,
  ]);

  /* =====================================
     ATTACHED APPLICATION SHELL
  ===================================== */

  return (
    <div
      className={`app-layout rppl-attached-layout ${
        sidebarOpen
          ? "sidebar-open"
          : "sidebar-closed"
      }`}
    >

      {/* =================================
          SIDEBAR

          Existing menus remain unchanged.
      ================================= */}

      {isEmployee ? (
        <EmployeeSidebar
          user={user}
          logout={logout}
        />
      ) : (
        <Sidebar
          user={user}
          logout={logout}
          hideAccountMenu={true}
        />
      )}

      {/* =================================
          MAIN WORKSPACE
      ================================= */}

      <main className="main-content">

        {/* =================================
            STATIONARY TOP BAR
        ================================= */}

        <header className="topbar employee-global-topbar">

          <div className="topbar-left">

            {/* EXISTING SIDEBAR TOGGLE POSITION */}

            <button
              type="button"
              className="sidebar-toggle-button"
              onClick={toggleSidebar}
              aria-expanded={sidebarOpen}
              aria-label={
                sidebarOpen
                  ? "Close sidebar"
                  : "Open sidebar"
              }
              title={
                sidebarOpen
                  ? "Close sidebar"
                  : "Open sidebar"
              }
            >
              {sidebarOpen ? (
                <PanelLeftClose size={22} />
              ) : (
                <PanelLeftOpen size={22} />
              )}
            </button>

            {/* APPLICATION TITLE */}

            <div className="topbar-title">
              <h2>RPPL Service Desk</h2>

              <small>
                Enterprise Ticket Management
              </small>
            </div>
          </div>

          {/* TOPBAR RIGHT */}

          <div className="rppl-topbar-right">

            {/* EMPLOYEE NOTIFICATION BELL */}

            {isEmployee && (
              <EmployeeNotificationBell
                key={`employee-notifications-${user.id}`}
                items={notifications}
                total={notificationTotal}
                reload={reloadNotifications}
                onCleared={handleNotificationsCleared}
                loading={notificationLoading}
                loadError={notificationError}
              />
            )}

            {/* STAFF NOTIFICATION BELL */}

            {showStaffNotifications && (
              <StaffNotificationBell
                key={`staff-notifications-${user.id}`}
                user={user}
              />
            )}

            {/* COMMON PROFILE DROPDOWN */}

            <EmployeeProfileDropdown
              key={`profile-${user.id}`}
              user={user}
              logout={logout}
            />

          </div>
        </header>

        {/* =================================
            INDEPENDENT SCROLLABLE CONTENT

            Only dashboard pages scroll.
            Topbar stays stationary.
        ================================= */}

        <div
          ref={pageContentRef}
          className="rppl-page-content"
        >
          <Outlet />
        </div>

      </main>
    </div>
  );
}

/* =========================================
   IT ASSETS ROUTE PERMISSIONS
========================================= */

function ITAssetsRoute({ user }) {
  const [searchParams] = useSearchParams();

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isAdmin = role === "admin";
  const isManager = role === "manager";
  const isAgent = role === "agent";

  if (!user || user.is_active === false) {
    return <Navigate to="/dashboard" replace />;
  }

  if (
    isAdmin ||
    (isManager && isITSupport(user))
  ) {
    if (searchParams.get("view") !== "register") {
      return (
        <Navigate
          to="/it-assets?view=register"
          replace
        />
      );
    }

    return <ITAssets readOnly={true} />;
  }

  if (isAgent && isITSupport(user)) {
    return <ITAssets readOnly={false} />;
  }

  return <Navigate to="/dashboard" replace />;
}

/* =========================================
   STAFF DASHBOARD
========================================= */

function StaffDashboard({ user }) {
  const [searchParams] = useSearchParams();

  const dashboardView =
    searchParams.get("view");

  /* AGENT ESCALATED TICKETS */

  if (
    dashboardView === "escalated" &&
    user?.is_active !== false &&
    String(user?.role || "")
      .trim()
      .toLowerCase() === "agent"
  ) {
    return (
      <AgentEscalatedTickets
        key={user.id}
        user={user}
      />
    );
  }

  /* SLA PERMISSION */

  if (
    ["sla-alerts", "escalated"].includes(
      dashboardView
    ) &&
    user &&
    !canAccessSLAOperations(user)
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  const department = String(
    user.department_code ||
    user.department ||
    ""
  )
    .trim()
    .toUpperCase();

  /* ADMIN DASHBOARD */

  if (role === "admin") {
    return <AdminDashboard user={user} />;
  }

  /* AGENT DASHBOARD */

  if (role === "agent") {
    return <AgentDashboard user={user} />;
  }

  /* DEPARTMENT MANAGER DASHBOARD */

  if (role === "manager") {
    if (
      department === "IT" ||
      department === "IT SUPPORT"
    ) {
      return <ITDashboard user={user} />;
    }

    if (department === "SAP") {
      return <SAPDashboard user={user} />;
    }

    if (
      department === "HR" ||
      department === "HUMAN RESOURCES"
    ) {
      return <HRDashboard user={user} />;
    }
  }

  return <p>Department is not configured.</p>;
}

/* =========================================
   MAIN APPLICATION
========================================= */

export default function App() {
  const navigate = useNavigate();

  useLocation();

  const [user, setUser] = useState(null);

  const [loading, setLoading] =
    useState(true);

  /* LOAD AUTHENTICATED USER */

  useEffect(() => {
    if (!sessionStorage.getItem("token")) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadUser() {
      try {
        const { data } = await api.get(
          "/auth/me",
          {
            signal: controller.signal,
          }
        );

        if (!controller.signal.aborted) {
          setUser(data);
        }

      } catch {
        if (!controller.signal.aborted) {
          sessionStorage.clear();
          setUser(null);
        }

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => controller.abort();
  }, []);

  /* END SESSION */

  function endSession() {
    sessionStorage.clear();

    setUser(null);

    navigate("/login", {
      replace: true,
    });
  }

  /* DIRECT LOGOUT */

  async function logout() {
    try {
      await api.post(
        "/auth/logout",
        null,
        {
          timeout: 5000,
        }
      );

    } catch (error) {
      console.error(
        "Logout failed:",
        error
      );

    } finally {
      endSession();
    }
  }

  /* APPLICATION LOADING */

  if (loading) {
    return (
      <div className="loading">
        Loading...
      </div>
    );
  }

  /* USER ROLES */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isEmployee = role === "employee";

  const isAdmin =
    role === "admin" &&
    user?.is_active !== false;

  const isAgent = role === "agent";

  const homePath = user
    ? hasValidWorkspace(user)
      ? "/dashboard"
      : "/select-service"
    : "/login";

  function handleLogin(authenticatedUser) {
    setUser(authenticatedUser);
  }

  /* EMPLOYEE WORKSPACE */

  const employeePage = isEmployee ? (
    <EmployeeDashboard
      key={user.id}
      user={user}
      onUserChange={setUser}
      onPasswordChanged={endSession}
    />
  ) : null;

  /* =====================================
     APPLICATION ROUTES
  ===================================== */

  return (
    <Routes>

      {/* PUBLIC ROUTES */}

      <Route
        path="/login"
        element={
          user ? (
            <Navigate
              to={homePath}
              replace
            />
          ) : (
            <Login onLogin={handleLogin} />
          )
        }
      />

      <Route
        path="/forgot-password"
        element={<ForgotPassword />}
      />

      <Route
        path="/reset-password"
        element={<ResetPassword />}
      />

      <Route
        path="/feedback"
        element={<Feedback />}
      />

      {/* WORKSPACE SELECTION */}

      <Route
        path="/select-service"
        element={
          user ? (
            <SelectService
              user={user}
              onLogout={logout}
              validSelection={hasValidWorkspace(user)}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      {/* AUTHENTICATED APPLICATION LAYOUT */}

      {user && (
        <Route
          element={
            <RequireService user={user}>
              <AppLayout
                key={user.id}
                user={user}
                logout={logout}
              />
            </RequireService>
          }
        >

          {/* COMMON DASHBOARD */}

          <Route
            path="/dashboard"
            element={
              isEmployee
                ? employeePage
                : <StaffDashboard user={user} />
            }
          />

          {/* COMMON PROFILE */}

          <Route
            path="/profile"
            element={
              <ProfilePage
                user={user}
                onUserUpdate={setUser}
              />
            }
          />

          {/* IT ASSETS */}

          <Route
            path="/it-assets"
            element={
              <ITAssetsRoute user={user} />
            }
          />

          {/* CREATE TICKET */}

          <Route
            path="/tickets/create"
            element={
              isEmployee ? (
                <CreateTicket user={user} />
              ) : (
                <Navigate
                  to="/dashboard"
                  replace
                />
              )
            }
          />

          {/* =================================
              EMPLOYEE ROUTES
          ================================= */}

          {isEmployee && (
            <>
              <Route
                path="/employee/profile"
                element={
                  <EmployeeProfile
                    key={user.id}
                    user={user}
                    onUserChange={setUser}
                  />
                }
              />

              <Route
                path="/employee/calendar"
                element={<TicketCalendar employee />}
              />

              <Route
                path="/employee/:view"
                element={employeePage}
              />
            </>
          )}

          {/* =================================
              AGENT ROUTES
          ================================= */}

          {isAgent && (
            <>
              <Route
                path="/agent/sla-alerts"
                element={
                  <AgentSLAAlerts
                    key={user.id}
                    user={user}
                  />
                }
              />

              <Route
                path="/agent/activity-history"
                element={
                  <AgentActivityHistory
                    key={user.id}
                    user={user}
                  />
                }
              />

              <Route
                path="/agent/knowledge-base"
                element={
                  <AgentKnowledgeBase
                    key={user.id}
                    user={user}
                  />
                }
              />

              <Route
                path="/agent/resolution-templates"
                element={
                  <ResolutionTemplates
                    key={user.id}
                    user={user}
                  />
                }
              />

              <Route
                path="/agent/announcements"
                element={
                  <AgentAnnouncements
                    key={user.id}
                    user={user}
                  />
                }
              />

              <Route
                path="/tickets"
                element={<Tickets user={user} />}
              />

              <Route
                path="/tickets/:id"
                element={
                  <TicketDetails user={user} />
                }
              />

              <Route
                path="/ticket-calendar"
                element={<TicketCalendar />}
              />

              <Route
                path="/reports"
                element={
                  <ServiceDeskInsights
                    key="agent-reports"
                    view="reports"
                  />
                }
              />

              <Route
                path="/analytics"
                element={
                  <ServiceDeskInsights
                    key="agent-analytics"
                    view="analytics"
                  />
                }
              />

              <Route
                path="/sla-measurement"
                element={
                  <ServiceDeskInsights
                    key="agent-sla"
                    view="sla-measurement"
                    user={user}
                  />
                }
              />

              <Route
                path="/feedback-results"
                element={<FeedbackResults />}
              />

              <Route
                path="/agent/profile"
                element={
                  <AgentProfile
                    user={user}
                    onUserUpdate={setUser}
                  />
                }
              />
            </>
          )}

          {/* =================================
              ADMIN AND MANAGER ROUTES
          ================================= */}

          {!isEmployee && !isAgent && (
            <>
              <Route
                path="/tickets"
                element={<Tickets user={user} />}
              />

              <Route
                path="/tickets/:id"
                element={<TicketDetails user={user} />}
              />

              <Route
                path="/ticket-calendar"
                element={<TicketCalendar />}
              />

              <Route
                path="/reports"
                element={
                  <ServiceDeskInsights
                    key="reports"
                    view="reports"
                  />
                }
              />

              <Route
                path="/analytics"
                element={
                  <ServiceDeskInsights
                    key="analytics"
                    view="analytics"
                  />
                }
              />

              <Route
                path="/sla-measurement"
                element={
                  <ServiceDeskInsights
                    key="sla"
                    view="sla-measurement"
                    user={user}
                  />
                }
              />

              <Route
                path="/feedback-results"
                element={<FeedbackResults />}
              />
            </>
          )}

          {/* =================================
              MANAGER RESOURCES
          ================================= */}

          {role === "manager" &&
            user?.is_active !== false && (
              <>
                <Route
                  path="/manager/knowledge-base"
                  element={
                    <ManagerResources
                      key={`kb-${user.id}`}
                      mode="knowledge-base"
                    />
                  }
                />

                <Route
                  path="/manager/announcements"
                  element={
                    <ManagerResources
                      key={`ann-${user.id}`}
                      mode="announcements"
                    />
                  }
                />

                <Route
                  path="/manager/audit-history"
                  element={
                    <ManagerResources
                      key={`audit-${user.id}`}
                      mode="audit-history"
                    />
                  }
                />
              </>
            )}

          {/* =================================
              CURRENT SLA
          ================================= */}

          <Route
            path="/current-sla"
            element={
              canAccessSLAOperations(user) ? (
                <SLAOperationsPage
                  key="current-sla"
                  user={user}
                  mode="current-sla"
                />
              ) : (
                <Navigate
                  to="/dashboard"
                  replace
                />
              )
            }
          />

          {/* =================================
              ESCALATION
          ================================= */}

          <Route
            path="/escalation"
            element={
              canAccessSLAOperations(user) ? (
                <SLAOperationsPage
                  key="escalation"
                  user={user}
                  mode="escalation"
                />
              ) : (
                <Navigate
                  to="/dashboard"
                  replace
                />
              )
            }
          />

          {/* =================================
              ADMIN ONLY ROUTES
          ================================= */}

          {isAdmin && (
            <>
              <Route
                path="/admin/agent-performance"
                element={<AgentPerformance />}
              />

              <Route
                path="/admin/agent-performance-report"
                element={<AgentPerformanceReport />}
              />

              <Route
                path="/admin/departments"
                element={<AllDepartments />}
              />

              <Route
                path="/admin/sub-departments"
                element={<SubDepartments />}
              />

              <Route
                path="/admin/site-management"
                element={<SiteManagement />}
              />

              <Route
                path="/admin/roles-permissions"
                element={<RolesPermissions />}
              />

              <Route
                path="/admin/users"
                element={<UserManagement />}
              />

              <Route
                path="/admin/service-catalog"
                element={<ServiceCatalog />}
              />

              <Route
                path="/admin/ticket-configuration"
                element={<TicketConfiguration />}
              />

              <Route
                path="/admin/sla-configuration"
                element={<SLAConfiguration />}
              />

              <Route
                path="/admin/escalation-rules"
                element={<EscalationRules />}
              />

              <Route
                path="/admin/knowledge-base"
                element={<KnowledgeBase />}
              />

              <Route
                path="/admin/resolution-templates"
                element={
                  <ResolutionTemplates
                    key={user.id}
                    user={user}
                    admin
                  />
                }
              />

              <Route
                path="/admin/announcements"
                element={<Announcements />}
              />
            </>
          )}
        </Route>
      )}

      {/* FALLBACK ROUTE */}

      <Route
        path="*"
        element={
          <Navigate
            to={homePath}
            replace
          />
        }
      />

    </Routes>
  );
}