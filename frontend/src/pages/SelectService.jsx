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
  Calculator,
  Truck,
  Users,
  Code,
  Server,
  Layers,
  LogOut,
} from "lucide-react";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

import "../styles/index.css";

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
  {
    code: "CO",
    name: "Controlling",
    icon: Calculator,
  },
  {
    code: "SD",
    name: "Sales & Distribution",
    icon: Truck,
  },
  {
    code: "HCM",
    name: "Human Capital Management",
    icon: Users,
  },
  {
    code: "ABAP",
    name: "Technical Development",
    icon: Code,
  },
  {
    code: "BASIS",
    name: "System Administration",
    icon: Server,
  },
  {
    code: "OTHER",
    name: "Other SAP Services",
    icon: Layers,
  },
];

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

  /* AUTHENTICATION CHECK */

  if (!user) {
    return (
      <Navigate to="/login" replace />
    );
  }

  /* ADMIN CANNOT SWITCH WORKSPACE */

  if (role === "admin") {
    const validSelection =
      currentWorkspace === "IT" ||
      (
        currentWorkspace === "SAP" &&
        SAP_MODULES.some(
          (item) => item.code === currentModule
        )
      );

    return (
      <Navigate
        to={
          validSelection
            ? "/dashboard"
            : "/login"
        }
        replace
      />
    );
  }

  /* SELECT IT WORKSPACE */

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

  /* SELECT SAP MODULE */

  function selectSAPModule(moduleCode) {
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

  return (
    <main className="rppl-login">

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

      <section className="rppl-signin">

        <div
          className={`rppl-login-card ${
            workspace === "SAP"
              ? "rppl-sap-selection-card"
              : ""
          }`}
        >

          {!workspace && (

            <div className="rppl-workspace-picker">

              <h2>
                Switch Workspace
              </h2>

              <p>
                Select your ticket workspace.
              </p>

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
                    SAP Functional & Technical Support
                  </small>

                </span>

                <ArrowRight size={19} />

              </button>

            </div>

          )}

          {workspace === "SAP" && (

            <div className="rppl-sap-picker">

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

              <h2>
                Select SAP Module
              </h2>

              <p>
                Choose your SAP module.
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
                        selectSAPModule(
                          item.code
                        )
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

          <button
            type="button"
            className="rppl-back-login"
            onClick={onLogout}
          >

            <LogOut size={17} />

            Logout

          </button>

          <p className="rppl-login-footer">

            Authorized RPPL employees only

          </p>

        </div>

      </section>

    </main>
  );
}