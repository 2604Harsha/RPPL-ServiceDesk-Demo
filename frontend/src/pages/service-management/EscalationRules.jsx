import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  GitBranch,
  UserRound,
  Users,
  ShieldCheck,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Power,
  Mail,
  Bell,
  X,
  Save,
  Info,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

import api from "../../api";

import "./ServiceManagement.css";

/* =========================================
   API ENDPOINTS
========================================= */

const BASE_URL =
  "/admin/service-management";

const RULES_URL =
  `${BASE_URL}/escalation-rules`;

/* =========================================
   PRIORITIES
========================================= */

const PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

/* =========================================
   ESCALATION LEVELS
========================================= */

const LEVELS = [
  {
    level: 1,
    title: "Assigned Agent",
    description: "50% of SLA time consumed",
    role: "agent",
    trigger_type: "SLA_PERCENTAGE",
    trigger_percentage: "50",
    icon: UserRound,
  },
  {
    level: 2,
    title: "Department Manager",
    description: "80% of SLA time consumed",
    role: "manager",
    trigger_type: "SLA_PERCENTAGE",
    trigger_percentage: "80",
    icon: Users,
  },
  {
    level: 3,
    title: "Administrator",
    description: "SLA breached",
    role: "admin",
    trigger_type: "SLA_BREACH",
    trigger_percentage: "",
    icon: ShieldCheck,
  },
];

/* =========================================
   ROLE LABELS
========================================= */

const ROLE_LABELS = {
  agent: "Assigned Agent",
  manager: "Department Manager",
  admin: "Administrator",
};

/* =========================================
   INITIAL FORM
========================================= */

const INITIAL_FORM = {
  rule_name: "",
  department_id: "",
  sub_department_id: "",
  priority: "",
  escalation_level: "1",
  trigger_type: "SLA_PERCENTAGE",
  trigger_percentage: "50",
  escalate_to_role: "agent",
  email_notification: true,
  in_app_notification: true,
  is_active: true,
};

/* =========================================
   ERROR MESSAGE
========================================= */

function getErrorMessage(error) {
  const detail =
    error?.response?.data?.detail;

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
   GET API LIST
========================================= */

function getRuleList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.rules)) {
    return data.rules;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  throw new Error(
    "Invalid escalation rules API response."
  );
}

/* =========================================
   LOAD ALL RULES
========================================= */

async function loadAllRules() {
  const result = [];

  const limit = 100;

  let skip = 0;

  while (true) {
    const response = await api.get(
      RULES_URL,
      {
        params: {
          skip,
          limit,
        },
      }
    );

    const records = getRuleList(
      response.data
    );

    result.push(...records);

    if (records.length < limit) {
      break;
    }

    skip += limit;
  }

  return result;
}

/* =========================================
   FORMAT TRIGGER CONDITION
========================================= */

function getTriggerLabel(rule) {
  if (rule.trigger_type === "SLA_BREACH") {
    return "SLA Breached";
  }

  return `${rule.trigger_percentage}% of SLA consumed`;
}

/* =========================================
   BUILD REQUEST PAYLOAD
========================================= */

