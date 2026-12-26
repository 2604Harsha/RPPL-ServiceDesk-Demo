
import React, { useEffect, useState } from "react";

import {
  UserRound,
  BriefcaseBusiness,
  Mail,
  Building2,
  IdCard,
  ShieldCheck,
  Lock,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Pencil,
  LoaderCircle,
} from "lucide-react";

import api, { errorMessage } from "../api";

/* =========================================
   ROLE LABELS
========================================= */

const ROLE_LABELS = {
  admin: "Admin",
  manager: "Manager",
  ho_admin: "Manager",
  agent: "Agent",
  employee: "Employee",
};

function getRoleLabel(role) {
  const normalizedRole = String(role || "")
    .trim()
    .toLowerCase();

  return ROLE_LABELS[normalizedRole] || "User";
}

/* =========================================
   PROFILE STYLES
========================================= */

const profileStyles = `

/* =========================================
   DESIGN TOKENS
========================================= */

.employee-profile-page {
  --pf-primary: #4f46e5;
  --pf-secondary: #8b5cf6;
  --pf-accent: #0891b2;

  --pf-heading: #17233d;
  --pf-text: #334155;
  --pf-muted: #64748b;

  --pf-success: #059669;
  --pf-danger: #e11d48;

  --pf-border: rgba(148, 163, 184, 0.24);

  --pf-gradient: linear-gradient(
    135deg,
    #4f46e5,
    #7c3aed
  );

  --pf-surface: rgba(255, 255, 255, 0.92);

  --pf-shadow:
    0 6px 20px rgba(15, 23, 42, 0.05),
    0 2px 5px rgba(15, 23, 42, 0.03);

  --pf-hover-shadow:
    0 12px 30px rgba(79, 70, 229, 0.08);

  --pf-transition:
    220ms cubic-bezier(0.22, 1, 0.36, 1);

  width: 100%;
  max-width: none;
  min-width: 0;

  margin: 0;
  padding: 0;

  color: var(--pf-text);

  animation: rpplProfilePageEnter 400ms ease;
}

.employee-profile-page,
.employee-profile-page *,
.employee-profile-page *::before,
.employee-profile-page *::after {
  box-sizing: border-box;
}

/* =========================================
   PAGE HEADING
========================================= */

.employee-profile-page .profile-page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;

  width: 100%;
  max-width: none;
  min-width: 0;

  gap: 16px;

  margin: 0 0 20px;
  padding: 0;
}

.employee-profile-page .profile-heading-content {
  flex: 1;
  min-width: 0;
}

.employee-profile-page .profile-page-heading h1 {
  margin: 0 0 6px;

  color: var(--pf-heading);

  font-size: clamp(24px, 2.5vw, 30px);
  font-weight: 800;

  letter-spacing: -0.04em;
  line-height: 1.3;
}

.employee-profile-page .profile-page-heading p {
  margin: 0;

  color: var(--pf-muted);

  font-size: 13px;
  line-height: 1.6;
}

.employee-profile-page .profile-heading-icon {
  display: grid;
  place-items: center;

  width: 44px;
  height: 44px;
  min-width: 44px;

  border: 1px solid rgba(99, 102, 241, 0.14);
  border-radius: 12px;

  background: linear-gradient(
    145deg,
    #eef2ff,
    #ede9fe
  );

  color: var(--pf-primary);

  box-shadow: var(--pf-shadow);
}

/* =========================================
   FULL WIDTH PROFILE CONTAINER
========================================= */

.employee-profile-page .employee-profile-container {
  display: flex;
  flex-direction: column;
  align-items: stretch;

  width: 100%;
  max-width: none;
  min-width: 0;

  gap: 18px;

  margin: 0;
  padding: 0;
}

/* =========================================
   PROFILE HEADER
========================================= */

.employee-profile-page .employee-profile-header {
  position: relative;
  isolation: isolate;
  overflow: hidden;

  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;

  width: 100%;
  max-width: none;
  min-width: 0;

  min-height: 165px;
  height: auto;

  gap: 20px;

  margin: 0;
  padding: 24px 28px;

  border: 1px solid rgba(165, 180, 252, 0.2);
  border-radius: 18px;

  background:
    radial-gradient(
      circle at 85% 10%,
      rgba(139, 92, 246, 0.35),
      transparent 40%
    ),
    linear-gradient(
      125deg,
      #0b1426 0%,
      #172554 50%,
      #312e81 100%
    );

  color: #ffffff;

  box-shadow:
    0 12px 30px rgba(15, 23, 42, 0.13),
    0 4px 12px rgba(79, 70, 229, 0.06);

  animation: rpplProfileCardEnter 450ms ease backwards;
}

/* =========================================
   HEADER DECORATIONS
========================================= */

.employee-profile-page
.employee-profile-header::before {
  content: "";

  position: absolute;
  z-index: -1;

  width: 280px;
  height: 280px;

  top: -150px;
  right: 60px;

  border-radius: 50%;

  background: rgba(99, 102, 241, 0.26);

  filter: blur(45px);

  pointer-events: none;
}

.employee-profile-page
.employee-profile-header::after {
  content: "";

  position: absolute;
  z-index: -1;

  width: 290px;
  height: 290px;

  right: -90px;
  bottom: -190px;

  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 50%;

  box-shadow:
    0 0 0 28px rgba(255, 255, 255, 0.035),
    0 0 0 58px rgba(255, 255, 255, 0.025),
    0 0 0 88px rgba(255, 255, 255, 0.015);

  pointer-events: none;
}

/* =========================================
   PROFILE IDENTITY
========================================= */

.employee-profile-page .employee-profile-identity {
  position: relative;

  display: flex;
  align-items: center;

  flex: 1 1 300px;

  min-width: 0;

  gap: 20px;

  margin: 0;
  padding: 0;
}

/* =========================================
   PROFILE AVATAR
========================================= */

.employee-profile-page .employee-avatar-wrapper {
  position: relative;

  display: flex;
  align-items: center;
  justify-content: center;

  flex-shrink: 0;
}

.employee-profile-page .employee-profile-avatar {
  display: grid;
  place-items: center;

  width: 84px;
  height: 84px;
  min-width: 84px;

  border: 3px solid rgba(255, 255, 255, 0.3);
  border-radius: 22px;

  background: linear-gradient(
    145deg,
    #818cf8,
    #4f46e5 55%,
    #7c3aed
  );

  color: #ffffff;

  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.04em;

  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.employee-profile-page .employee-avatar-status {
  position: absolute;

  right: -2px;
  bottom: -2px;

  width: 19px;
  height: 19px;

  border: 4px solid #1e1b4b;
  border-radius: 50%;

  background: #34d399;

  box-shadow: 0 0 12px rgba(52, 211, 153, 0.4);
}

.employee-profile-page
.employee-avatar-status.inactive {
  background: #fb7185;

  box-shadow: 0 0 12px rgba(251, 113, 133, 0.4);
}

/* =========================================
   PROFILE DETAILS
========================================= */

.employee-profile-page .employee-profile-details {
  display: flex;
  flex-direction: column;
  align-items: flex-start;

  flex: 1;

  min-width: 0;

  gap: 5px;
}

.employee-profile-page .employee-profile-eyebrow {
  display: flex;
  align-items: center;

  gap: 6px;

  margin: 0 0 3px;

  color: #c7d2fe;

  font-size: 10px;
  font-weight: 700;

  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.employee-profile-page .employee-profile-details h2 {
  margin: 0 0 4px;

  color: #ffffff;

  font-size: clamp(20px, 2.4vw, 28px);
  font-weight: 750;

  letter-spacing: -0.04em;
  line-height: 1.3;

  overflow-wrap: anywhere;
}

.employee-profile-page .employee-profile-details p {
  display: flex;
  align-items: center;
  flex-wrap: wrap;

  gap: 7px;

  margin: 0;

  color: #dbe4ff;

  font-size: 13px;
  line-height: 1.6;

  overflow-wrap: anywhere;
}

.employee-profile-page
.employee-profile-details p svg {
  flex-shrink: 0;

  color: #a5b4fc;
}

/* =========================================
   ROLE BADGE
========================================= */

.employee-profile-page
.employee-profile-role-badge {
  display: inline-flex;
  align-items: center;

  gap: 6px;

  margin-top: 4px;
  padding: 5px 10px;

  border: 1px solid rgba(199, 210, 254, 0.25);
  border-radius: 7px;

  background: rgba(165, 180, 252, 0.13);

  color: #e0e7ff;

  font-size: 11px;
  font-weight: 650;
}

/* =========================================
   ACCOUNT STATUS
========================================= */

.employee-profile-page .employee-profile-status {
  display: inline-flex;
  align-items: center;
  align-self: center;

  flex-shrink: 0;

  gap: 7px;

  margin: 0;
  padding: 9px 13px;

  border: 1px solid rgba(52, 211, 153, 0.3);
  border-radius: 10px;

  background: rgba(52, 211, 153, 0.13);

  color: #a7f3d0;

  font-size: 12px;
  font-weight: 650;

  white-space: nowrap;
}

.employee-profile-page
.employee-profile-status.inactive {
  border-color: rgba(251, 113, 133, 0.3);

  background: rgba(251, 113, 133, 0.13);

  color: #fecdd3;
}

/* =========================================
   PROFILE FORM
========================================= */

.employee-profile-page .employee-profile-form {
  display: flex;
  flex-direction: column;
  align-items: stretch;

  width: 100%;
  max-width: none;
  min-width: 0;

  gap: 18px;

  margin: 0;
  padding: 0;
}

/* =========================================
   INFORMATION CARDS
========================================= */

.employee-profile-page .employee-profile-panel {
  position: relative;
  isolation: isolate;
  overflow: hidden;

  width: 100%;
  max-width: none;
  min-width: 0;

  margin: 0;
  padding: 24px 28px;

  border: 1px solid var(--pf-border);
  border-radius: 16px;

  background: var(--pf-surface);

  box-shadow: var(--pf-shadow);

  transition:
    border-color var(--pf-transition),
    box-shadow var(--pf-transition);

  animation: rpplProfileCardEnter 450ms ease backwards;
}

.employee-profile-page
.employee-profile-panel::before {
  content: "";

  position: absolute;

  top: 0;
  left: 0;
  right: 0;

  height: 3px;

  background: linear-gradient(
    90deg,
    #4f46e5,
    #8b5cf6,
    #22d3ee
  );

  opacity: 0.85;
}

.employee-profile-page
.employee-profile-panel:nth-child(1) {
  animation-delay: 60ms;
}

.employee-profile-page
.employee-profile-panel:nth-child(2) {
  animation-delay: 120ms;
}

.employee-profile-page
.employee-profile-panel:hover,
.employee-profile-page
.employee-profile-panel:focus-within {
  border-color: rgba(99, 102, 241, 0.25);

  box-shadow: var(--pf-hover-shadow);
}

/* =========================================
   SECTION HEADING
========================================= */

.employee-profile-page
.employee-profile-section-heading {
  display: flex;
  align-items: center;

  width: 100%;
  min-width: 0;

  gap: 12px;

  margin: 0 0 20px;
  padding: 0 0 16px;

  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
}

.employee-profile-page
.employee-profile-section-icon {
  display: grid;
  place-items: center;

  width: 42px;
  height: 42px;
  min-width: 42px;

  border: 1px solid rgba(99, 102, 241, 0.12);
  border-radius: 12px;

  background: linear-gradient(
    145deg,
    #eef2ff,
    #e0e7ff
  );

  color: var(--pf-primary);

  box-shadow: 0 3px 10px rgba(79, 70, 229, 0.06);
}

.employee-profile-page
.employee-profile-panel:nth-child(2)
.employee-profile-section-icon {
  border-color: rgba(124, 58, 237, 0.12);

  background: linear-gradient(
    145deg,
    #f5f3ff,
    #ede9fe
  );

  color: #7c3aed;
}

.employee-profile-page
.employee-profile-section-heading h3 {
  margin: 0 0 4px;

  color: var(--pf-heading);

  font-size: 16px;
  font-weight: 750;

  letter-spacing: -0.025em;
  line-height: 1.4;
}

.employee-profile-page
.employee-profile-section-heading p {
  margin: 0;

  color: var(--pf-muted);

  font-size: 12px;
  line-height: 1.5;
}

/* =========================================
   PROFILE GRID
========================================= */

.employee-profile-page .employee-profile-grid {
  display: grid;

  grid-template-columns:
    repeat(2, minmax(0, 1fr));

  align-items: start;

  width: 100%;
  min-width: 0;

  gap: 20px 24px;

  margin: 0;
  padding: 0;
}

.employee-profile-page .employee-profile-field {
  display: flex;
  flex-direction: column;
  align-items: stretch;

  width: 100%;
  min-width: 0;

  gap: 8px;

  margin: 0;
  padding: 0;
}

/* =========================================
   FIELD LABELS
========================================= */

.employee-profile-page
.employee-profile-field label {
  display: flex;
  align-items: center;

  min-height: 20px;

  gap: 7px;

  margin: 0;
  padding: 0;

  color: var(--pf-heading);

  font-size: 13px;
  font-weight: 650;

  line-height: 20px;
}

.employee-profile-page
.employee-profile-field label svg {
  flex-shrink: 0;

  color: var(--pf-primary);
}

/* =========================================
   INPUT WRAPPER
========================================= */

.employee-profile-page
.employee-profile-input-wrapper {
  position: relative;

  display: block;

  width: 100%;
  min-width: 0;

  margin: 0;
  padding: 0;
}

/* =========================================
   INPUT FIELDS
========================================= */

.employee-profile-page
.employee-profile-input-wrapper input {
  display: block;

  width: 100%;
  min-width: 0;
  max-width: none;

  height: 46px;

  margin: 0;
  padding: 11px 42px 11px 14px;

  border: 1px solid #cbd5e1;
  border-radius: 9px;

  outline: none;

  background: #ffffff;

  color: #111827;

  font-family: inherit;
  font-size: 13px;
  font-weight: 500;

  line-height: normal;

  color-scheme: light;

  box-shadow: 0 2px 5px rgba(15, 23, 42, 0.025);

  transition:
    border-color var(--pf-transition),
    background var(--pf-transition),
    box-shadow var(--pf-transition);
}

.employee-profile-page
.employee-profile-input-wrapper
input:not([readonly]):hover {
  border-color: #a5b4fc;
}

.employee-profile-page
.employee-profile-input-wrapper
input:not([readonly]):focus {
  border-color: var(--pf-primary);

  background: #ffffff;

  box-shadow:
    0 0 0 3px rgba(79, 70, 229, 0.1);
}

.employee-profile-page
.employee-profile-input-wrapper input:disabled {
  opacity: 0.7;

  cursor: not-allowed;
}

/* =========================================
   READ ONLY FIELDS
========================================= */

.employee-profile-page
.employee-profile-input-wrapper input[readonly] {
  height: 46px;

  padding: 11px 42px 11px 14px;

  border-color: #e2e8f0;

  background: #f8fafc;

  color: #475569;

  box-shadow: none;

  cursor: default;
}

.employee-profile-page
.employee-profile-input-wrapper input[readonly]:focus {
  border-color: #a5b4fc;

  box-shadow:
    0 0 0 3px rgba(99, 102, 241, 0.08);
}

/* =========================================
   EDIT AND LOCK ICONS
========================================= */

.employee-profile-page
.employee-profile-edit-icon,
.employee-profile-page
.employee-profile-lock {
  position: absolute;

  top: 50%;
  right: 14px;

  transform: translateY(-50%);

  pointer-events: none;
}

.employee-profile-page
.employee-profile-edit-icon {
  color: #818cf8;
}

.employee-profile-page
.employee-profile-lock {
  color: #94a3b8;
}

.employee-profile-page
.employee-profile-input-wrapper:focus-within
.employee-profile-edit-icon {
  color: var(--pf-primary);
}

/* =========================================
   FIELD HINT
========================================= */

.employee-profile-page
.employee-profile-field-hint {
  display: flex;
  align-items: center;

  min-height: 16px;

  gap: 6px;

  margin: 0;

  color: var(--pf-muted);

  font-size: 11px;
  line-height: 1.5;
}

.employee-profile-page
.employee-profile-field-hint svg {
  flex-shrink: 0;

  color: var(--pf-primary);
}

/* =========================================
   FORM FOOTER
========================================= */

.employee-profile-page .employee-profile-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;

  width: 100%;
  max-width: none;
  min-width: 0;

  gap: 16px;

  margin: 0;
  padding: 18px 28px;

  border: 1px solid var(--pf-border);
  border-radius: 14px;

  background: var(--pf-surface);

  box-shadow: var(--pf-shadow);

  animation: rpplProfileCardEnter 450ms ease 180ms backwards;
}

/* =========================================
   FOOTER NOTE
========================================= */

.employee-profile-page
.employee-profile-footer-note {
  display: flex;
  align-items: center;

  flex: 1 1 280px;

  min-width: 0;

  gap: 10px;

  color: var(--pf-muted);

  font-size: 12px;
  line-height: 1.65;
}

.employee-profile-page .profile-footer-lock {
  display: grid;
  place-items: center;

  width: 36px;
  height: 36px;
  min-width: 36px;

  border-radius: 10px;

  background: #eef2ff;

  color: var(--pf-primary);
}

/* =========================================
   UNSAVED CHANGES
========================================= */

.employee-profile-page .profile-unsaved-changes {
  display: inline-flex;
  align-items: center;

  gap: 6px;

  margin-top: 4px;

  color: #b45309;

  font-size: 11px;
  font-weight: 650;
}

.employee-profile-page
.profile-unsaved-changes::before {
  content: "";

  width: 7px;
  height: 7px;

  flex-shrink: 0;

  border-radius: 50%;

  background: #f59e0b;
}

/* =========================================
   PROFILE ACTIONS
========================================= */

.employee-profile-page .employee-profile-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;

  flex-shrink: 0;

  width: auto;

  gap: 10px;

  margin: 0;
  padding: 0;
}

/* =========================================
   COMMON BUTTON STYLES
========================================= */

.employee-profile-page .employee-profile-save,
.employee-profile-page .employee-profile-cancel {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  width: auto;
  min-height: 42px;

  gap: 8px;

  margin: 0;
  padding: 10px 18px;

  border-radius: 9px;

  font-family: inherit;
  font-size: 13px;
  font-weight: 650;

  white-space: nowrap;

  cursor: pointer;

  transition:
    background var(--pf-transition),
    color var(--pf-transition),
    border-color var(--pf-transition),
    box-shadow var(--pf-transition),
    opacity var(--pf-transition),
    transform var(--pf-transition);
}

/* =========================================
   SAVE BUTTON
========================================= */

.employee-profile-page .employee-profile-save {
  min-width: 140px;

  border: 1px solid transparent;

  background: var(--pf-gradient);

  color: #ffffff;

  box-shadow:
    0 5px 14px rgba(79, 70, 229, 0.2);
}

.employee-profile-page
.employee-profile-save:hover:not(:disabled) {
  background: linear-gradient(
    135deg,
    #4338ca,
    #6d28d9
  );

  box-shadow:
    0 8px 18px rgba(79, 70, 229, 0.25);
}

/* =========================================
   CANCEL BUTTON
========================================= */

.employee-profile-page .employee-profile-cancel {
  min-width: 100px;

  border: 1px solid #cbd5e1;

  background: #ffffff;

  color: var(--pf-text);

  box-shadow:
    0 2px 5px rgba(15, 23, 42, 0.025);
}

.employee-profile-page
.employee-profile-cancel:hover:not(:disabled) {
  border-color: #fda4af;

  background: #fff1f2;

  color: var(--pf-danger);
}

/* =========================================
   BUTTON STATES
========================================= */

.employee-profile-page
.employee-profile-actions button:active:not(:disabled) {
  transform: scale(0.98);
}

.employee-profile-page
.employee-profile-actions button:disabled {
  opacity: 0.48;

  cursor: not-allowed;

  box-shadow: none;
}

.employee-profile-page
.employee-profile-save[aria-busy="true"] {
  opacity: 0.8;

  cursor: wait;
}

/* =========================================
   SUCCESS MESSAGE
========================================= */

.employee-profile-page .employee-profile-success {
  display: flex;
  align-items: center;

  width: 100%;

  gap: 12px;

  margin: 0;
  padding: 14px 18px;

  border: 1px solid #a7f3d0;
  border-left: 4px solid #10b981;
  border-radius: 10px;

  background: #ecfdf5;

  color: #047857;

  font-size: 13px;
  font-weight: 550;

  line-height: 1.6;

  animation: rpplProfileCardEnter 300ms ease;
}

.employee-profile-page
.employee-profile-success > svg {
  flex-shrink: 0;
}

/* =========================================
   ERROR MESSAGE
========================================= */

.employee-profile-page .employee-profile-error {
  display: flex;
  align-items: center;

  width: 100%;

  gap: 12px;

  margin: 0;
  padding: 14px 18px;

  border: 1px solid #fecdd3;
  border-left: 4px solid #e11d48;
  border-radius: 10px;

  background: #fff1f2;

  color: #be123c;

  font-size: 13px;
  font-weight: 550;

  line-height: 1.6;

  animation: rpplProfileCardEnter 300ms ease;
}

.employee-profile-page
.employee-profile-error > svg {
  flex-shrink: 0;
}

/* =========================================
   LOADING STATE
========================================= */

.employee-profile-page .employee-profile-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;

  width: 100%;
  min-height: 300px;

  gap: 16px;

  padding: 30px;

  border: 1px solid var(--pf-border);
  border-radius: 16px;

  background: var(--pf-surface);

  color: var(--pf-muted);

  font-size: 14px;

  box-shadow: var(--pf-shadow);
}

.employee-profile-page .profile-loading-icon {
  display: grid;
  place-items: center;

  width: 56px;
  height: 56px;

  border-radius: 16px;

  background: #eef2ff;

  color: var(--pf-primary);
}

.employee-profile-page .profile-spinning {
  animation: rpplProfileSpin 850ms linear infinite;
}

/* =========================================
   ACCESSIBILITY
========================================= */

.employee-profile-page
:is(button, input, a):focus-visible {
  outline: 3px solid rgba(99, 102, 241, 0.45);
  outline-offset: 3px;
}

.employee-profile-page button {
  -webkit-tap-highlight-color: transparent;
}

/* =========================================
   ANIMATIONS
========================================= */

@keyframes rpplProfilePageEnter {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes rpplProfileCardEnter {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes rpplProfileSpin {
  to {
    transform: rotate(360deg);
  }
}

/* =========================================
   LARGE DESKTOP
========================================= */

@media (min-width: 1600px) {

  .employee-profile-page .employee-profile-header {
    min-height: 175px;

    padding: 26px 30px;
  }

  .employee-profile-page .employee-profile-panel {
    padding: 25px 30px;
  }

  .employee-profile-page .employee-profile-grid {
    gap: 22px 28px;
  }
}

/* =========================================
   TABLET RESPONSIVE
========================================= */

@media (max-width: 1024px) {

  .employee-profile-page .employee-profile-header {
    padding: 22px;
  }

  .employee-profile-page .employee-profile-panel {
    padding: 22px;
  }

  .employee-profile-page .employee-profile-footer {
    padding: 18px 22px;
  }

  .employee-profile-page .employee-profile-grid {
    gap: 18px;
  }
}

/* =========================================
   SMALL TABLET
========================================= */

@media (max-width: 900px) {

  .employee-profile-page .employee-profile-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .employee-profile-page
  .employee-profile-footer-note {
    flex-basis: auto;
  }

  .employee-profile-page .employee-profile-actions {
    width: 100%;

    justify-content: flex-end;
  }
}

/* =========================================
   MOBILE RESPONSIVE
========================================= */

@media (max-width: 680px) {

  .employee-profile-page .profile-page-heading {
    margin-bottom: 16px;
  }

  .employee-profile-page .profile-page-heading h1 {
    font-size: 23px;
  }

  .employee-profile-page .profile-page-heading p {
    font-size: 12px;
  }

  .employee-profile-page .profile-heading-icon {
    width: 38px;
    height: 38px;
    min-width: 38px;
  }

  .employee-profile-page .employee-profile-container,
  .employee-profile-page .employee-profile-form {
    gap: 14px;
  }

  .employee-profile-page .employee-profile-header {
    min-height: auto;

    flex-direction: column;
    align-items: flex-start;

    gap: 16px;

    padding: 20px;

    border-radius: 15px;
  }

  .employee-profile-page .employee-profile-identity {
    flex: 0 1 auto;

    width: 100%;

    gap: 14px;
  }

  .employee-profile-page .employee-profile-avatar {
    width: 64px;
    height: 64px;
    min-width: 64px;

    border-radius: 18px;

    font-size: 24px;
  }

  .employee-profile-page .employee-profile-details h2 {
    font-size: 20px;
  }

  .employee-profile-page .employee-profile-details p {
    font-size: 12px;
  }

  .employee-profile-page .employee-profile-status {
    align-self: flex-start;

    font-size: 11px;
  }

  .employee-profile-page .employee-profile-panel {
    padding: 18px;

    border-radius: 14px;
  }

  .employee-profile-page .employee-profile-grid {
    grid-template-columns: minmax(0, 1fr);

    gap: 18px;
  }

  .employee-profile-page
  .employee-profile-section-heading {
    margin-bottom: 18px;
    padding-bottom: 14px;
  }

  .employee-profile-page
  .employee-profile-section-icon {
    width: 38px;
    height: 38px;
    min-width: 38px;
  }

  .employee-profile-page
  .employee-profile-section-heading h3 {
    font-size: 15px;
  }

  .employee-profile-page .employee-profile-footer {
    padding: 18px;
  }

  .employee-profile-page .employee-profile-actions {
    display: grid;

    grid-template-columns:
      repeat(2, minmax(0, 1fr));

    width: 100%;
  }

  .employee-profile-page .employee-profile-save,
  .employee-profile-page .employee-profile-cancel {
    width: 100%;
    min-width: 0;

    padding: 10px;
  }
}

/* =========================================
   SMALL MOBILE
========================================= */

@media (max-width: 400px) {

  .employee-profile-page .employee-profile-header,
  .employee-profile-page .employee-profile-panel,
  .employee-profile-page .employee-profile-footer {
    padding: 15px;
  }

  .employee-profile-page .employee-profile-details h2 {
    font-size: 18px;
  }

  .employee-profile-page .employee-profile-avatar {
    width: 56px;
    height: 56px;
    min-width: 56px;

    font-size: 21px;
  }

  .employee-profile-page .profile-heading-icon {
    display: none;
  }

  .employee-profile-page .employee-profile-actions {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* =========================================
   REDUCED MOTION
========================================= */

@media (prefers-reduced-motion: reduce) {

  .employee-profile-page,
  .employee-profile-page *,
  .employee-profile-page *::before,
  .employee-profile-page *::after {
    animation: none !important;
    transition: none !important;

    scroll-behavior: auto !important;
  }
}

`;

