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
   PREMIUM PROFILE CSS
========================================= */

const profileStyles = `

  /* =========================================
     DESIGN TOKENS
  ========================================= */

  .employee-profile-page {
    --pf-primary: #4f46e5;
    --pf-secondary: #8b5cf6;
    --pf-accent: #0891b2;

    --pf-navy: #0b1426;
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

    --pf-surface: rgba(255, 255, 255, 0.84);

    --pf-shadow:
      0 8px 25px rgba(15, 23, 42, 0.05),
      0 2px 6px rgba(15, 23, 42, 0.03);

    --pf-hover-shadow:
      0 18px 45px rgba(79, 70, 229, 0.09),
      0 5px 15px rgba(15, 23, 42, 0.04);

    --pf-ease: cubic-bezier(0.22, 1, 0.36, 1);

    --pf-transition:
      280ms cubic-bezier(0.22, 1, 0.36, 1);

    width: 100%;
    min-width: 0;

    color: var(--pf-text);

    animation: rpplProfilePageEnter
      550ms var(--pf-ease) backwards;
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
    flex-wrap: wrap;

    gap: 16px;
    margin-bottom: 25px;
  }

  .employee-profile-page .profile-heading-content {
    min-width: 0;
  }

  .employee-profile-page .profile-page-heading h1 {
    margin: 0 0 7px;

    color: var(--pf-heading);

    font-size: clamp(25px, 3vw, 32px);
    font-weight: 800;
    letter-spacing: -0.045em;
    line-height: 1.25;
  }

  .employee-profile-page .profile-page-heading p {
    margin: 0;

    color: var(--pf-muted);

    font-size: 13px;
    line-height: 1.7;
  }

  .employee-profile-page .profile-heading-icon {
    display: grid;
    place-items: center;

    width: 48px;
    height: 48px;

    border: 1px solid rgba(99, 102, 241, 0.14);
    border-radius: 15px;

    background: linear-gradient(
      145deg,
      #eef2ff,
      #ede9fe
    );

    color: var(--pf-primary);

    box-shadow: var(--pf-shadow);

    transition:
      transform var(--pf-transition),
      box-shadow var(--pf-transition);
  }

  /* =========================================
     MAIN PROFILE CONTAINER
  ========================================= */

  .employee-profile-page .employee-profile-container {
    display: flex;
    flex-direction: column;

    gap: 22px;

    width: 100%;
    max-width: 1400px;
    min-width: 0;

    margin: 0 auto;
  }

  /* =========================================
     PREMIUM PROFILE HEADER
  ========================================= */

  .employee-profile-page .employee-profile-header {
    position: relative;
    isolation: isolate;
    overflow: hidden;

    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;

    gap: 24px;

    min-height: 195px;
    padding: clamp(25px, 3vw, 38px);

    border: 1px solid rgba(165, 180, 252, 0.2);
    border-radius: 24px;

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
      0 18px 45px rgba(15, 23, 42, 0.16),
      0 5px 15px rgba(79, 70, 229, 0.08);

    animation: rpplProfileHeaderEnter
      650ms var(--pf-ease) backwards;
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

    animation: rpplProfileAmbient
      10s ease-in-out infinite alternate;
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

    gap: 25px;

    min-width: 0;
  }

  /* =========================================
     PROFILE AVATAR
  ========================================= */

  .employee-profile-page .employee-avatar-wrapper {
    position: relative;

    flex-shrink: 0;
  }

  .employee-profile-page .employee-profile-avatar {
    position: relative;

    display: grid;
    place-items: center;

    width: 98px;
    height: 98px;
    min-width: 98px;

    border: 3px solid rgba(255, 255, 255, 0.3);
    border-radius: 28px;

    background: linear-gradient(
      145deg,
      #818cf8,
      #4f46e5 55%,
      #7c3aed
    );

    color: #ffffff;

    font-size: 34px;
    font-weight: 800;
    letter-spacing: -0.04em;

    box-shadow:
      0 12px 30px rgba(0, 0, 0, 0.2),
      inset 0 1px 0 rgba(255, 255, 255, 0.25);

    transition:
      transform var(--pf-transition),
      box-shadow var(--pf-transition);

    animation: rpplProfileAvatarEnter
      750ms var(--pf-ease) backwards;
  }

  .employee-profile-page .employee-avatar-status {
    position: absolute;

    right: -3px;
    bottom: -3px;

    width: 21px;
    height: 21px;

    border: 4px solid #1e1b4b;
    border-radius: 50%;

    background: #34d399;

    box-shadow: 0 0 14px rgba(52, 211, 153, 0.5);
  }

  .employee-profile-page
  .employee-avatar-status.inactive {
    background: #fb7185;

    box-shadow: 0 0 14px rgba(251, 113, 133, 0.4);
  }

  /* =========================================
     PROFILE INFORMATION
  ========================================= */

  .employee-profile-page .employee-profile-details {
    min-width: 0;
  }

  .employee-profile-page .employee-profile-eyebrow {
    display: flex;
    align-items: center;

    gap: 6px;

    margin-bottom: 9px;

    color: #c7d2fe;

    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .employee-profile-page .employee-profile-details h2 {
    margin: 0 0 10px;

    color: #ffffff;

    font-size: clamp(23px, 3vw, 32px);
    font-weight: 750;
    letter-spacing: -0.04em;

    overflow-wrap: anywhere;
  }

  .employee-profile-page .employee-profile-details p {
    display: flex;
    align-items: center;
    flex-wrap: wrap;

    gap: 7px;

    margin: 7px 0;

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

  .employee-profile-page .employee-profile-role-badge {
    display: inline-flex;
    align-items: center;

    gap: 6px;

    margin-top: 9px;
    padding: 6px 11px;

    border: 1px solid rgba(199, 210, 254, 0.25);
    border-radius: 8px;

    background: rgba(165, 180, 252, 0.13);

    color: #e0e7ff;

    font-size: 11px;
    font-weight: 650;

    backdrop-filter: blur(10px);
  }

  /* =========================================
     ACCOUNT STATUS
  ========================================= */

  .employee-profile-page .employee-profile-status {
    display: inline-flex;
    align-items: center;

    gap: 8px;

    flex-shrink: 0;

    padding: 10px 15px;

    border: 1px solid rgba(52, 211, 153, 0.3);
    border-radius: 12px;

    background: rgba(52, 211, 153, 0.13);

    color: #a7f3d0;

    font-size: 12px;
    font-weight: 650;

    white-space: nowrap;

    backdrop-filter: blur(12px);

    transition:
      transform var(--pf-transition),
      background var(--pf-transition);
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

    gap: 22px;

    width: 100%;
    min-width: 0;

    margin: 0;
    padding: 0;
  }

  /* =========================================
     GLASS INFORMATION CARDS
  ========================================= */

  .employee-profile-page .employee-profile-panel {
    position: relative;
    isolation: isolate;
    overflow: hidden;

    width: 100%;
    max-width: none;
    min-width: 0;

    margin: 0;
    padding: clamp(20px, 3vw, 30px);

    border: 1px solid var(--pf-border);
    border-radius: 20px;

    background: var(--pf-surface);

    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);

    box-shadow: var(--pf-shadow);

    transition:
      transform var(--pf-transition),
      box-shadow var(--pf-transition),
      border-color var(--pf-transition);

    animation: rpplProfileCardEnter
      600ms var(--pf-ease) backwards;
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
    animation-delay: 80ms;
  }

  .employee-profile-page
  .employee-profile-panel:nth-child(2) {
    animation-delay: 160ms;
  }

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

    gap: 14px;

    padding-bottom: 20px;
    margin-bottom: 25px;

    border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  }

  .employee-profile-page
  .employee-profile-section-icon {
    display: grid;
    place-items: center;

    width: 46px;
    height: 46px;
    min-width: 46px;

    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 14px;

    background: linear-gradient(
      145deg,
      #eef2ff,
      #e0e7ff
    );

    color: var(--pf-primary);

    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.07);

    transition:
      transform var(--pf-transition),
      box-shadow var(--pf-transition);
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
    margin: 0 0 5px;

    color: var(--pf-heading);

    font-size: 17px;
    font-weight: 750;
    letter-spacing: -0.025em;
  }

  .employee-profile-page
  .employee-profile-section-heading p {
    margin: 0;

    color: var(--pf-muted);

    font-size: 12px;
    line-height: 1.6;
  }

  /* =========================================
     PROFILE GRID
  ========================================= */

  .employee-profile-page .employee-profile-grid {
    display: grid;

    grid-template-columns:
      repeat(2, minmax(0, 1fr));

    gap: 24px 28px;

    align-items: start;
  }

  .employee-profile-page .employee-profile-field {
    display: flex;
    flex-direction: column;

    gap: 9px;

    min-width: 0;

    animation: rpplProfileFieldEnter
      500ms var(--pf-ease) backwards;
  }

  .employee-profile-page
  .employee-profile-field:nth-child(2) {
    animation-delay: 60ms;
  }

  .employee-profile-page
  .employee-profile-field:nth-child(3) {
    animation-delay: 120ms;
  }

  .employee-profile-page
  .employee-profile-field:nth-child(4) {
    animation-delay: 180ms;
  }

  /* =========================================
     FIELD LABELS
  ========================================= */

  .employee-profile-page
  .employee-profile-field label {
    display: flex;
    align-items: center;

    gap: 8px;

    margin: 0;

    color: var(--pf-heading);

    font-size: 13px;
    font-weight: 650;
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

    width: 100%;
    min-width: 0;
  }

  /* =========================================
     MODERN INPUT FIELDS
  ========================================= */

  .employee-profile-page
  .employee-profile-input-wrapper input {
    display: block;

    width: 100%;
    min-width: 0;
    height: 49px;

    margin: 0;
    padding: 12px 15px;

    border: 1px solid #cbd5e1;
    border-radius: 11px;

    outline: none;

    background: #ffffff;

    color: #111827;

    font-family: inherit;
    font-size: 14px;
    font-weight: 500;

    color-scheme: light;

    box-shadow:
      0 2px 5px rgba(15, 23, 42, 0.025);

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
      0 0 0 4px rgba(79, 70, 229, 0.1),
      0 4px 12px rgba(79, 70, 229, 0.05);
  }

  .employee-profile-page
  .employee-profile-input-wrapper
  input:disabled {
    opacity: 0.7;

    cursor: not-allowed;
  }

  /* =========================================
     EDITABLE FIELD
  ========================================= */

  .employee-profile-page
  .employee-profile-input-wrapper.editable input {
    padding-right: 43px;
  }

  .employee-profile-page
  .employee-profile-edit-icon {
    position: absolute;

    top: 50%;
    right: 15px;

    transform: translateY(-50%);

    color: #818cf8;

    pointer-events: none;

    transition: color var(--pf-transition);
  }

  .employee-profile-page
  .employee-profile-input-wrapper:focus-within
  .employee-profile-edit-icon {
    color: var(--pf-primary);
  }

  /* =========================================
     READ ONLY FIELDS
  ========================================= */

  .employee-profile-page
  .employee-profile-input-wrapper input[readonly] {
    padding-right: 43px;

    border-color: #e2e8f0;

    background: linear-gradient(
      145deg,
      #f8fafc,
      #f1f5f9
    );

    color: #475569;

    box-shadow: none;
  }

  .employee-profile-page
  .employee-profile-input-wrapper
  input[readonly]:focus {
    border-color: #a5b4fc;

    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.08);
  }

  .employee-profile-page .employee-profile-lock {
    position: absolute;

    top: 50%;
    right: 15px;

    transform: translateY(-50%);

    color: #94a3b8;

    pointer-events: none;
  }

  /* =========================================
     FIELD HINT
  ========================================= */

  .employee-profile-page
  .employee-profile-field-hint {
    display: flex;
    align-items: center;

    gap: 6px;

    margin: 0;

    color: var(--pf-muted);

    font-size: 11px;
    line-height: 1.6;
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

    gap: 20px;

    padding: 21px 25px;

    border: 1px solid var(--pf-border);
    border-radius: 17px;

    background: var(--pf-surface);

    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);

    box-shadow: var(--pf-shadow);

    animation: rpplProfileCardEnter
      600ms var(--pf-ease) 240ms backwards;
  }

  .employee-profile-page
  .employee-profile-footer-note {
    display: flex;
    align-items: center;

    flex: 1 1 280px;

    gap: 12px;

    min-width: 0;

    color: var(--pf-muted);

    font-size: 12px;
    line-height: 1.65;
  }

  .employee-profile-page .profile-footer-lock {
    display: grid;
    place-items: center;

    width: 36px;
    height: 36px;

    flex-shrink: 0;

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

    gap: 12px;
  }

  /* =========================================
     COMMON BUTTON STYLES
  ========================================= */

  .employee-profile-page .employee-profile-save,
  .employee-profile-page .employee-profile-cancel {
    position: relative;
    isolation: isolate;
    overflow: hidden;

    display: inline-flex;
    align-items: center;
    justify-content: center;

    gap: 8px;

    width: auto;
    min-height: 45px;

    padding: 11px 21px;

    border-radius: 11px;

    font-family: inherit;
    font-size: 13px;
    font-weight: 650;

    cursor: pointer;

    transition:
      transform var(--pf-transition),
      box-shadow var(--pf-transition),
      background var(--pf-transition),
      color var(--pf-transition),
      border-color var(--pf-transition),
      opacity var(--pf-transition);
  }

  /* =========================================
     SAVE BUTTON
  ========================================= */

  .employee-profile-page .employee-profile-save {
    border: 1px solid transparent;

    background: var(--pf-gradient);

    color: #ffffff;

    box-shadow:
      0 6px 16px rgba(79, 70, 229, 0.22),
      inset 0 1px 0 rgba(255, 255, 255, 0.15);
  }

  .employee-profile-page
  .employee-profile-save::before {
    content: "";

    position: absolute;
    z-index: -1;

    top: 0;
    left: -100%;

    width: 65%;
    height: 100%;

    transform: skewX(-25deg);

    background: linear-gradient(
      90deg,
      transparent,
      rgba(255, 255, 255, 0.22),
      transparent
    );

    transition: left 650ms var(--pf-ease);

    pointer-events: none;
  }

  .employee-profile-page
  .employee-profile-save:hover:not(:disabled) {
    background: linear-gradient(
      135deg,
      #4338ca,
      #6d28d9
    );

    box-shadow: 0 10px 24px rgba(79, 70, 229, 0.3);
  }

  .employee-profile-page
  .employee-profile-save:hover:not(:disabled)::before {
    left: 145%;
  }

  /* =========================================
     CANCEL BUTTON
  ========================================= */

  .employee-profile-page .employee-profile-cancel {
    border: 1px solid #cbd5e1;

    background: #ffffff;

    color: var(--pf-text);

    box-shadow: 0 2px 5px rgba(15, 23, 42, 0.025);
  }

  .employee-profile-page
  .employee-profile-cancel:hover:not(:disabled) {
    border-color: #fda4af;

    background: #fff1f2;

    color: var(--pf-danger);
  }

  /* =========================================
     BUTTON ACTIVE / DISABLED
  ========================================= */

  .employee-profile-page
  .employee-profile-actions
  button:active:not(:disabled) {
    transform: scale(0.97);
  }

  .employee-profile-page
  .employee-profile-actions button:disabled {
    opacity: 0.48;

    cursor: not-allowed;

    box-shadow: none;

    transform: none;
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

    gap: 12px;

    padding: 15px 18px;

    border: 1px solid #a7f3d0;
    border-left: 4px solid #10b981;
    border-radius: 12px;

    background: linear-gradient(
      135deg,
      #ecfdf5,
      #f0fdf4
    );

    color: #047857;

    font-size: 13px;
    font-weight: 550;
    line-height: 1.6;

    box-shadow: 0 5px 15px rgba(5, 150, 105, 0.05);

    animation: rpplProfileSuccessEnter
      450ms var(--pf-ease) backwards;
  }

  .employee-profile-page
  .employee-profile-success > svg {
    flex-shrink: 0;

    animation: rpplProfileAvatarEnter
      500ms var(--pf-ease);
  }

  /* =========================================
     ERROR MESSAGE
  ========================================= */

  .employee-profile-page .employee-profile-error {
    display: flex;
    align-items: center;

    gap: 12px;

    padding: 15px 18px;

    border: 1px solid #fecdd3;
    border-left: 4px solid #e11d48;
    border-radius: 12px;

    background: linear-gradient(
      135deg,
      #fff1f2,
      #fff7f7
    );

    color: #be123c;

    font-size: 13px;
    font-weight: 550;
    line-height: 1.6;

    animation: rpplProfileErrorShake
      350ms ease;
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

    gap: 16px;

    min-height: 320px;

    padding: 35px;

    border: 1px solid var(--pf-border);
    border-radius: 20px;

    background: var(--pf-surface);

    color: var(--pf-muted);

    font-size: 14px;

    box-shadow: var(--pf-shadow);
  }

  .employee-profile-page .profile-loading-icon {
    display: grid;
    place-items: center;

    width: 60px;
    height: 60px;

    border-radius: 18px;

    background: #eef2ff;

    color: var(--pf-primary);
  }

  .employee-profile-page .profile-spinning {
    animation: rpplProfileSpin
      850ms linear infinite;
  }

  /* =========================================
     KEYBOARD ACCESSIBILITY
  ========================================= */

  .employee-profile-page
  :is(button, input, a):focus-visible {
    outline: 3px solid rgba(99, 102, 241, 0.55);
    outline-offset: 3px;
  }

  .employee-profile-page button {
    -webkit-tap-highlight-color: transparent;
  }

  /* =========================================
     DESKTOP HOVER & 3D EFFECTS
  ========================================= */

  @media (hover: hover) and (pointer: fine) {

    .employee-profile-page
    .profile-heading-icon:hover {
      transform: translateY(-3px) rotate(-5deg);

      box-shadow: var(--pf-hover-shadow);
    }

    .employee-profile-page
    .employee-profile-avatar:hover {
      transform:
        perspective(700px)
        translateY(-4px)
        rotateY(-9deg)
        rotateX(5deg)
        scale(1.035);

      box-shadow:
        0 18px 35px rgba(0, 0, 0, 0.25),
        0 0 25px rgba(129, 140, 248, 0.25);
    }

    .employee-profile-page
    .employee-profile-panel:hover {
      transform: translateY(-3px);

      border-color: rgba(99, 102, 241, 0.22);

      box-shadow: var(--pf-hover-shadow);
    }

    .employee-profile-page
    .employee-profile-panel:focus-within {
      transform: none;
    }

    .employee-profile-page
    .employee-profile-panel:hover
    .employee-profile-section-icon {
      transform: translateY(-2px) rotate(-4deg);
    }

    .employee-profile-page
    .employee-profile-status:hover {
      transform: translateY(-2px);
    }

    .employee-profile-page
    .employee-profile-actions
    button:hover:not(:disabled) {
      transform: translateY(-2px);
    }

    .employee-profile-page
    .employee-profile-actions
    button:active:not(:disabled) {
      transform: scale(0.97);
    }
  }

  /* =========================================
     ANIMATION KEYFRAMES
  ========================================= */

  @keyframes rpplProfilePageEnter {
    from {
      opacity: 0;
      transform: translateY(12px);
    }

    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes rpplProfileHeaderEnter {
    from {
      opacity: 0;

      transform:
        perspective(1200px)
        translateY(18px)
        rotateX(-3deg);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rpplProfileCardEnter {
    from {
      opacity: 0;

      transform:
        translateY(16px)
        scale(0.985);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rpplProfileFieldEnter {
    from {
      opacity: 0;
      transform: translateY(7px);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rpplProfileAvatarEnter {
    from {
      opacity: 0;

      transform:
        scale(0.8)
        rotate(-8deg);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rpplProfileAmbient {
    from {
      transform: translate(0, 0);
    }

    to {
      transform: translate(-45px, 35px);
    }
  }

  @keyframes rpplProfileSuccessEnter {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rpplProfileErrorShake {
    0%, 100% {
      transform: translateX(0);
    }

    25% {
      transform: translateX(-4px);
    }

    50% {
      transform: translateX(4px);
    }

    75% {
      transform: translateX(-2px);
    }
  }

  @keyframes rpplProfileSpin {
    to {
      transform: rotate(360deg);
    }
  }

  /* =========================================
     LARGE SCREEN RESPONSIVE
  ========================================= */

  @media (min-width: 1600px) {

    .employee-profile-page
    .employee-profile-header {
      min-height: 220px;
      padding: 40px;
    }

    .employee-profile-page
    .employee-profile-panel {
      padding: 32px;
    }

    .employee-profile-page
    .employee-profile-grid {
      gap: 28px 32px;
    }
  }

  /* =========================================
     TABLET RESPONSIVE
  ========================================= */

  @media (max-width: 1024px) {

    .employee-profile-page
    .employee-profile-header {
      padding: 26px;
    }

    .employee-profile-page
    .employee-profile-grid {
      gap: 20px;
    }

    .employee-profile-page
    .employee-profile-panel {
      padding: 23px;
    }
  }

  @media (max-width: 900px) {

    .employee-profile-page
    .employee-profile-footer {
      align-items: stretch;
      flex-direction: column;
    }

    .employee-profile-page
    .employee-profile-footer-note {
      flex-basis: auto;
    }

    .employee-profile-page
    .employee-profile-actions {
      width: 100%;
    }
  }

  /* =========================================
     MOBILE RESPONSIVE
  ========================================= */

  @media (max-width: 680px) {

    .employee-profile-page
    .profile-page-heading {
      margin-bottom: 18px;
    }

    .employee-profile-page
    .profile-page-heading h1 {
      font-size: 24px;
    }

    .employee-profile-page
    .profile-heading-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
    }

    .employee-profile-page
    .employee-profile-container,
    .employee-profile-page
    .employee-profile-form {
      gap: 16px;
    }

    .employee-profile-page
    .employee-profile-header {
      min-height: auto;

      gap: 20px;

      padding: 22px;

      border-radius: 19px;
    }

    .employee-profile-page
    .employee-profile-identity {
      flex-basis: 100%;

      gap: 15px;
    }

    .employee-profile-page
    .employee-profile-avatar {
      width: 70px;
      height: 70px;
      min-width: 70px;

      border-radius: 20px;

      font-size: 25px;
    }

    .employee-profile-page
    .employee-profile-details h2 {
      font-size: 21px;
    }

    .employee-profile-page
    .employee-profile-details p {
      font-size: 12px;
    }

    .employee-profile-page
    .employee-profile-status {
      padding: 8px 12px;

      font-size: 11px;
    }

    .employee-profile-page
    .employee-profile-panel {
      padding: 19px;

      border-radius: 16px;
    }

    .employee-profile-page
    .employee-profile-grid {
      grid-template-columns: minmax(0, 1fr);

      gap: 20px;
    }

    .employee-profile-page
    .employee-profile-section-heading {
      gap: 11px;

      margin-bottom: 20px;
      padding-bottom: 17px;
    }

    .employee-profile-page
    .employee-profile-section-icon {
      width: 40px;
      height: 40px;
      min-width: 40px;

      border-radius: 12px;
    }

    .employee-profile-page
    .employee-profile-section-heading h3 {
      font-size: 15px;
    }

    .employee-profile-page
    .employee-profile-footer {
      padding: 18px;
    }

    .employee-profile-page
    .employee-profile-actions {
      display: grid;

      grid-template-columns:
        repeat(2, minmax(0, 1fr));
    }

    .employee-profile-page
    .employee-profile-actions button {
      width: 100%;

      padding: 10px;
    }
  }

  /* =========================================
     SMALL MOBILE
  ========================================= */

  @media (max-width: 400px) {

    .employee-profile-page
    .employee-profile-header {
      padding: 18px;
    }

    .employee-profile-page
    .employee-profile-avatar {
      width: 60px;
      height: 60px;
      min-width: 60px;

      border-radius: 17px;

      font-size: 22px;
    }

    .employee-profile-page
    .employee-profile-identity {
      gap: 12px;
    }

    .employee-profile-page
    .employee-profile-details h2 {
      font-size: 18px;
    }

    .employee-profile-page
    .employee-profile-panel {
      padding: 16px;
    }

    .employee-profile-page
    .employee-profile-input-wrapper input {
      font-size: 13px;
    }

    .employee-profile-page
    .profile-heading-icon {
      display: none;
    }
  }

  /* =========================================
     GLASSMORPHISM FALLBACK
  ========================================= */

  @supports not (backdrop-filter: blur(10px)) {

    .employee-profile-page
    .employee-profile-panel,

    .employee-profile-page
    .employee-profile-footer,

    .employee-profile-page
    .employee-profile-loading {
      background: #ffffff;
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
   READ ONLY FIELD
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
   SECTION HEADING
========================================= */

function SectionHeading({
  icon: Icon,
  title,
  description,
}) {
  return (
    <div className="employee-profile-section-heading">

      <div className="employee-profile-section-icon">

        <Icon size={22} />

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
     CANCEL CHANGES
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

          <UserRound size={23} />

        </div>

      </div>

      <div className="employee-profile-container">

        {/* =================================
            PREMIUM PROFILE HEADER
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

                <AlertCircle size={17} />

              ) : (

                <ShieldCheck size={17} />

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

            <CheckCircle2 size={21} />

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

            <AlertCircle size={21} />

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
              PROFILE ACTIONS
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

            <div className="employee-profile-actions">

              {/* CANCEL BUTTON */}

              <button
                type="button"
                className="employee-profile-cancel"
                onClick={cancelChanges}
                disabled={saving || !hasChanges}
              >

                <X size={17} />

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
                    size={17}
                    className="profile-spinning"
                  />

                ) : (

                  <Save size={17} />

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