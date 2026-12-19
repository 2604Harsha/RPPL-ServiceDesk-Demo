import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  SlidersHorizontal,
  Ticket,
  Flag,
  ListChecks,
  Workflow,
  Clock,
  RefreshCw,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react";

import api from "../../api";

import "./ServiceManagement.css";

/* =========================================
   API ENDPOINT
========================================= */

const API_URL =
  "/admin/service-management/ticket-configurations";

/* =========================================
   TICKET TYPES
========================================= */

const TICKET_TYPES = [
  {
    name: "Incident",
    description: "System errors, failures and interruptions.",
  },
  {
    name: "Service Request",
    description: "Service, access and support requests.",
  },
];

/* =========================================
   TICKET PRIORITIES
========================================= */

const TICKET_PRIORITIES = [
  {
    name: "Critical",
    description: "Major business or system interruption.",
    color: "critical",
  },
  {
    name: "High",
    description: "Significant business impact.",
    color: "high",
  },
  {
    name: "Medium",
    description: "Normal support requirement.",
    color: "medium",
  },
  {
    name: "Low",
    description: "Minor issues and general requests.",
    color: "low",
  },
];

/* =========================================
   TICKET STATUSES
========================================= */

const TICKET_STATUSES = [
  {
    name: "New",
    description: "Ticket has been created.",
  },
  {
    name: "Assigned",
    description: "Ticket assigned to an agent.",
  },
  {
    name: "In Progress",
    description: "Agent is working on the ticket.",
  },
  {
    name: "Pending User",
    description: "Waiting for requester information.",
  },
  {
    name: "On Hold",
    description: "Ticket temporarily paused.",
  },
  {
    name: "Resolved",
    description: "Issue has been resolved.",
  },
  {
    name: "Closed",
    description: "Ticket lifecycle completed.",
  },
  {
    name: "Reopened",
    description: "Resolved or closed issue reopened.",
  },
  {
    name: "Archived",
    description: "Ticket retained for historical records.",
  },
];

/* =========================================
   CONFIGURATION CARDS
========================================= */

const CONFIGURATIONS = [
  {
    key: "ticket_types",
    title: "Ticket Types",
    description: "Incident and Service Request",
    icon: Ticket,
    defaultValue: [
      "Incident",
      "Service Request",
    ],
  },
  {
    key: "ticket_priorities",
    title: "Ticket Priorities",
    description: "Critical, High, Medium and Low",
    icon: Flag,
    defaultValue: [
      "Critical",
      "High",
      "Medium",
      "Low",
    ],
  },
  {
    key: "ticket_statuses",
    title: "Ticket Status",
    description: "Manage ticket lifecycle statuses",
    icon: ListChecks,
    defaultValue: TICKET_STATUSES.map(
      (item) => item.name
    ),
  },
  {
    key: "auto_assignment",
    title: "Auto Assignment",
    description: "Configure automatic ticket assignment",
    icon: Workflow,
    defaultValue: {
      enabled: false,
    },
  },
  {
    key: "auto_closure",
    title: "Auto Closure",
    description: "Configure automatic ticket closure",
    icon: Clock,
    defaultValue: {
      enabled: false,
      days: 7,
    },
  },
  {
    key: "reopen_ticket",
    title: "Reopen Configuration",
    description: "Manage ticket reopening rules",
    icon: RefreshCw,
    defaultValue: {
      enabled: true,
      days: 7,
    },
  },
];

/* =========================================
   ERROR MESSAGE
========================================= */

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => item.msg)
      .join(", ");
  }

  return (
    error?.message ||
    "Something went wrong. Please try again."
  );
}

/* =========================================
   CONFIGURATION LIST RESPONSE
========================================= */

function getConfigurationList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.configurations)) {
    return data.configurations;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  throw new Error(
    "Invalid ticket configuration API response."
  );
}

/* =========================================
   INITIAL CONFIGURATION VALUES
========================================= */

