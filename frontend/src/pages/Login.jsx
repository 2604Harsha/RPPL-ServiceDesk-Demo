import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Eye,
  EyeOff,
  ListChecks,
  LockKeyhole,
  Mail,
  CheckCircle2,
  AlertCircle,
  Monitor,
  Users,
  Package,
  Database,
  ArrowLeft,
  ArrowRight,
  FolderTree,
  Wallet,
  Wrench,
  Layers,
  ShieldCheck,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "../style.css";
import "../styles/index.css";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

/* =========================================
   SAP MODULES
========================================= */

const SAP_MODULES = [
  {
    code: "PS",
    name: "Project System",
    icon: FolderTree,
  },
  {
    code: "MM",
    name: "Materials Management",
    icon: Package,
  },
  {
    code: "FI",
    name: "Financial Accounting",
    icon: Wallet,
  },
  {
    code: "PM",
    name: "Plant Maintenance",
    icon: Wrench,
  },
];

/* =========================================
   LOGIN COMPONENT
========================================= */

function getAssignedSAPModule(user) {
  const normalize = (value) => String(value || "")
    .trim().toUpperCase().replace(/[-_\s]+/g, "");

  const values = [
    user?.sap_module,
    user?.module_code,
    user?.sub_department_code,
    user?.sub_department_name,
    user?.sub_department?.module_code,
    user?.sub_department?.code,
    user?.sub_department?.name,
    typeof user?.sub_department === "string" ? user.sub_department : "",
  ];

  const matches = new Set();
  for (const value of values) {
    const normalized = normalize(value);
    const module = SAP_MODULES.find((item) =>
      normalized === item.code ||
      normalized === `SAP${item.code}` ||
      normalized === normalize(item.name)
    );
    if (module) matches.add(module.code);
  }
  return matches.size === 1 ? [...matches][0] : "";
}

