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
} from "lucide-react";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

import "../styles/index.css";

/* =========================================
   SAP MODULES — ONLY FOUR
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
   SELECT SERVICE COMPONENT
========================================= */

export default function SelectService({
  user,
  onLogout,
}) {
  const navigate = useNavigate();

  const [workspace, setWorkspace] =
    useState("");

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const currentWorkspace =
    sessionStorage.getItem(
      "rppl_selected_service"
    );

  const currentModule =
    sessionStorage.getItem(
      "rppl_selected_sap_module"
    );

  /* =====================================
     VALID WORKSPACE CHECK
  ===================================== */

  const validSelection =
    currentWorkspace === "IT" ||
    (
      currentWorkspace === "SAP" &&
      SAP_MODULES.some(
        (item) => item.code === currentModule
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
     ADMIN CANNOT SWITCH WORKSPACE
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

            <h2>Workspace unavailable</h2>

            <p>
              Please log out and sign in
              again with a valid workspace.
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
     SELECT SAP MODULE
  ===================================== */

  function selectSAPModule(moduleCode) {
    const validModule =
      SAP_MODULES.some(
        (item) => item.code === moduleCode
      );

    if (!validModule) return;

    sessionStorage.setItem(
      "rppl_selected_service",
      "SAP"
    );

    sessionStorage.setItem(
      "rppl_selected_sap_module",
      moduleCode
    );

    navigate("/dashboard", {
      replace: true,
    });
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
            Select your service workspace
            to continue.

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
                onClick={() =>
                  setWorkspace("SAP")
                }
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
                onClick={() =>
                  setWorkspace("")
                }
              >

                <ArrowLeft size={17} />

                Back to Workspaces

              </button>

              {/* SAP MODULE HEADING */}

              <h2>
                Select SAP Module
              </h2>

              <p>
                Choose your SAP module
                to continue.
              </p>

              {/* FOUR SAP MODULES */}

              <div className="rppl-sap-grid">

                {SAP_MODULES.map((item) => {

                  const Icon = item.icon;

                  return (

                    <button
                      key={item.code}
                      type="button"
                      className="rppl-sap-option"
                      onClick={() =>
                        selectSAPModule(
                          item.code
                        )
                      }
                    >

                      <div className="rppl-sap-module-icon">

                        <Icon size={22} />

                      </div>

                      <strong>

                        SAP {item.code}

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