function buildPayload(form) {
  return {
    rule_name: form.rule_name.trim(),

    department_id: form.department_id
      ? Number(form.department_id)
      : null,

    sub_department_id:
      form.sub_department_id
        ? Number(form.sub_department_id)
        : null,

    priority: form.priority || null,

    escalation_level: Number(
      form.escalation_level
    ),

    trigger_type: form.trigger_type,

    trigger_percentage:
      form.trigger_type === "SLA_PERCENTAGE"
        ? Number(form.trigger_percentage)
        : null,

    escalate_to_role:
      form.escalate_to_role,

    email_notification:
      Boolean(form.email_notification),

    in_app_notification:
      Boolean(form.in_app_notification),

    is_active:
      Boolean(form.is_active),
  };
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function EscalationRules() {
  const dialogRef = useRef(null);

  const [rules, setRules] =
    useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [subDepartments, setSubDepartments] =
    useState([]);

  const [form, setForm] =
    useState(null);

  const [editingId, setEditingId] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [busyId, setBusyId] =
    useState(null);

  const [loadError, setLoadError] =
    useState("");

  const [actionError, setActionError] =
    useState("");

  const [formError, setFormError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [search, setSearch] =
    useState("");

  const [departmentFilter, setDepartmentFilter] =
    useState("all");

  const [priorityFilter, setPriorityFilter] =
    useState("all");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const editorOpen = form !== null;

  /* =========================================
     LOAD DATA
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setLoadError("");

      try {
        const [
          ruleRecords,
          optionsResponse,
        ] = await Promise.all([
          loadAllRules(),

          api.get(
            `${BASE_URL}/options`
          ),
        ]);

        if (cancelled) {
          return;
        }

        const options =
          optionsResponse.data;

        setRules(ruleRecords);

        setDepartments(
          options.departments ?? []
        );

        setSubDepartments(
          options.sub_departments ?? []
        );
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            getErrorMessage(error)
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [refreshCount]);

  /* =========================================
     GET DEPARTMENT NAME
  ========================================= */

  function departmentName(id) {
    if (!id) {
      return "All Departments";
    }

    const department =
      departments.find(
        (item) =>
          String(item.id) === String(id)
      );

    return (
      department?.name ||
      `Department #${id}`
    );
  }

  /* =========================================
     GET SUB-DEPARTMENT NAME
  ========================================= */

  function subDepartmentName(id) {
    if (!id) {
      return "All";
    }

    const department =
      subDepartments.find(
        (item) =>
          String(item.id) === String(id)
      );

    return (
      department?.name ||
      `Sub-Department #${id}`
    );
  }

  /* =========================================
     SUB-DEPARTMENT OPTIONS
  ========================================= */

  const availableSubDepartments =
    subDepartments.filter(
      (item) =>
        String(item.department_id) ===
        String(
          form?.department_id || ""
        )
    );

  /* =========================================
     ACTIVE RULE COUNT
  ========================================= */

  function getActiveRuleCount(level) {
    return rules.filter(
      (item) =>
        item.is_active &&
        Number(item.escalation_level) ===
          level
    ).length;
  }

  /* =========================================
     FILTER RULES
  ========================================= */

  const filteredRules = rules.filter(
    (item) => {
      const searchableText = [
        item.rule_name,
        departmentName(
          item.department_id
        ),
        subDepartmentName(
          item.sub_department_id
        ),
        item.priority || "All Priorities",
        ROLE_LABELS[item.escalate_to_role],
        getTriggerLabel(item),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        searchableText.includes(
          search.trim().toLowerCase()
        );

      const matchesDepartment =
        departmentFilter === "all" ||
        (
          departmentFilter === "global"
            ? item.department_id == null
            : String(item.department_id) ===
              departmentFilter
        );

      const matchesPriority =
        priorityFilter === "all" ||
        (
          priorityFilter === "global"
            ? item.priority == null
            : item.priority === priorityFilter
        );

      const matchesStatus =
        statusFilter === "all" ||
        (
          statusFilter === "active"
            ? item.is_active
            : !item.is_active
        );

      return (
        matchesSearch &&
        matchesDepartment &&
        matchesPriority &&
        matchesStatus
      );
    }
  );

  /* =========================================
     OPEN CREATE FORM
  ========================================= */

  function openCreateRule(level = null) {
    setEditingId(null);

    if (level) {
      setForm({
        ...INITIAL_FORM,

        escalation_level:
          String(level.level),

        trigger_type:
          level.trigger_type,

        trigger_percentage:
          level.trigger_percentage || "50",

        escalate_to_role:
          level.role,
      });
    } else {
      setForm({
        ...INITIAL_FORM,
      });
    }

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     OPEN EDIT FORM
  ========================================= */

  function openEditRule(rule) {
    setEditingId(rule.id);

    setForm({
      rule_name:
        rule.rule_name || "",

      department_id: String(
        rule.department_id ?? ""
      ),

      sub_department_id: String(
        rule.sub_department_id ?? ""
      ),

      priority:
        rule.priority || "",

      escalation_level: String(
        rule.escalation_level
      ),

      trigger_type:
        rule.trigger_type,

      trigger_percentage: String(
        rule.trigger_percentage ?? 50
      ),

      escalate_to_role:
        rule.escalate_to_role,

      email_notification:
        Boolean(rule.email_notification),

      in_app_notification:
        Boolean(rule.in_app_notification),

      is_active:
        Boolean(rule.is_active),
    });

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     OPEN DIALOG
  ========================================= */

  useEffect(() => {
    if (
      editorOpen &&
      dialogRef.current &&
      !dialogRef.current.open
    ) {
      dialogRef.current.showModal();
    }
  }, [editorOpen]);

  /* =========================================
     CLOSE DIALOG
  ========================================= */

  function closeForm() {
    if (saving) {
      return;
    }

    dialogRef.current?.close();

    setForm(null);
    setEditingId(null);
    setFormError("");
  }

  /* =========================================
     CHANGE FORM
  ========================================= */

  function changeForm(name, value) {
    setForm((previous) => {
      const next = {
        ...previous,
        [name]: value,
      };

      if (name === "department_id") {
        next.sub_department_id = "";
      }

      return next;
    });
  }

  /* =========================================
     SAVE ESCALATION RULE
  ========================================= */

  async function saveRule(event) {
    event.preventDefault();

    if (!form || saving) {
      return;
    }

    setFormError("");

    const payload = buildPayload(form);

    if (!payload.rule_name) {
      setFormError(
        "Please enter the rule name."
      );

      return;
    }

    if (
      ![1, 2, 3].includes(
        payload.escalation_level
      )
    ) {
      setFormError(
        "Select a valid escalation level."
      );

      return;
    }

    if (
      payload.trigger_type ===
      "SLA_PERCENTAGE"
    ) {
      const percentage =
        payload.trigger_percentage;

      if (
        !Number.isInteger(percentage) ||
        percentage < 1 ||
        percentage > 100
      ) {
        setFormError(
          "SLA percentage must be an integer between 1 and 100."
        );

        return;
      }
    }

    if (
      !payload.email_notification &&
      !payload.in_app_notification
    ) {
      setFormError(
        "Select at least one notification method."
      );

      return;
    }

    setSaving(true);

    try {
      if (editingId !== null) {
        await api.put(
          `${RULES_URL}/${editingId}`,
          payload
        );

        setMessage(
          "Escalation rule updated successfully."
        );
      } else {
        await api.post(
          RULES_URL,
          payload
        );

        setMessage(
          "Escalation rule created successfully."
        );
      }

      dialogRef.current?.close();

      setForm(null);
      setEditingId(null);

      setLoading(true);

      setRefreshCount(
        (previous) => previous + 1
      );
    } catch (error) {
      setFormError(
        getErrorMessage(error)
      );
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     ACTIVATE / DEACTIVATE RULE
  ========================================= */

  async function toggleRuleStatus(rule) {
    if (busyId !== null) {
      return;
    }

    const nextStatus =
      !rule.is_active;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus
          ? "activate"
          : "deactivate"
      } "${rule.rule_name}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(rule.id);
    setActionError("");
    setMessage("");

    try {
      if (nextStatus) {
        const payload = buildPayload({
          ...rule,
          is_active: true,
        });

        await api.put(
          `${RULES_URL}/${rule.id}`,
          payload
        );
      } else {
        await api.delete(
          `${RULES_URL}/${rule.id}`
        );
      }

      setMessage(
        `Escalation rule ${
          nextStatus
            ? "activated"
            : "deactivated"
        } successfully.`
      );

      setLoading(true);

      setRefreshCount(
        (previous) => previous + 1
      );
    } catch (error) {
      setActionError(
        getErrorMessage(error)
      );
    } finally {
      setBusyId(null);
    }
  }

  /* =========================================
     RESET FILTERS
  ========================================= */

  function resetFilters() {
    setSearch("");
    setDepartmentFilter("all");
    setPriorityFilter("all");
    setStatusFilter("all");
  }

  /* =========================================
     PAGE
  ========================================= */

  return (
    <section className="sm-page sla-page er-page">

      {/* HEADER */}

      <div className="sm-header">

        <div className="sm-heading">

          <div className="sm-icon">
            <GitBranch size={25} />
          </div>

          <div>
            <h1>Escalation Rules</h1>

            <p>
              Configure automatic ticket
              escalation and notifications.
            </p>
          </div>

        </div>

        <button
          type="button"
          className="sla-create-button"
          disabled={
            loading ||
            saving ||
            Boolean(loadError)
          }
          onClick={() =>
            openCreateRule()
          }
        >
          <Plus size={19} />

          Create Escalation Rule
        </button>

      </div>

      {/* SUCCESS MESSAGE */}

      {message && (
        <div
          className="sla-message sla-success"
          role="status"
        >
          <CheckCircle2 size={19} />

          <span>{message}</span>

          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() =>
              setMessage("")
            }
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* LOAD ERROR */}

      {loadError && (
        <div
          className="sla-message sla-error"
          role="alert"
        >
          <AlertCircle size={19} />

          <span>{loadError}</span>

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

      {/* ACTION ERROR */}

      {actionError && (
        <div
          className="sla-message sla-error"
          role="alert"
        >
          <AlertCircle size={19} />

          <span>{actionError}</span>

          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() =>
              setActionError("")
            }
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* ESCALATION LEVEL CARDS */}

      <div className="sm-config-grid er-level-grid">

        {LEVELS.map((item) => {
          const Icon = item.icon;

          const activeCount =
            getActiveRuleCount(item.level);

          return (
            <div
              className="sm-config-card er-level-card"
              key={item.level}
            >

              <div className="er-card-top">

                <div className="sm-icon">
                  <Icon size={23} />
                </div>

                <span className="er-level-label">
                  Level {item.level}
                </span>

              </div>

              <h3>{item.title}</h3>

              <p>
                Suggested: {item.description}
              </p>

              <div className="er-card-footer">

                <span
                  className={
                    activeCount > 0
                      ? "sla-status sla-active"
                      : "sla-status sla-inactive"
                  }
                >
                  {loading
                    ? "Loading..."
                    : loadError
                      ? "Unavailable"
                      : `${activeCount} Active Rules`}
                </span>

                <button
                  type="button"
                  className="sm-secondary-button"
                  disabled={
                    loading ||
                    Boolean(loadError)
                  }
                  onClick={() =>
                    openCreateRule(item)
                  }
                >
                  <Plus size={15} />

                  Create Rule
                </button>

              </div>

            </div>
          );
        })}

      </div>

      {/* ESCALATION RULES TABLE */}

      <div className="sla-table-card">

        <div className="sla-table-header">

          <div>
            <h2>All Escalation Rules</h2>

            <p>
              {loading
                ? "Loading rules..."
                : `${filteredRules.length} of ${rules.length} rules`}
            </p>
          </div>

          <button
            type="button"
            className="sla-outline-button"
            disabled={loading}
            onClick={() =>
              setRefreshCount(
                (previous) => previous + 1
              )
            }
          >
            <RefreshCw
              size={16}
              className={
                loading ? "sla-spin" : ""
              }
            />

            Refresh
          </button>

        </div>

        {/* SEARCH AND FILTERS */}

        <div className="sla-filters">

          <div className="sla-search">
            <Search size={17} />

            <input
              type="search"
              value={search}
              aria-label="Search escalation rules"
              placeholder="Search rules..."
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />
          </div>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(event) =>
              setDepartmentFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Departments
            </option>

            <option value="global">
              Global Rules
            </option>

            {departments.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(event) =>
              setPriorityFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Priorities
            </option>

            <option value="global">
              Priority Independent
            </option>

            {PRIORITIES.map((item) => (
              <option
                key={item}
                value={item}
              >
                {item}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Status
            </option>

            <option value="active">
              Active
            </option>

            <option value="inactive">
              Inactive
            </option>
          </select>

          <button
            type="button"
            className="sla-outline-button"
            onClick={resetFilters}
          >
            Reset
          </button>

        </div>

        {/* TABLE */}

        <div className="sla-table-scroll">

          <table className="sla-table er-table">

            <thead>
              <tr>
                <th>Rule Name</th>
                <th>Department</th>
                <th>Sub-Department</th>
                <th>Priority</th>
                <th>Level</th>
                <th>Trigger Condition</th>
                <th>Escalate To</th>
                <th>Notification</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td
                    colSpan={10}
                    className="sla-empty"
                  >
                    Loading escalation rules...
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td
                    colSpan={10}
                    className="sla-empty"
                  >
                    Unable to load escalation rules.
                  </td>
                </tr>
              ) : filteredRules.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="sla-empty"
                  >
                    <div className="sla-empty-content">

                      <GitBranch size={34} />

                      <strong>
                        No escalation rules found
                      </strong>

                      <p>
                        {rules.length === 0
                          ? "Create your first escalation rule."
                          : "Try changing your filters."}
                      </p>

                      {rules.length === 0 && (
                        <button
                          type="button"
                          className="sla-save-button"
                          onClick={() =>
                            openCreateRule()
                          }
                        >
                          <Plus size={17} />

                          Create Escalation Rule
                        </button>
                      )}

                    </div>
                  </td>
                </tr>
              ) : (
                filteredRules.map((item) => (
                  <tr key={item.id}>

                    <td>
                      <strong>
                        {item.rule_name}
                      </strong>
                    </td>

                    <td>
                      {departmentName(
                        item.department_id
                      )}
                    </td>

                    <td>
                      {subDepartmentName(
                        item.sub_department_id
                      )}
                    </td>

                    <td>
                      <span
                        className={`sla-priority ${
                          item.priority
                            ? `sla-priority-${item.priority.toLowerCase()}`
                            : "er-priority-all"
                        }`}
                      >
                        {item.priority || "All"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`er-level-badge er-level-${item.escalation_level}`}
                      >
                        Level{" "}
                        {item.escalation_level}
                      </span>
                    </td>

                    <td>
                      {getTriggerLabel(item)}
                    </td>

                    <td>
                      {ROLE_LABELS[
                        item.escalate_to_role
                      ] || item.escalate_to_role}
                    </td>

                    <td>

                      <div className="er-notification-types">

                        {item.email_notification && (
                          <span title="Email Notification">
                            <Mail size={16} />

                            Email
                          </span>
                        )}

                        {item.in_app_notification && (
                          <span title="In-App Notification">
                            <Bell size={16} />

                            In-App
                          </span>
                        )}

                        {!item.email_notification &&
                          !item.in_app_notification && (
                            <span>None</span>
                          )}

                      </div>

                    </td>

                    <td>
                      <span
                        className={
                          item.is_active
                            ? "sla-status sla-active"
                            : "sla-status sla-inactive"
                        }
                      >
                        {item.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td>

                      <div className="sla-actions">

                        <button
                          type="button"
                          className="sla-edit-button"
                          title="Edit escalation rule"
                          aria-label={`Edit ${item.rule_name}`}
                          disabled={busyId !== null}
                          onClick={() =>
                            openEditRule(item)
                          }
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          className={
                            item.is_active
                              ? "sla-deactivate-button"
                              : "sla-activate-button"
                          }
                          title={
                            item.is_active
                              ? "Deactivate"
                              : "Activate"
                          }
                          aria-label={`${
                            item.is_active
                              ? "Deactivate"
                              : "Activate"
                          } ${item.rule_name}`}
                          disabled={busyId !== null}
                          onClick={() =>
                            toggleRuleStatus(item)
                          }
                        >
                          {busyId === item.id ? (
                            <RefreshCw
                              size={16}
                              className="sla-spin"
                            />
                          ) : (
                            <Power size={16} />
                          )}
                        </button>

                      </div>

                    </td>

                  </tr>
                ))
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* CREATE / EDIT DIALOG */}

      <dialog
        ref={dialogRef}
        className="sla-dialog er-dialog"
        aria-labelledby="er-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeForm();
        }}
        onClose={() => {
          setForm(null);
          setEditingId(null);
          setFormError("");
        }}
      >

        {form && (
          <form onSubmit={saveRule}>

            {/* DIALOG HEADER */}

            <div className="sla-dialog-header">

              <div className="sla-dialog-icon">
                <GitBranch size={24} />
              </div>

              <div>
                <h2 id="er-dialog-title">
                  {editingId !== null
                    ? "Edit Escalation Rule"
                    : "Create Escalation Rule"}
                </h2>

                <p>
                  Configure escalation conditions
                  and recipients.
                </p>
              </div>

              <button
                type="button"
                className="sla-close-button"
                aria-label="Close form"
                disabled={saving}
                onClick={closeForm}
              >
                <X size={21} />
              </button>

            </div>

            {/* FORM BODY */}

            <div className="sla-dialog-body">

              {formError && (
                <div
                  className="sla-message sla-error"
                  role="alert"
                >
                  <AlertCircle size={18} />

                  <span>{formError}</span>
                </div>
              )}

              <fieldset
                className="sla-form-grid"
                disabled={saving}
              >

                {/* RULE NAME */}

                <label className="sla-field sla-full">
                  <span>Rule Name *</span>

                  <input
                    type="text"
                    required
                    maxLength={150}
                    placeholder="Enter escalation rule name"
                    value={form.rule_name}
                    onChange={(event) =>
                      changeForm(
                        "rule_name",
                        event.target.value
                      )
                    }
                  />
                </label>

                {/* DEPARTMENT */}

                <label className="sla-field">
                  <span>Department</span>

                  <select
                    value={form.department_id}
                    onChange={(event) =>
                      changeForm(
                        "department_id",
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      All Departments
                    </option>

                    {form.department_id &&
                      !departments.some(
                        (item) =>
                          String(item.id) ===
                          form.department_id
                      ) && (
                        <option
                          value={form.department_id}
                        >
                          {departmentName(
                            form.department_id
                          )} (Unavailable)
                        </option>
                      )}

                    {departments.map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* SUB-DEPARTMENT */}

                <label className="sla-field">
                  <span>Sub-Department</span>

                  <select
                    disabled={
                      !form.department_id
                    }
                    value={
                      form.sub_department_id
                    }
                    onChange={(event) =>
                      changeForm(
                        "sub_department_id",
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      All Sub-Departments
                    </option>

                    {form.sub_department_id &&
                      !availableSubDepartments.some(
                        (item) =>
                          String(item.id) ===
                          form.sub_department_id
                      ) && (
                        <option
                          value={
                            form.sub_department_id
                          }
                        >
                          {subDepartmentName(
                            form.sub_department_id
                          )} (Unavailable)
                        </option>
                      )}

                    {availableSubDepartments.map(
                      (item) => (
                        <option
                          key={item.id}
                          value={item.id}
                        >
                          {item.name}
                        </option>
                      )
                    )}
                  </select>
                </label>

                {/* PRIORITY */}

                <label className="sla-field">
                  <span>Priority</span>

                  <select
                    value={form.priority}
                    onChange={(event) =>
                      changeForm(
                        "priority",
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      All Priorities
                    </option>

                    {PRIORITIES.map((item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>
                    ))}
                  </select>
                </label>

                {/* ESCALATION LEVEL */}

                <label className="sla-field">
                  <span>Escalation Level *</span>

                  <select
                    required
                    value={
                      form.escalation_level
                    }
                    onChange={(event) =>
                      changeForm(
                        "escalation_level",
                        event.target.value
                      )
                    }
                  >
                    <option value="1">
                      Level 1
                    </option>

                    <option value="2">
                      Level 2
                    </option>

                    <option value="3">
                      Level 3
                    </option>
                  </select>
                </label>

                {/* TRIGGER */}

                <label className="sla-field">
                  <span>Trigger Condition *</span>

                  <select
                    value={form.trigger_type}
                    onChange={(event) =>
                      changeForm(
                        "trigger_type",
                        event.target.value
                      )
                    }
                  >
                    <option value="SLA_PERCENTAGE">
                      SLA Percentage Consumed
                    </option>

                    <option value="SLA_BREACH">
                      SLA Breached
                    </option>
                  </select>
                </label>

                {/* SLA PERCENTAGE */}

                {form.trigger_type ===
                  "SLA_PERCENTAGE" && (
                    <label className="sla-field">
                      <span>SLA Percentage (%) *</span>

                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="1"
                        required
                        value={
                          form.trigger_percentage
                        }
                        onChange={(event) =>
                          changeForm(
                            "trigger_percentage",
                            event.target.value
                          )
                        }
                      />
                    </label>
                  )}

                {/* ESCALATE TO */}

                <label className="sla-field sla-full">
                  <span>Escalate To *</span>

                  <select
                    value={
                      form.escalate_to_role
                    }
                    onChange={(event) =>
                      changeForm(
                        "escalate_to_role",
                        event.target.value
                      )
                    }
                  >
                    <option value="agent">
                      Assigned Agent
                    </option>

                    <option value="manager">
                      Department Manager
                    </option>

                    <option value="admin">
                      Administrator
                    </option>
                  </select>
                </label>

                {/* NOTIFICATION SETTINGS */}

                <div className="er-form-section sla-full">

                  <h3>Notification Settings</h3>

                  <label className="er-checkbox-row">

                    <input
                      type="checkbox"
                      checked={
                        form.email_notification
                      }
                      onChange={(event) =>
                        changeForm(
                          "email_notification",
                          event.target.checked
                        )
                      }
                    />

                    <Mail size={19} />

                    <div>
                      <strong>
                        Email Notification
                      </strong>

                      <p>
                        Notify the escalation recipient
                        through email.
                      </p>
                    </div>

                  </label>

                  <label className="er-checkbox-row">

                    <input
                      type="checkbox"
                      checked={
                        form.in_app_notification
                      }
                      onChange={(event) =>
                        changeForm(
                          "in_app_notification",
                          event.target.checked
                        )
                      }
                    />

                    <Bell size={19} />

                    <div>
                      <strong>
                        In-App Notification
                      </strong>

                      <p>
                        Notify the recipient
                        within the service desk.
                      </p>
                    </div>

                  </label>

                </div>

                {/* ACTIVE STATUS */}

                <label className="sla-active-field sla-full">

                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(event) =>
                      changeForm(
                        "is_active",
                        event.target.checked
                      )
                    }
                  />

                  <div>
                    <strong>Active Rule</strong>

                    <p>
                      Enable this escalation rule.
                    </p>
                  </div>

                </label>

              </fieldset>

              {/* RULE PREVIEW */}

              <div className="sla-preview">

                <Info size={19} />

                <div>
                  <strong>Rule Summary</strong>

                  <p>
                    {departmentName(
                      form.department_id
                    )}
                    {" / "}
                    {subDepartmentName(
                      form.sub_department_id
                    )}
                  </p>

                  <p>
                    Priority:{" "}
                    {form.priority || "All Priorities"}
                  </p>

                  <p>
                    Trigger:{" "}
                    {getTriggerLabel(form)}
                  </p>

                  <p>
                    Escalate To:{" "}
                    {ROLE_LABELS[
                      form.escalate_to_role
                    ]}
                  </p>

                  <p>
                    Delivery requires the backend
                    escalation worker.
                  </p>

                </div>

              </div>

            </div>

            {/* DIALOG FOOTER */}

            <div className="sla-dialog-footer">

              <button
                type="button"
                className="sla-outline-button"
                disabled={saving}
                onClick={closeForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="sla-save-button"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw
                    size={17}
                    className="sla-spin"
                  />
                ) : (
                  <Save size={17} />
                )}

                {saving
                  ? "Saving..."
                  : editingId !== null
                    ? "Update Rule"
                    : "Create Rule"}
              </button>

            </div>

          </form>
        )}

      </dialog>

    </section>
  );
}