/* =========================================
   READ ONLY FIELD COMPONENT
========================================= */

function ReadOnlyField({
  id,
  label,
  value,
  icon: Icon,
}) {
  return (
    <div className="employee-profile-field">

      <label htmlFor={id}>

        {Icon && <Icon size={16} />}

        {label}

      </label>

      <div className="employee-profile-input-wrapper">

        <input
          id={id}
          type="text"
          value={value || "—"}
          readOnly
        />

        <Lock
          size={15}
          className="employee-profile-lock"
          aria-hidden="true"
        />

      </div>

    </div>
  );
}

/* =========================================
   SECTION HEADING COMPONENT
========================================= */

function SectionHeading({
  icon: Icon,
  title,
  description,
}) {
  return (
    <div className="employee-profile-section-heading">

      <div
        className="employee-profile-section-icon"
        aria-hidden="true"
      >

        <Icon size={21} />

      </div>

      <div>

        <h3>{title}</h3>

        <p>{description}</p>

      </div>

    </div>
  );
}

/* =========================================
   COMMON PROFILE COMPONENT

   ADMIN / MANAGER / AGENT / EMPLOYEE
========================================= */

export default function EmployeeProfile({
  user,
  onUserChange,
  onUserUpdate,
}) {

  /* =========================================
     PROFILE STATES
  ========================================= */

  const [fullName, setFullName] = useState(
    user?.full_name || ""
  );

  const [savedName, setSavedName] = useState(
    user?.full_name || ""
  );

  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState("");

  const [error, setError] = useState("");

  /* =========================================
     SYNCHRONIZE USER INFORMATION
  ========================================= */

  useEffect(() => {

    const name = user?.full_name || "";

    setFullName(name);

    setSavedName(name);

  }, [
    user?.id,
    user?.email,
    user?.full_name,
  ]);

  /* =========================================
     LOADING STATE
  ========================================= */

  if (!user) {
    return (
      <section className="employee-profile-page">

        <style>{profileStyles}</style>

        <div
          className="employee-profile-loading"
          role="status"
        >

          <div className="profile-loading-icon">

            <LoaderCircle
              size={28}
              className="profile-spinning"
            />

          </div>

          <span>Loading your profile...</span>

        </div>

      </section>
    );
  }

  /* =========================================
     ROLE INFORMATION
  ========================================= */

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  const roleLabel = getRoleLabel(role);

  /* =========================================
     PROFILE INITIALS
  ========================================= */

  const initials = (savedName || roleLabel)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name.charAt(0))
    .join("")
    .toUpperCase();

  /* =========================================
     CHECK PROFILE CHANGES
  ========================================= */

  const hasChanges =
    fullName.trim() !== savedName.trim();

  /* =========================================
     ACCOUNT STATUS
  ========================================= */

  const accountStatus =
    user.is_active === true
      ? "Active Account"
      : user.is_active === false
      ? "Inactive Account"
      : null;

  /* =========================================
     CANCEL PROFILE CHANGES
  ========================================= */

  function cancelChanges() {

    setFullName(savedName);

    setMessage("");

    setError("");
  }

  /* =========================================
     SAVE PROFILE
  ========================================= */

  async function saveProfile(event) {

    event.preventDefault();

    if (saving || !hasChanges) return;

    const name = fullName.trim();

    setMessage("");

    setError("");

    /* VALIDATE FULL NAME */

    if (!name) {

      setError("Enter your full name.");

      return;
    }

    if (name.length > 150) {

      setError(
        "Full name must not exceed 150 characters."
      );

      return;
    }

    setSaving(true);

    try {

      /* EXISTING ROLE BASED API */

      const endpoint =
        role === "employee"
          ? "/employee/profile"
          : "/profile";

      const { data } = await api.patch(
        endpoint,
        {
          full_name: name,
        }
      );

      /* SUPPORT BOTH API RESPONSE FORMATS */

      const profileData =
        data?.user || data || {};

      const updatedUser = {
        ...user,
        ...profileData,
        full_name: profileData.full_name || name,
      };

      /* UPDATE APPLICATION USER */

      const updateUser =
        onUserChange || onUserUpdate;

      if (typeof updateUser === "function") {

        updateUser(updatedUser);

      }

      setFullName(updatedUser.full_name);

      setSavedName(updatedUser.full_name);

      setMessage(
        "Your profile has been updated successfully."
      );

    } catch (err) {

      const detail =
        err.response?.data?.detail;

      setError(
        Array.isArray(detail)
          ? detail
              .map((entry) => entry.msg)
              .join(" ")
          : errorMessage(err) ||
              "Unable to update your profile."
      );

    } finally {

      setSaving(false);

    }
  }

  /* =========================================
     PROFILE PAGE
  ========================================= */

  return (
    <section className="employee-profile-page">

      <style>{profileStyles}</style>

      {/* =================================
          PAGE HEADING
      ================================= */}

      <div className="profile-page-heading">

        <div className="profile-heading-content">

          <h1>Profile Management</h1>

          <p>
            View and manage your personal and
            employment information.
          </p>

        </div>

        <div
          className="profile-heading-icon"
          aria-hidden="true"
        >

          <UserRound size={22} />

        </div>

      </div>

      {/* =================================
          FULL WIDTH PROFILE CONTAINER
      ================================= */}

      <div className="employee-profile-container">

        {/* =================================
            PROFILE HEADER
        ================================= */}

        <div className="employee-profile-header">

          <div className="employee-profile-identity">

            {/* PROFILE AVATAR */}

            <div className="employee-avatar-wrapper">

              <div
                className="employee-profile-avatar"
                aria-hidden="true"
              >

                {initials || roleLabel.charAt(0)}

              </div>

              {accountStatus && (

                <span
                  aria-hidden="true"
                  className={
                    `employee-avatar-status ${
                      user.is_active === false
                        ? "inactive"
                        : ""
                    }`
                  }
                />

              )}

            </div>

            {/* PROFILE DETAILS */}

            <div className="employee-profile-details">

              <div className="employee-profile-eyebrow">

                <Sparkles size={13} />

                RPPL USER PROFILE

              </div>

              <h2>
                {savedName || roleLabel}
              </h2>

              <p>

                <IdCard size={15} />

                {user.employee_id || "—"}

                {" · "}

                {user.department || "—"}

              </p>

              <p>

                <BriefcaseBusiness size={15} />

                {user.designation || roleLabel}

              </p>

              <span className="employee-profile-role-badge">

                <ShieldCheck size={13} />

                {roleLabel}

              </span>

            </div>

          </div>

          {/* ACCOUNT STATUS */}

          {accountStatus && (

            <div
              className={
                `employee-profile-status ${
                  user.is_active === false
                    ? "inactive"
                    : ""
                }`
              }
            >

              {user.is_active === false ? (

                <AlertCircle size={16} />

              ) : (

                <ShieldCheck size={16} />

              )}

              {accountStatus}

            </div>

          )}

        </div>

        {/* =================================
            SUCCESS MESSAGE
        ================================= */}

        {message && (

          <div
            className="employee-profile-success"
            role="status"
          >

            <CheckCircle2 size={20} />

            <span>{message}</span>

          </div>

        )}

        {/* =================================
            ERROR MESSAGE
        ================================= */}

        {error && (

          <div
            className="employee-profile-error"
            role="alert"
          >

            <AlertCircle size={20} />

            <span>{error}</span>

          </div>

        )}

        {/* =================================
            PROFILE FORM
        ================================= */}

        <form
          className="employee-profile-form"
          onSubmit={saveProfile}
          aria-busy={saving}
        >

          {/* ===============================
              PERSONAL INFORMATION
          =============================== */}

          <div className="employee-profile-panel">

            <SectionHeading
              icon={UserRound}
              title="Personal Information"
              description="Manage your basic profile details."
            />

            <div className="employee-profile-grid">

              {/* FULL NAME */}

              <div className="employee-profile-field">

                <label htmlFor="employee-full-name">

                  <UserRound size={16} />

                  Full Name

                </label>

                <div className="employee-profile-input-wrapper editable">

                  <input
                    id="employee-full-name"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    placeholder="Enter your full name"
                    aria-describedby="employee-name-hint"
                    onChange={(event) => {

                      setFullName(event.target.value);

                      setMessage("");

                      setError("");

                    }}
                    maxLength={150}
                    disabled={saving}
                    required
                  />

                  <Pencil
                    size={15}
                    className="employee-profile-edit-icon"
                    aria-hidden="true"
                  />

                </div>

                <p
                  id="employee-name-hint"
                  className="employee-profile-field-hint"
                >

                  <Pencil size={12} />

                  You can update your full name.

                </p>

              </div>

              {/* OFFICIAL EMAIL */}

              <ReadOnlyField
                id="employee-email"
                label="Official Email"
                value={user.email}
                icon={Mail}
              />

            </div>

          </div>

          {/* ===============================
              EMPLOYMENT INFORMATION
          =============================== */}

          <div className="employee-profile-panel">

            <SectionHeading
              icon={BriefcaseBusiness}
              title="Employment Information"
              description="Your official employment and account details."
            />

            <div className="employee-profile-grid">

              {/* EMPLOYEE ID */}

              <ReadOnlyField
                id="employee-id"
                label="Employee ID"
                value={user.employee_id}
                icon={IdCard}
              />

              {/* DEPARTMENT */}

              <ReadOnlyField
                id="employee-department"
                label="Department"
                value={user.department}
                icon={Building2}
              />

              {/* DESIGNATION */}

              <ReadOnlyField
                id="employee-designation"
                label="Designation"
                value={user.designation}
                icon={BriefcaseBusiness}
              />

              {/* ACCOUNT ROLE */}

              <ReadOnlyField
                id="employee-role"
                label="Account Role"
                value={roleLabel}
                icon={ShieldCheck}
              />

            </div>

          </div>

          {/* ===============================
              PROFILE FOOTER
          =============================== */}

          <div className="employee-profile-footer">

            <div className="employee-profile-footer-note">

              <span className="profile-footer-lock">

                <Lock size={17} />

              </span>

              <div>

                <span>
                  Official employment details can only
                  be updated by an administrator.
                </span>

                {hasChanges && (

                  <div
                    className="profile-unsaved-changes"
                    role="status"
                  >

                    You have unsaved changes

                  </div>

                )}

              </div>

            </div>

            {/* PROFILE ACTIONS */}

            <div className="employee-profile-actions">

              {/* CANCEL BUTTON */}

              <button
                type="button"
                className="employee-profile-cancel"
                onClick={cancelChanges}
                disabled={saving || !hasChanges}
              >

                <X size={16} />

                Cancel

              </button>

              {/* SAVE BUTTON */}

              <button
                type="submit"
                className="employee-profile-save"
                disabled={saving || !hasChanges}
                aria-busy={saving}
              >

                {saving ? (

                  <LoaderCircle
                    size={16}
                    className="profile-spinning"
                  />

                ) : (

                  <Save size={16} />

                )}

                {saving
                  ? "Saving..."
                  : "Save Profile"}

              </button>

            </div>

          </div>

        </form>

      </div>

    </section>
  );
}