export default function Login({ onLogin }) {
  const navigate = useNavigate();

  /* =====================================
     WORKSPACE STATES
  ===================================== */

  const [workspace, setWorkspace] = useState("");
  const [sapModule, setSapModule] = useState("");

  /* =====================================
     AUTHENTICATION STATES
  ===================================== */

  const [activeTab, setActiveTab] = useState("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [forgotUsername, setForgotUsername] =
    useState("");

  const [show, setShow] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [loading, setLoading] = useState(false);

  /* =====================================
     SELECTED SAP MODULE
  ===================================== */

  const selectedSAPModule = SAP_MODULES.find(
    (item) => item.code === sapModule
  );

  const canShowLogin =
    workspace === "ADMIN" ||
    workspace === "IT" ||
    (
      workspace === "SAP" &&
      Boolean(selectedSAPModule)
    );

  /* =====================================
     RESET AUTHENTICATION FORM
  ===================================== */

  function resetAuthForm() {
    setActiveTab("login");
    setPassword("");
    setForgotUsername("");
    setError("");
    setMessage("");
    setShow(false);
  }

  /* =====================================
     SELECT WORKSPACE
  ===================================== */

  function selectWorkspace(service) {
    if (loading) return;

    if (!["IT", "SAP", "ADMIN"].includes(service)) {
      return;
    }

    setWorkspace(service);
    setSapModule("");

    resetAuthForm();

    sessionStorage.setItem(
      "rppl_selected_service",
      service
    );

    sessionStorage.removeItem(
      "rppl_selected_sap_module"
    );
  }

  /* =====================================
     SELECT SAP MODULE
  ===================================== */

  function selectSAPModule(moduleCode) {
    if (loading) return;

    if (
      !SAP_MODULES.some(
        (item) => item.code === moduleCode
      )
    ) {
      return;
    }

    setSapModule(moduleCode);

    resetAuthForm();

    sessionStorage.setItem(
      "rppl_selected_service",
      "SAP"
    );

    sessionStorage.setItem(
      "rppl_selected_sap_module",
      moduleCode
    );
  }

  /* =====================================
     CHANGE WORKSPACE
  ===================================== */

  function changeWorkspace() {
    if (loading) return;

    setWorkspace("");
    setSapModule("");

    resetAuthForm();

    sessionStorage.removeItem(
      "rppl_selected_service"
    );

    sessionStorage.removeItem(
      "rppl_selected_sap_module"
    );
  }

  /* =====================================
     CHANGE SAP MODULE
  ===================================== */

  function changeSAPModule() {
    if (loading) return;

    setSapModule("");

    resetAuthForm();

    sessionStorage.removeItem(
      "rppl_selected_sap_module"
    );
  }

  /* =====================================
     SWITCH AUTHENTICATION TABS
  ===================================== */

  function switchTab(tab) {
    if (loading) return;

    setActiveTab(tab);
    setError("");
    setMessage("");
    setPassword("");
    setShow(false);
  }

  /* =====================================
     LOGIN SUBMISSION
  ===================================== */

  /* =====================================
   LOGIN SUBMISSION
===================================== */

async function submit(event) {
  event.preventDefault();

  if (loading) return;

  /* VALIDATE WORKSPACE */

  if (!canShowLogin) {
    setError(
      "Please select your ticket workspace."
    );

    return;
  }

  /* VALIDATE SAP MODULE */

  if (workspace === "SAP" && !sapModule) {
    setError(
      "Please select your SAP module."
    );

    return;
  }

  /* VALIDATE CREDENTIALS */

  if (!username.trim() || !password) {
    setError(
      "Please enter your employee ID or email and password."
    );

    return;
  }

  setError("");
  setMessage("");
  setLoading(true);

  /* REMOVE PREVIOUS TOKEN */

  sessionStorage.removeItem("token");
  sessionStorage.removeItem("rppl_selected_service");
  sessionStorage.removeItem("rppl_selected_sap_module");

  try {

    /* SEND LOGIN REQUEST */

    const res = await api.post(
      "/auth/login",
      {
        username: username.trim(),

        password,

        workspace,

        sap_module:
          workspace === "SAP"
            ? sapModule
            : null,
      }
    );

    /* VALIDATE RESPONSE */

    if (
      !res.data?.access_token ||
      !res.data?.user
    ) {
      throw new Error(
        "Invalid authentication response."
      );
    }

    // Defense in depth: backend must enforce these rules before issuing a token.
    const role = String(res.data.user.role || "").trim().toLowerCase();
    if (workspace === "ADMIN" && role !== "admin") {
      throw new Error("Access denied. Only administrators are authorized to use Admin Login.");
    }
    if (workspace !== "ADMIN" && role === "admin") {
      throw new Error("Please sign in through Admin Login.");
    }
    if (res.data.workspace !== workspace) {
      throw new Error("The server did not authorize the selected workspace.");
    }
    if (workspace === "SAP" && res.data.sap_module !== sapModule) {
      throw new Error("The server did not authorize the selected SAP module.");
    }

    // Verify the account assignment independently of the requested module.
    if (res.data.user.is_active === false) {
      throw new Error("Your account is inactive. Contact the administrator.");
    }

    const departmentCode = String(res.data.user.department_code || "")
      .trim().toUpperCase();
    const isSAPManager = role === "manager" &&
      departmentCode === "SAP" &&
      res.data.user.department_active === true;

    if (workspace === "SAP" && role === "manager" && !isSAPManager) {
      throw new Error("Only active SAP Department Managers can access SAP as a manager.");
    }

    if (workspace === "IT" && isSAPManager) {
      throw new Error("Please sign in through SAP Tickets.");
    }

    if (workspace === "SAP" && !isSAPManager) {
      const assignedModule = getAssignedSAPModule(res.data.user);

      if (!assignedModule) {
        throw new Error("Your SAP module assignment could not be verified. Contact the administrator.");
      }

      if (assignedModule !== sapModule) {
        throw new Error(`Access denied. Your account is not authorized to access SAP ${sapModule}.`);
      }
    }

    /* SAVE AUTHORIZED WORKSPACE */

    sessionStorage.setItem(
      "rppl_selected_service",
      res.data.workspace
    );

    /* SAVE AUTHORIZED SAP MODULE */

    if (
      res.data.workspace === "SAP" &&
      res.data.sap_module
    ) {

      sessionStorage.setItem(
        "rppl_selected_sap_module",
        res.data.sap_module
      );

    } else {

      sessionStorage.removeItem(
        "rppl_selected_sap_module"
      );

    }

    /* SAVE ACCESS TOKEN */

    sessionStorage.setItem(
      "token",
      res.data.access_token
    );

    /* UPDATE LOGGED-IN USER */

    onLogin(res.data.user);

    /* REDIRECT TO DASHBOARD */

    navigate("/dashboard", {
      replace: true,
    });

  } catch (err) {

    sessionStorage.removeItem("token");
  sessionStorage.removeItem("rppl_selected_service");
  sessionStorage.removeItem("rppl_selected_sap_module");

    /* WORKSPACE ACCESS DENIED */

    if (err.response?.status === 403) {

      setError(
        err.response?.data?.detail ||
        "Your account is not authorized to access this workspace."
      );

    }

    /* INVALID CREDENTIALS */

    else if (err.response?.status === 401) {

      setError(
        "Invalid employee ID, email or password."
      );

    }

    /* OTHER ERRORS */

    else {

      setError(err.response ? errorMessage(err) : (err.message || "Sign in failed."));

    }

  } finally {

    setLoading(false);

  }
}

  /* =====================================
     FORGOT PASSWORD
  ===================================== */

  async function forgotSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setMessage("");
    setLoading(true);

    try {
      const res = await api.post(
        "/auth/forgot-password",
        {
          username: forgotUsername.trim(),
        }
      );

      setMessage(
        res.data.message ||
        "Password reset link requested successfully."
      );

    } catch (err) {
      setError(errorMessage(err));

    } finally {
      setLoading(false);
    }
  }

  /* =====================================
     MAIN LOGIN PAGE
  ===================================== */

  return (
    <main className="rppl-login">

      {/* =================================
          LEFT SIDE INTRODUCTION
      ================================= */}

      <section
        className="rppl-intro"
        aria-labelledby="portal-title"
      >
        <div className="rppl-intro-inner">

          <img
            className="rppl-company-logo"
            src={rithwikLogo}
            alt="Rithwik Projects"
          />

          <h1 id="portal-title">
            RPPL Service Desk
          </h1>

          <p className="rppl-intro-copy">
            A centralized enterprise service
            management platform connecting employees
            across corporate offices and project
            sites. Access IT support, SAP services,
            HR support, and IT asset management
            through a unified digital platform.
          </p>

          <div className="rppl-benefits">

            {/* IT SUPPORT */}

            <div className="rppl-benefit">

              <Monitor
                size={22}
                aria-hidden="true"
              />

              <div>
                <h2>IT Support Services</h2>

                <p>
                  Get assistance with hardware,
                  software, network connectivity,
                  email services, system access,
                  and technical issues.
                </p>
              </div>

            </div>

            {/* SAP SUPPORT */}

            <div className="rppl-benefit">

              <Database
                size={22}
                aria-hidden="true"
              />

              <div>
                <h2>SAP Support Services</h2>

                <p>
                  Raise functional and technical
                  support requests for SAP PS,
                  MM, FI, PM, CO, SD, HCM,
                  ABAP, and BASIS.
                </p>
              </div>

            </div>

            {/* HR SUPPORT */}

            <div className="rppl-benefit">

              <Users
                size={22}
                aria-hidden="true"
              />

              <div>
                <h2>HR Support Services</h2>

                <p>
                  Access employee support for
                  attendance, leave requests,
                  payroll, payslips, onboarding,
                  and HR-related queries.
                </p>
              </div>

            </div>

            {/* IT ASSET MANAGEMENT */}

            <div className="rppl-benefit">

              <Package
                size={22}
                aria-hidden="true"
              />

              <div>
                <h2>IT Asset Management</h2>

                <p>
                  Manage and monitor IT assets,
                  equipment allocation, employee
                  asset records, and site-wise
                  inventory.
                </p>
              </div>

            </div>

            {/* TICKET MANAGEMENT */}

            <div className="rppl-benefit">

              <ListChecks
                size={22}
                aria-hidden="true"
              />

              <div>
                <h2>
                  Ticket Management & Tracking
                </h2>

                <p>
                  Raise service requests, track
                  ticket progress, receive status
                  updates, and share feedback
                  after issue resolution.
                </p>
              </div>

            </div>

          </div>

        </div>
      </section>

      {/* =================================
          RIGHT SIDE AUTHENTICATION
      ================================= */}

      <section
        className="rppl-signin"
        aria-labelledby="signin-title"
      >

        <div
          className={`rppl-login-card ${
            workspace === "SAP" && !sapModule
              ? "rppl-sap-selection-card"
              : ""
          }`}
        >

          {/* =============================
              STEP 1 — SELECT WORKSPACE
          ============================= */}

          {!workspace && (

            <div className="rppl-workspace-picker">

              <div className="rppl-step-indicator">
                STEP 1 — SELECT WORKSPACE
              </div>

              {/* UPDATED WORKSPACE HEADING */}

              <div className="rppl-auth-heading">

                <div className="rppl-lock-icon">

                  <Layers
                    size={22}
                    aria-hidden="true"
                  />

                </div>

                <h2 id="signin-title">
                  Select Ticket Workspace
                </h2>

              </div>

              <p>
                Choose your service desk
                before signing in.
              </p>

              {/* IT TICKETS */}

              <button
                type="button"
                className="rppl-workspace-option"
                onClick={() =>
                  selectWorkspace("IT")
                }
              >

                <div className="rppl-workspace-icon">
                  <Monitor size={27} />
                </div>

                <span>

                  <strong>IT Tickets</strong>

                  <small>
                    Hardware, software, network,
                    email, and IT support.
                  </small>

                </span>

                <ArrowRight size={19} />

              </button>

              {/* SAP TICKETS */}

              <button
                type="button"
                className="rppl-workspace-option"
                onClick={() =>
                  selectWorkspace("SAP")
                }
              >

                <div className="rppl-workspace-icon">
                  <Database size={27} />
                </div>

                <span>

                  <strong>SAP Tickets</strong>

                  <small>
                    SAP functional and
                    technical support.
                  </small>

                </span>

                <ArrowRight size={19} />

              </button>

              {/* ADMIN LOGIN */}
              <button
                type="button"
                className="rppl-workspace-option"
                onClick={() => selectWorkspace("ADMIN")}
              >
                <div className="rppl-workspace-icon">
                  <ShieldCheck size={27} />
                </div>
                <span>
                  <strong>Admin Login</strong>
                  <small>System administration. Authorized administrators only.</small>
                </span>
                <ArrowRight size={19} />
              </button>

            </div>

          )}

          {/* =============================
              STEP 2 — SAP MODULE SELECTION
          ============================= */}

          {workspace === "SAP" &&
            !sapModule && (

            <div className="rppl-sap-picker">

              <button
                type="button"
                className="rppl-sap-back"
                onClick={changeWorkspace}
              >

                <ArrowLeft size={17} />

                Back to Workspaces

              </button>

              <div className="rppl-step-indicator">
                STEP 2 — SELECT SAP MODULE
              </div>

              {/* UPDATED SAP HEADING */}

              <div className="rppl-auth-heading">

                <div className="rppl-lock-icon">

                  <Database
                    size={22}
                    aria-hidden="true"
                  />

                </div>

                <h2 id="signin-title">
                  Select SAP Module
                </h2>

              </div>

              <p>
                Choose the SAP module
                to continue to login.
              </p>

              <div className="rppl-sap-grid">

                {SAP_MODULES.map((item) => {

                  const Icon = item.icon;

                  return (

                    <button
                      key={item.code}
                      type="button"
                      className="rppl-sap-option"
                      onClick={() =>
                        selectSAPModule(item.code)
                      }
                    >

                      <div className="rppl-sap-module-icon">
                        <Icon size={22} />
                      </div>

                      <strong>
                        {item.code === "OTHER"
                          ? "Other SAP"
                          : `SAP ${item.code}`}
                      </strong>

                      <small>
                        {item.name}
                      </small>

                    </button>

                  );
                })}

              </div>

            </div>

          )}

          {/* =============================
              LOGIN / FORGOT PASSWORD
          ============================= */}

          {canShowLogin && (

            <>

              {/* SELECTED WORKSPACE */}

              <div className="rppl-workspace-current">

                <div className="rppl-current-service">

                  {workspace === "ADMIN" ? (
                    <ShieldCheck size={19} />
                  ) : workspace === "SAP" ? (
                    <Database size={19} />
                  ) : (
                    <Monitor size={19} />
                  )}

                  <div>

                    <strong>
                      {workspace === "SAP"
                        ? sapModule === "OTHER"
                          ? "Other SAP Service Desk"
                          : `SAP ${sapModule} Service Desk`
                        : workspace === "ADMIN" ? "Admin Portal" : "IT Service Desk"}
                    </strong>

                    <small>
                      {workspace === "SAP"
                        ? selectedSAPModule?.name
                        : workspace === "ADMIN" ? "Administrators only" : "IT Support Services"}
                    </small>

                  </div>

                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={
                    workspace === "SAP"
                      ? changeSAPModule
                      : changeWorkspace
                  }
                >

                  <ArrowLeft size={15} />

                  {workspace === "SAP"
                    ? "Change Module"
                    : "Change Workspace"}

                </button>

              </div>

              {/* SEPARATE STEP INDICATOR */}

              <div className="rppl-step-indicator">

                {workspace === "SAP"
                  ? "STEP 3 — SIGN IN"
                  : "STEP 2 — SIGN IN"}

              </div>

              {/* LOGIN / FORGOT PASSWORD TABS */}

              <div className="rppl-auth-tabs">

                <button
                  type="button"
                  className={`rppl-auth-tab ${
                    activeTab === "login"
                      ? "active"
                      : ""
                  }`}
                  aria-pressed={
                    activeTab === "login"
                  }
                  onClick={() =>
                    switchTab("login")
                  }
                  disabled={loading}
                >
                  Login
                </button>

                <span
                  className="rppl-tab-divider"
                  aria-hidden="true"
                >
                  |
                </span>

                <button
                  type="button"
                  className={`rppl-auth-tab ${
                    activeTab === "forgot"
                      ? "active"
                      : ""
                  }`}
                  aria-pressed={
                    activeTab === "forgot"
                  }
                  onClick={() =>
                    switchTab("forgot")
                  }
                  disabled={loading}
                >
                  Forgot Password
                </button>

              </div>

              {/* =========================
                  LOGIN FORM
              ========================= */}

              {activeTab === "login" && (

                <div
                  className="rppl-auth-content"
                  key="login"
                >

                  {/* UPDATED LOCK ICON ALIGNMENT */}

                  <div className="rppl-auth-heading">

                    <div className="rppl-lock-icon">

                      <LockKeyhole
                        size={22}
                        aria-hidden="true"
                      />

                    </div>

                    <h2 id="signin-title">
                      {workspace === "ADMIN" ? "Administrator sign in" : "Employee sign in"}
                    </h2>

                  </div>

                  <p className="rppl-form-intro">

                    {workspace === "ADMIN" ? "Enter your authorized administrator credentials." : "Enter your RPPL credentials to access your selected workspace."}

                  </p>

                  <form
                    onSubmit={submit}
                    className="rppl-login-form"
                  >

                    {/* USERNAME */}

                    <div className="rppl-field">

                      <label htmlFor="rppl-username">
                        Employee ID or Official Email
                      </label>

                      <input
                        id="rppl-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={username}
                        onChange={(event) =>
                          setUsername(
                            event.target.value
                          )
                        }
                        placeholder="Enter employee ID or email"
                        required
                      />

                    </div>

                    {/* PASSWORD */}

                    <div className="rppl-field">

                      <label htmlFor="rppl-password">
                        Password
                      </label>

                      <div className="rppl-password-input">

                        <input
                          id="rppl-password"
                          name="password"
                          type={
                            show
                              ? "text"
                              : "password"
                          }
                          autoComplete="current-password"
                          value={password}
                          onChange={(event) =>
                            setPassword(
                              event.target.value
                            )
                          }
                          placeholder="Enter password"
                          required
                        />

                        <button
                          type="button"
                          className="rppl-eye-button"
                          aria-label={
                            show
                              ? "Hide password"
                              : "Show password"
                          }
                          onClick={() =>
                            setShow(
                              (visible) => !visible
                            )
                          }
                        >

                          {show ? (
                            <EyeOff size={19} />
                          ) : (
                            <Eye size={19} />
                          )}

                        </button>

                      </div>

                    </div>

                    {/* ERROR MESSAGE */}

                    {error && (

                      <div
                        className="rppl-auth-error"
                        role="alert"
                      >

                        <AlertCircle size={18} />

                        <span>{error}</span>

                      </div>

                    )}

                    {/* SIGN IN BUTTON */}

                    <button
                      type="submit"
                      className="rppl-submit"
                      disabled={loading}
                    >

                      {loading
                        ? "Signing in..."
                        : "Sign in"}

                    </button>

                  </form>

                </div>

              )}

              {/* =========================
                  FORGOT PASSWORD FORM
              ========================= */}

              {activeTab === "forgot" && (

                <div
                  className="rppl-auth-content"
                  key="forgot"
                >

                  {/* UPDATED MAIL ICON ALIGNMENT */}

                  <div className="rppl-auth-heading">

                    <div className="rppl-lock-icon">

                      <Mail
                        size={22}
                        aria-hidden="true"
                      />

                    </div>

                    <h2 id="signin-title">
                      Forgot Password?
                    </h2>

                  </div>

                  <p className="rppl-form-intro">

                    Enter your employee ID or
                    registered official email
                    to receive a password
                    reset link.

                  </p>

                  <form
                    onSubmit={forgotSubmit}
                    className="rppl-login-form"
                  >

                    <div className="rppl-field">

                      <label htmlFor="rppl-forgot-username">
                        Employee ID or Official Email
                      </label>

                      <input
                        id="rppl-forgot-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={forgotUsername}
                        onChange={(event) =>
                          setForgotUsername(
                            event.target.value
                          )
                        }
                        placeholder="Enter employee ID or email"
                        required
                      />

                    </div>

                    {/* ERROR MESSAGE */}

                    {error && (

                      <div
                        className="rppl-auth-error"
                        role="alert"
                      >

                        <AlertCircle size={18} />

                        <span>{error}</span>

                      </div>

                    )}

                    {/* SUCCESS MESSAGE */}

                    {message && (

                      <div
                        className="rppl-auth-success"
                        role="status"
                      >

                        <CheckCircle2 size={18} />

                        <span>{message}</span>

                      </div>

                    )}

                    {/* SEND RESET LINK */}

                    <button
                      type="submit"
                      className="rppl-submit"
                      disabled={loading}
                    >

                      {loading
                        ? "Sending reset link..."
                        : "Send Reset Link"}

                    </button>

                    {/* BACK TO LOGIN */}

                    <button
                      type="button"
                      className="rppl-back-login"
                      onClick={() =>
                        switchTab("login")
                      }
                      disabled={loading}
                    >

                      Back to Login

                    </button>

                  </form>

                </div>

              )}

            </>

          )}

          {/* UPDATED AUTHORIZATION FOOTER */}

          <p className="rppl-login-footer">

            <ShieldCheck
              size={15}
              aria-hidden="true"
            />

            <span>
              Authorized RPPL employees only
            </span>

          </p>

        </div>

      </section>

    </main>
  );
}