function getDraftValue(configuration, record) {
  const savedValue = record?.config_value;

  if (configuration.key === "ticket_types") {
    return Array.isArray(savedValue)
      ? TICKET_TYPES
          .map((item) => item.name)
          .filter(
            (name) =>
              name === "Service Request" ||
              savedValue.includes(name)
          )
      : [...configuration.defaultValue];
  }

  if (Array.isArray(configuration.defaultValue)) {
    return [...configuration.defaultValue];
  }

  return {
    ...configuration.defaultValue,
    ...(savedValue &&
    typeof savedValue === "object" &&
    !Array.isArray(savedValue)
      ? savedValue
      : {}),
  };
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function TicketConfiguration() {
  const dialogRef = useRef(null);

  const [configurations, setConfigurations] =
    useState([]);

  const [selected, setSelected] =
    useState(null);

  const [draft, setDraft] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const [formError, setFormError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [refreshCount, setRefreshCount] =
    useState(0);

  /* =========================================
     LOAD CONFIGURATIONS
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadConfigurations() {
      setLoading(true);
      setError("");

      try {
        const response = await api.get(
          API_URL,
          {
            params: {
              skip: 0,
              limit: 100,
            },
          }
        );

        const records = getConfigurationList(
          response.data
        );

        if (!cancelled) {
          setConfigurations(records);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadConfigurations();

    return () => {
      cancelled = true;
    };
  }, [refreshCount]);

  /* =========================================
     FIND CONFIGURATION
  ========================================= */

  function findConfiguration(key) {
    return configurations.find(
      (item) => item.config_key === key
    );
  }

  /* =========================================
     OPEN CONFIGURATION POPUP
  ========================================= */

  function openConfiguration(configuration) {
    const record = findConfiguration(
      configuration.key
    );

    setSelected(configuration);

    setDraft(
      getDraftValue(configuration, record)
    );

    setFormError("");
    setMessage("");
  }

  useEffect(() => {
    if (
      selected &&
      dialogRef.current &&
      !dialogRef.current.open
    ) {
      dialogRef.current.showModal();
    }
  }, [selected]);

  /* =========================================
     CLOSE POPUP
  ========================================= */

  function closeConfiguration() {
    if (saving) {
      return;
    }

    dialogRef.current?.close();

    setSelected(null);
    setDraft(null);
    setFormError("");
  }

  /* =========================================
     CHANGE TICKET TYPES
  ========================================= */

  function changeTicketType(type) {
    if (type === "Service Request") {
      return;
    }

    setDraft((previous) =>
      previous.includes(type)
        ? previous.filter(
            (item) => item !== type
          )
        : [...previous, type]
    );
  }

  /* =========================================
     CHANGE AUTOMATION SETTINGS
  ========================================= */

  function changeSetting(name, value) {
    setDraft((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  /* =========================================
     SAVE CONFIGURATION
  ========================================= */

  async function saveConfiguration(event) {
    event.preventDefault();

    if (!selected || saving) {
      return;
    }

    setFormError("");

    let configValue = draft;

    if (
      selected.key === "auto_closure" ||
      selected.key === "reopen_ticket"
    ) {
      const days = Number(draft.days);

      if (
        !Number.isInteger(days) ||
        days < 1 ||
        days > 365
      ) {
        setFormError(
          "Please enter a valid number of days between 1 and 365."
        );

        return;
      }

      configValue = {
        enabled: Boolean(draft.enabled),
        days,
      };
    }

    if (selected.key === "auto_assignment") {
      configValue = {
        enabled: Boolean(draft.enabled),
      };
    }

    const existing = findConfiguration(
      selected.key
    );

    const payload = {
      config_key: selected.key,
      config_name: selected.title,
      config_value: configValue,
      description: selected.description,
      is_active: true,
    };

    setSaving(true);

    try {
      if (existing?.id) {
        await api.put(
          `${API_URL}/${existing.id}`,
          payload
        );
      } else {
        await api.post(
          API_URL,
          payload
        );
      }

      setMessage(
        `${selected.title} saved successfully.`
      );

      dialogRef.current?.close();

      setSelected(null);
      setDraft(null);

      setLoading(true);

      setRefreshCount(
        (previous) => previous + 1
      );
    } catch (err) {
      setFormError(
        getErrorMessage(err)
      );
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     CONFIGURATION CARD STATUS
  ========================================= */

  function renderConfigurationStatus(item) {
    if (loading) {
      return (
        <span className="tc-status tc-status-default">
          Loading...
        </span>
      );
    }

    if (error) {
      return (
        <span className="tc-status tc-status-disabled">
          Unavailable
        </span>
      );
    }

    const record = findConfiguration(
      item.key
    );

    if (!record) {
      return (
        <span className="tc-status tc-status-default">
          Not Configured
        </span>
      );
    }

    if (!record.is_active) {
      return (
        <span className="tc-status tc-status-disabled">
          Inactive
        </span>
      );
    }

    if (
      typeof record.config_value?.enabled ===
      "boolean"
    ) {
      return (
        <span
          className={
            record.config_value.enabled
              ? "tc-status tc-status-enabled"
              : "tc-status tc-status-disabled"
          }
        >
          {record.config_value.enabled
            ? "Enabled"
            : "Disabled"}
        </span>
      );
    }

    return (
      <span className="tc-status tc-status-enabled">
        Configured
      </span>
    );
  }

  /* =========================================
     TICKET TYPES FORM
  ========================================= */

  function renderTicketTypes() {
    return (
      <div className="tc-setting-list">
        <div className="tc-section-title">
          Available Ticket Types
        </div>

        {TICKET_TYPES.map((item) => (
          <label
            className="tc-setting-row"
            key={item.name}
          >
            <input
              type="checkbox"
              checked={draft.includes(
                item.name
              )}
              disabled={
                saving ||
                item.name === "Service Request"
              }
              onChange={() =>
                changeTicketType(item.name)
              }
            />

            <div>
              <strong>{item.name}</strong>

              <p>{item.description}</p>
            </div>
          </label>
        ))}

        <div className="tc-info">
          <Info size={18} />

          <span>
            Service Request is a required system
            ticket type.
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     TICKET PRIORITIES FORM
  ========================================= */

  function renderTicketPriorities() {
    return (
      <div className="tc-setting-list">
        <div className="tc-section-title">
          Available Ticket Priorities
        </div>

        {TICKET_PRIORITIES.map((item) => (
          <div
            className="tc-setting-row"
            key={item.name}
          >
            <span
              className={`tc-priority tc-priority-${item.color}`}
            >
              {item.name}
            </span>

            <div>
              <p>{item.description}</p>
            </div>
          </div>
        ))}

        <div className="tc-info">
          <Info size={18} />

          <span>
            Standard priority levels are required
            by the ticket workflow and SLA
            configuration.
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     TICKET STATUS FORM
  ========================================= */

  function renderTicketStatuses() {
    return (
      <div className="tc-setting-list">
        <div className="tc-section-title">
          Ticket Lifecycle Statuses
        </div>

        {TICKET_STATUSES.map((item) => (
          <div
            className="tc-setting-row"
            key={item.name}
          >
            <CheckCircle2
              size={20}
              className="tc-check-icon"
            />

            <div>
              <strong>{item.name}</strong>

              <p>{item.description}</p>
            </div>
          </div>
        ))}

        <div className="tc-info">
          <Info size={18} />

          <span>
            System statuses are protected to avoid
            breaking existing tickets, reports
            and workflows.
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     AUTOMATION TOGGLE
  ========================================= */

  function renderToggle(title, description) {
    return (
      <label className="tc-toggle-row">
        <div>
          <strong>{title}</strong>

          <p>{description}</p>
        </div>

        <input
          type="checkbox"
          className="tc-switch"
          checked={Boolean(draft.enabled)}
          disabled={saving}
          onChange={(event) =>
            changeSetting(
              "enabled",
              event.target.checked
            )
          }
        />
      </label>
    );
  }

  /* =========================================
     AUTO ASSIGNMENT FORM
  ========================================= */

  function renderAutoAssignment() {
    return (
      <div className="tc-setting-list">

        {renderToggle(
          "Enable Auto Assignment",
          "Automatically assign new tickets to agents."
        )}

        <div className="tc-section-title">
          Assignment Rules
        </div>

        <div className="tc-setting-row">
          <CheckCircle2
            size={20}
            className="tc-check-icon"
          />

          <div>
            <strong>Department Based</strong>

            <p>
              Assign tickets to the relevant
              department.
            </p>
          </div>
        </div>

        <div className="tc-setting-row">
          <CheckCircle2
            size={20}
            className="tc-check-icon"
          />

          <div>
            <strong>Sub-Department Based</strong>

            <p>
              Match the correct SAP module:
              PS, MM, FI or PM.
            </p>
          </div>
        </div>

        <div className="tc-setting-row">
          <CheckCircle2
            size={20}
            className="tc-check-icon"
          />

          <div>
            <strong>Service Based Assignment</strong>

            <p>
              Use the active default agent
              configured in the Service Catalog.
            </p>
          </div>
        </div>

        <div className="tc-info">
          <Info size={18} />

          <span>
            If an eligible default agent is not
            available, the ticket should remain
            unassigned.
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     DAYS INPUT
  ========================================= */

  function renderDaysInput(label) {
    return (
      <div className="tc-field">
        <label htmlFor="tc-days">
          {label}
        </label>

        <div className="tc-input-group">
          <input
            id="tc-days"
            type="number"
            min="1"
            max="365"
            required
            disabled={
              saving || !draft.enabled
            }
            value={draft.days}
            onChange={(event) =>
              changeSetting(
                "days",
                event.target.value
              )
            }
          />

          <span>Days</span>
        </div>
      </div>
    );
  }

  /* =========================================
     AUTO CLOSURE FORM
  ========================================= */

  function renderAutoClosure() {
    return (
      <div className="tc-setting-list">

        {renderToggle(
          "Enable Auto Closure",
          "Automatically close resolved tickets."
        )}

        {renderDaysInput(
          "Close resolved tickets after"
        )}

        <div className="tc-info">
          <Info size={18} />

          <span>
            {draft.enabled
              ? `Resolved tickets become eligible
                 for automatic closure after
                 ${draft.days || 0} days.`
              : "Automatic ticket closure is disabled."}
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     REOPEN CONFIGURATION FORM
  ========================================= */

  function renderReopenConfiguration() {
    return (
      <div className="tc-setting-list">

        {renderToggle(
          "Allow Ticket Reopening",
          "Allow eligible resolved or closed tickets to reopen."
        )}

        {renderDaysInput(
          "Allowed reopening period"
        )}

        <div className="tc-info">
          <Info size={18} />

          <span>
            {draft.enabled
              ? `Tickets may be reopened within
                 ${draft.days || 0} days, subject to
                 the ticket workflow and user permissions.`
              : "Ticket reopening is disabled by configuration."}
          </span>
        </div>
      </div>
    );
  }

  /* =========================================
     RENDER SELECTED CONFIGURATION
  ========================================= */

  function renderConfigurationForm() {
    if (!selected || draft === null) {
      return null;
    }

    switch (selected.key) {
      case "ticket_types":
        return renderTicketTypes();

      case "ticket_priorities":
        return renderTicketPriorities();

      case "ticket_statuses":
        return renderTicketStatuses();

      case "auto_assignment":
        return renderAutoAssignment();

      case "auto_closure":
        return renderAutoClosure();

      case "reopen_ticket":
        return renderReopenConfiguration();

      default:
        return null;
    }
  }

  /* =========================================
     PAGE
  ========================================= */

  return (
    <section className="sm-page tc-page">

      {/* HEADER */}

      <div className="sm-header">
        <div className="sm-heading">

          <div className="sm-icon">
            <SlidersHorizontal size={25} />
          </div>

          <div>
            <h1>Ticket Configuration</h1>

            <p>
              Configure ticket settings,
              priorities and workflows.
            </p>
          </div>

        </div>

        <button
          type="button"
          className="tc-refresh-button"
          disabled={loading || saving}
          onClick={() =>
            setRefreshCount(
              (previous) => previous + 1
            )
          }
        >
          <RefreshCw
            size={16}
            className={
              loading ? "tc-spin" : ""
            }
          />

          Refresh
        </button>
      </div>

      {/* SUCCESS MESSAGE */}

      {message && (
        <div
          className="tc-message tc-success"
          role="status"
        >
          <CheckCircle2 size={19} />

          <span>{message}</span>

          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setMessage("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <div
          className="tc-message tc-error"
          role="alert"
        >
          <AlertCircle size={19} />

          <span>{error}</span>

          <button
            type="button"
            onClick={() =>
              setRefreshCount(
                (previous) => previous + 1
              )
            }
          >
            Retry
          </button>
        </div>
      )}

      {/* CONFIGURATION CARDS */}

      <div className="sm-config-grid">

        {CONFIGURATIONS.map((item) => {
          const Icon = item.icon;

          return (
            <div
              className="sm-config-card"
              key={item.key}
            >

              <div className="tc-card-top">

                <div className="sm-icon">
                  <Icon size={23} />
                </div>

                {renderConfigurationStatus(
                  item
                )}

              </div>

              <h3>{item.title}</h3>

              <p>{item.description}</p>

              <button
                type="button"
                className="sm-secondary-button tc-configure-button"
                disabled={
                  loading ||
                  saving ||
                  Boolean(error)
                }
                onClick={() =>
                  openConfiguration(item)
                }
              >
                Configure
              </button>

            </div>
          );
        })}

      </div>

      {/* CONFIGURATION POPUP */}

      <dialog
        ref={dialogRef}
        className="tc-dialog"
        aria-labelledby="tc-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeConfiguration();
        }}
        onClose={() => {
          setSelected(null);
          setDraft(null);
          setFormError("");
        }}
      >

        {selected && draft !== null && (
          <form onSubmit={saveConfiguration}>

            <div className="tc-dialog-header">

              <div className="tc-dialog-icon">
                {React.createElement(
                  selected.icon,
                  { size: 24 }
                )}
              </div>

              <div>
                <h2 id="tc-dialog-title">
                  {selected.title}
                </h2>

                <p>{selected.description}</p>
              </div>

              <button
                type="button"
                className="tc-close-button"
                aria-label="Close configuration"
                disabled={saving}
                onClick={closeConfiguration}
              >
                <X size={21} />
              </button>

            </div>

            <div className="tc-dialog-body">

              {formError && (
                <div
                  className="tc-message tc-error"
                  role="alert"
                >
                  <AlertCircle size={18} />

                  <span>{formError}</span>
                </div>
              )}

              {renderConfigurationForm()}

            </div>

            <div className="tc-dialog-footer">

              <button
                type="button"
                className="tc-cancel-button"
                disabled={saving}
                onClick={closeConfiguration}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="tc-save-button"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw
                    size={17}
                    className="tc-spin"
                  />
                ) : (
                  <Save size={17} />
                )}

                {saving
                  ? "Saving..."
                  : "Save Configuration"}
              </button>

            </div>

          </form>
        )}

      </dialog>

    </section>
  );
}