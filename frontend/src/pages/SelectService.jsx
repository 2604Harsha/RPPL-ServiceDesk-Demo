import React, { useState } from "react";

import {
  Navigate,
  useNavigate,
} from "react-router-dom";

import {
  Monitor,
  Database,
  ArrowLeft,
  ArrowRight,
  FolderTree,
  Package,
  Wallet,
  Wrench,
  LogOut,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

import "../styles/index.css";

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
   NORMALIZE VALUE
========================================= */

function normalizeValue(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, "");
}

function isSAPDepartment(user) {
  return [
    user?.department_code,
    user?.department_name,
    user?.department?.code,
    user?.department?.name,
    typeof user?.department === "string" ? user.department : "",
  ].some((value) => ["SAP", "SAPSUPPORT", "SAPSERVICES"].includes(normalizeValue(value)));
}

/* =========================================
   GET ASSIGNED SAP MODULE
========================================= */

function getAssignedSAPModule(user) {
  if (!user) return "";

  const values = [
    user.sap_module,
    user.module_code,
    user.sub_department_code,
    user.sub_department_name,
    user.sub_department?.module_code,
    user.sub_department?.code,
    user.sub_department?.name,

    typeof user.sub_department === "string"
      ? user.sub_department
      : "",
  ];

  for (const value of values) {
    const normalized = normalizeValue(value);

    const matchedModule = SAP_MODULES.find(
      (item) =>
        normalized === item.code ||
        normalized === `SAP${item.code}` ||
        normalized === normalizeValue(item.name)
    );

    if (matchedModule) {
      return matchedModule.code;
    }
  }

  return "";
}

/* =========================================
   SELECT SERVICE COMPONENT
========================================= */

