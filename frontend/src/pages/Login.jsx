import React, { useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  Eye,
  EyeOff,
  ListChecks,
  LockKeyhole,
  Ticket,
  Mail,
  CheckCircle2,
  AlertCircle,
  Monitor,
  Users,
  Package,
} from "lucide-react";

import api, { errorMessage } from "../api";

import "../style.css";
import "../styles/index.css";

import rithwikLogo from "../assets/Rithwik_logo.jpg.webp";

export default function Login({ onLogin }) {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [forgotUsername, setForgotUsername] = useState("");

  const [show, setShow] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [loading, setLoading] = useState(false);

  /* =========================================
     SWITCH TABS
  ========================================= */

  function switchTab(tab) {
    if (loading) return;

    setActiveTab(tab);
    setError("");
    setMessage("");
    setPassword("");
    setShow(false);
  }

  /* =========================================
     LOGIN
  ========================================= */

  async function submit(event) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setMessage("");
    setLoading(true);

    try {
      const res = await api.post("/auth/login", {
        username: username.trim(),
        password,
      });

      sessionStorage.setItem(
        "token",
        res.data.access_token
      );

      onLogin(res.data.user);

      navigate("/dashboard");

    } catch (err) {
      setError(errorMessage(err));

    } finally {
      setLoading(false);
    }
  }

  /* =========================================
     FORGOT PASSWORD
  ========================================= */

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

  return (
    <main className="rppl-login">

      {/* =====================================
          LEFT SIDE INTRODUCTION
      ===================================== */}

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
      A centralized enterprise service management
      platform connecting employees across corporate
      offices and project sites. Access IT support,
      HR services, and IT asset management through
      a unified digital platform designed to improve
      operational efficiency and service delivery.
    </p>

    <div className="rppl-benefits">

      {/* IT SUPPORT */}
      <div className="rppl-benefit">

        <Monitor size={22} aria-hidden="true" />

        <div>
          <h2>IT Support Services</h2>

          <p>
            Get assistance with hardware, software,
            network connectivity, email services,
            system access, and technical issues.
          </p>
        </div>

      </div>

      {/* HR SUPPORT */}
      <div className="rppl-benefit">

        <Users size={22} aria-hidden="true" />

        <div>
          <h2>HR Support Services</h2>

          <p>
            Access employee support for attendance,
            leave requests, payroll, payslips,
            onboarding, and HR-related queries.
          </p>
        </div>

      </div>

      {/* IT ASSET MANAGEMENT */}
      <div className="rppl-benefit">

        <Package size={22} aria-hidden="true" />

        <div>
          <h2>IT Asset Management</h2>

          <p>
            Manage and monitor IT assets, equipment
            allocation, employee asset records, and
            site-wise inventory through a centralized
            asset register.
          </p>
        </div>

      </div>

      {/* TICKET TRACKING */}
      <div className="rppl-benefit">

        <ListChecks size={22} aria-hidden="true" />

        <div>
          <h2>Ticket Management & Tracking</h2>

          <p>
            Raise service requests, track ticket
            progress, receive status updates, and
            share feedback after issue resolution.
          </p>
        </div>

      </div>

    </div>
  </div>
</section>

      {/* =====================================
          RIGHT SIDE AUTHENTICATION CARD
      ===================================== */}

      <section
        className="rppl-signin"
        aria-labelledby="signin-title"
      >

        <div className="rppl-login-card">

          {/* DYNAMIC ICON */}

          <div className="rppl-lock-icon">

            {activeTab === "login" ? (
              <LockKeyhole
                size={25}
                aria-hidden="true"
              />
            ) : (
              <Mail
                size={25}
                aria-hidden="true"
              />
            )}

          </div>

          {/* LOGIN | FORGOT PASSWORD TABS */}

          <div className="rppl-auth-tabs">

            <button
              type="button"
              className={`rppl-auth-tab ${
                activeTab === "login"
                  ? "active"
                  : ""
              }`}
              aria-pressed={activeTab === "login"}
              onClick={() => switchTab("login")}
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
              aria-pressed={activeTab === "forgot"}
              onClick={() => switchTab("forgot")}
              disabled={loading}
            >
              Forgot Password
            </button>

          </div>

          {/* =================================
              LOGIN FORM
          ================================= */}

          {activeTab === "login" && (

            <div
              className="rppl-auth-content"
              key="login"
            >

              <h2 id="signin-title">
                Employee sign in
              </h2>

              <p className="rppl-form-intro">
                Enter your RPPL credentials to
                open your workspace.
              </p>

              <form
                onSubmit={submit}
                className="rppl-login-form"
              >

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
                      setUsername(event.target.value)
                    }
                    placeholder="Enter employee ID or email"
                    required
                  />

                </div>

                <div className="rppl-field">

                  <label htmlFor="rppl-password">
                    Password
                  </label>

                  <div className="rppl-password-input">

                    <input
                      id="rppl-password"
                      name="password"
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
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
                        setShow((visible) => !visible)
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

                {error && (
                  <div
                    className="rppl-auth-error"
                    role="alert"
                  >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                  </div>
                )}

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

          {/* =================================
              FORGOT PASSWORD FORM
          ================================= */}

          {activeTab === "forgot" && (

            <div
              className="rppl-auth-content"
              key="forgot"
            >

              <h2 id="signin-title">
                Forgot Password?
              </h2>

              <p className="rppl-form-intro">
                Enter your employee ID or registered
                official email to receive a password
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

                {error && (
                  <div
                    className="rppl-auth-error"
                    role="alert"
                  >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                  </div>
                )}

                {message && (
                  <div
                    className="rppl-auth-success"
                    role="status"
                  >
                    <CheckCircle2 size={18} />
                    <span>{message}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="rppl-submit"
                  disabled={loading}
                >
                  {loading
                    ? "Sending reset link..."
                    : "Send Reset Link"}
                </button>

                <button
                  type="button"
                  className="rppl-back-login"
                  onClick={() => switchTab("login")}
                  disabled={loading}
                >
                  Back to Login
                </button>

              </form>

            </div>
          )}

          <p className="rppl-login-footer">
            Authorized RPPL employees only
          </p>

        </div>
      </section>
    </main>
  );
}