export default function SelectService({
  user,
  onLogout,
}) {
  const navigate = useNavigate();

  const [workspace, setWorkspace] =
    useState("");

  const [error, setError] =
    useState("");

  /* =====================================
     USER ROLE
  ===================================== */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isSAPManager = role === "manager" && isSAPDepartment(user) && user?.department_active === true && user?.is_active !== false;

  const assignedSAPModule =
    getAssignedSAPModule(user);

  /* =====================================
     CURRENT WORKSPACE
  ===================================== */

  const currentWorkspace =
    sessionStorage.getItem(
      "rppl_selected_service"
    );

  const currentModule =
    sessionStorage.getItem(
      "rppl_selected_sap_module"
    );

  /* =====================================
     SAP MODULE PERMISSION
  ===================================== */

  function canAccessSAPModule(moduleCode) {
    if (!user || user.is_active === false || role === "admin") return false;
    const normalizedModule = normalizeValue(moduleCode);
    if (!SAP_MODULES.some((item) => item.code === normalizedModule)) return false;
    if (isSAPManager) return true;
    if (role === "manager") return false;
    return assignedSAPModule === normalizedModule;
  }

  /* =====================================
     VALID WORKSPACE CHECK
  ===================================== */

  const validSelection =
    (
      role === "admin" &&
      currentWorkspace === "ADMIN"
    ) ||
    (
      role !== "admin" &&
      (
        (currentWorkspace === "IT" && !isSAPManager) ||
        (
          currentWorkspace === "SAP" &&
          canAccessSAPModule(currentModule)
        )
      )
    );

  /* =====================================
     AUTHENTICATION CHECK
  ===================================== */

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  /* =====================================
     ADMIN WORKSPACE VALIDATION
  ===================================== */

  if (role === "admin") {

    if (validSelection) {
      return (
        <Navigate
          to="/dashboard"
          replace
        />
      );
    }

    return (
      <main className="rppl-login">

        <section className="rppl-signin">

          <div className="rppl-login-card">

            <h2>
              Workspace unavailable
            </h2>

            <p>
              Please log out and sign in
              again through Admin Login.
            </p>

            <button
              type="button"
              className="rppl-back-login"
              onClick={onLogout}
            >

              <LogOut size={17} />

              Logout

            </button>

          </div>

        </section>

      </main>
    );
  }

  /* =====================================
     BLOCK NON-ADMIN USERS
     FROM ADMIN WORKSPACE
  ===================================== */

  if (
    role !== "admin" &&
    currentWorkspace === "ADMIN"
  ) {
    return (
      <main className="rppl-login">

        <section className="rppl-signin">

          <div className="rppl-login-card">

            <h2>
              Access denied
            </h2>

            <p>
              Only administrators are authorized
              to access the Admin workspace.
              Please log out and select your
              authorized workspace.
            </p>

            <button
              type="button"
              className="rppl-back-login"
              onClick={onLogout}
            >

              <LogOut size={17} />

              Logout

            </button>

          </div>

        </section>

      </main>
    );
  }

  /* =====================================
     SELECT IT WORKSPACE
  ===================================== */

  function selectIT() {
    if (isSAPManager || user.is_active === false) return;

    setError("");

    sessionStorage.setItem(
      "rppl_selected_service",
      "IT"
    );

    sessionStorage.removeItem(
      "rppl_selected_sap_module"
    );

    navigate("/dashboard", {
      replace: true,
    });
  }

  /* =====================================
     OPEN SAP MODULE SELECTION
  ===================================== */

  function openSAPWorkspace() {

    setError("");

    setWorkspace("SAP");
  }

  /* =====================================
     SELECT SAP MODULE
     WITH ACCESS VALIDATION
  ===================================== */

  function selectSAPModule(moduleCode) {

    setError("");

    const normalizedModule =
      normalizeValue(moduleCode);

    const validModule = SAP_MODULES.some(
      (item) =>
        item.code === normalizedModule
    );

    if (!validModule) {

      setError(
        "Invalid SAP module selected."
      );

      return;
    }

    /* ===================================
       CHECK EMPLOYEE MODULE ACCESS
    =================================== */

    if (
      !canAccessSAPModule(normalizedModule)
    ) {

      setError(
        `You are not authorized to access SAP ${normalizedModule}.`
      );

      return;
    }

    /* ===================================
       SAVE AUTHORIZED SAP WORKSPACE
    =================================== */

    sessionStorage.setItem(
      "rppl_selected_service",
      "SAP"
    );

    sessionStorage.setItem(
      "rppl_selected_sap_module",
      normalizedModule
    );

    navigate("/dashboard", {
      replace: true,
    });
  }

  /* =====================================
     BACK TO WORKSPACES
  ===================================== */

  function backToWorkspaces() {

    setError("");

    setWorkspace("");
  }

  /* =====================================
     MAIN PAGE
  ===================================== */

  return (
    <main className="rppl-login">

      {/* =================================
          LEFT SIDE INTRODUCTION
      ================================= */}

      <section className="rppl-intro">

        <div className="rppl-intro-inner">

          <img
            src={rithwikLogo}
            alt="Rithwik Projects"
            className="rppl-company-logo"
          />

          <h1>
            RPPL Service Desk
          </h1>

          <p className="rppl-intro-copy">

            Welcome, {user.full_name}.
            Select your authorized service
            workspace to continue.

          </p>

        </div>

      </section>

      {/* =================================
          RIGHT SIDE WORKSPACE SELECTION
      ================================= */}

      <section className="rppl-signin">

        <div
          className={`rppl-login-card ${
            workspace === "SAP"
              ? "rppl-sap-selection-card"
              : ""
          }`}
        >

          {/* =============================
              IT AND SAP WORKSPACE
          ============================= */}

          {!workspace && (

            <div className="rppl-workspace-picker">

              <h2>
                Switch Workspace
              </h2>

              <p>
                Select your ticket workspace.
              </p>

              {/* IT TICKETS */}

              <button
                type="button"
                className="rppl-workspace-option"
                onClick={selectIT}
                disabled={isSAPManager || user.is_active === false}
              >

                <div className="rppl-workspace-icon">

                  <Monitor size={26} />

                </div>

                <span>

                  <strong>
                    IT Tickets
                  </strong>

                  <small>
                    IT Support Services
                  </small>

                </span>

                <ArrowRight size={19} />

              </button>

              {/* SAP TICKETS */}

              <button
                type="button"
                className="rppl-workspace-option"
                onClick={openSAPWorkspace}
                disabled={!SAP_MODULES.some((item) => canAccessSAPModule(item.code))}
              >

                <div className="rppl-workspace-icon">

                  <Database size={26} />

                </div>

                <span>

                  <strong>
                    SAP Tickets
                  </strong>

                  <small>
                    SAP PS, MM, FI and PM Support
                  </small>

                </span>

                <ArrowRight size={19} />

              </button>

            </div>

          )}

          {/* =============================
              SAP MODULE SELECTION
          ============================= */}

          {workspace === "SAP" && (

            <div className="rppl-sap-picker">

              {/* BACK BUTTON */}

              <button
                type="button"
                className="rppl-sap-back"
                onClick={backToWorkspaces}
              >

                <ArrowLeft size={17} />

                Back to Workspaces

              </button>

              {/* SAP MODULE HEADING */}

              <h2>
                Select SAP Module
              </h2>

              <p>
                Choose your authorized SAP
                module to continue.
              </p>

              {/* ASSIGNED MODULE */}

              {isSAPManager && (
                <div className="rppl-sap-access-info">
                  <CheckCircle2 size={17} />
                  <span>SAP Department Manager — All SAP modules authorized</span>
                </div>
              )}

              {!isSAPManager && assignedSAPModule && (

                <div className="rppl-sap-access-info">

                  <CheckCircle2 size={17} />

                  <span>

                    Assigned Module:
                    {" "}
                    <strong>
                      SAP {assignedSAPModule}
                    </strong>

                  </span>

                </div>

              )}

              {/* NO SAP MODULE ASSIGNED */}

              {!isSAPManager && !assignedSAPModule && (

                <div className="rppl-sap-access-error">

                  <LockKeyhole size={17} />

                  <span>

                    No SAP module is assigned
                    to your account.
                    Please contact the administrator.

                  </span>

                </div>

              )}

              {/* ACCESS ERROR */}

              {error && (

                <div
                  className="rppl-sap-access-error"
                  role="alert"
                >

                  <LockKeyhole size={17} />

                  <span>
                    {error}
                  </span>

                </div>

              )}

              {/* =========================
                  FOUR SAP MODULES
              ========================= */}

              <div className="rppl-sap-grid">

                {SAP_MODULES.map((item) => {

                  const Icon = item.icon;

                  const hasAccess =
                    canAccessSAPModule(
                      item.code
                    );

                  return (

                    <button
                      key={item.code}
                      type="button"

                      disabled={!hasAccess}

                      className={`rppl-sap-option ${
                        hasAccess
                          ? "rppl-sap-authorized"
                          : "rppl-sap-locked"
                      }`}

                      title={
                        hasAccess
                          ? `Open SAP ${item.code}`
                          : `Access restricted to SAP ${item.code}`
                      }

                      onClick={() =>
                        selectSAPModule(
                          item.code
                        )
                      }
                    >

                      {/* MODULE ICON */}

                      <div className="rppl-sap-module-icon">

                        <Icon size={22} />

                      </div>

                      {/* MODULE CODE */}

                      <strong>

                        SAP {item.code}

                      </strong>

                      {/* MODULE NAME */}

                      <small>

                        {item.name}

                      </small>

                      {/* ACCESS STATUS */}

                      {hasAccess ? (

                        <span className="rppl-module-allowed">

                          <CheckCircle2 size={13} />

                          Access Allowed

                        </span>

                      ) : (

                        <span className="rppl-module-locked">

                          <LockKeyhole size={13} />

                          Access Restricted

                        </span>

                      )}

                    </button>

                  );
                })}

              </div>

            </div>

          )}

          {/* =============================
              BACK TO CURRENT DASHBOARD
          ============================= */}

          {validSelection && (

            <button
              type="button"
              className="rppl-back-login"
              onClick={() =>
                navigate("/dashboard", {
                  replace: true,
                })
              }
            >

              <ArrowLeft size={17} />

              Back to Dashboard

            </button>

          )}

          {/* =============================
              LOGOUT
          ============================= */}

          <button
            type="button"
            className="rppl-back-login"
            onClick={onLogout}
          >

            <LogOut size={17} />

            Logout

          </button>

          {/* FOOTER */}

          <p className="rppl-login-footer">

            Authorized RPPL employees only

          </p>

        </div>

      </section>

    </main>
  );
}