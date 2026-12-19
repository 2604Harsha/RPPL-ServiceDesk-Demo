import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Timer,
  Plus,
  RefreshCw,
  Search,
  Pencil,
  Power,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react";

import api from "../../api";

import "./ServiceManagement.css";

/* =========================================
   API ENDPOINTS
========================================= */

const BASE_URL =
  "/admin/service-management";

const SLA_URL =
  `${BASE_URL}/sla-policies`;

/* =========================================
   PRIORITIES
========================================= */

const PRIORITIES = [
  {
    name: "Critical",
    minutes: 240,
    color: "critical",
  },
  {
    name: "High",
    minutes: 480,
    color: "high",
  },
  {
    name: "Medium",
    minutes: 2880,
    color: "medium",
  },
  {
    name: "Low",
    minutes: 7200,
    color: "low",
  },
];

/* =========================================
   INITIAL FORM
========================================= */

const INITIAL_FORM = {
  policy_name: "",
  department_id: "",
  sub_department_id: "",
  service_id: "",
  priority: "Medium",
  response_time: "",
  response_unit: "minutes",
  resolution_time: "48",
  resolution_unit: "hours",
  business_hours_only: false,
  pause_on_pending_user: false,
  pause_on_hold: false,
  breach_notification: false,
  is_active: true,
};

/* =========================================
   FORMAT TIME
========================================= */

function formatTime(minutes) {
  const value = Number(minutes);

  if (
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return "—";
  }

  const hours = Math.floor(value / 60);

  const remainingMinutes = value % 60;

  if (!hours) {
    return `${remainingMinutes} mins`;
  }

  if (!remainingMinutes) {
    return `${hours} ${hours === 1
      ? "Hour"
      : "Hours"}`;
  }

  return `${hours}h ${remainingMinutes}m`;
}

/* =========================================
   CONVERT TO MINUTES
========================================= */

function toMinutes(value, unit) {
  const number = Number(value);

  return unit === "hours"
    ? number * 60
    : number;
}

/* =========================================
   EDIT TIME FORMAT
========================================= */

function getTimeInput(minutes) {
  const value = Number(minutes);

  if (value >= 60 && value % 60 === 0) {
    return {
      value: String(value / 60),
      unit: "hours",
    };
  }

  return {
    value: String(value),
    unit: "minutes",
  };
}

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
    "Something went wrong."
  );
}

/* =========================================
   GET API LIST
========================================= */

function getList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.policies)) {
    return data.policies;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  throw new Error(
    "Invalid SLA policy API response."
  );
}

/* =========================================
   LOAD ALL SLA POLICIES
========================================= */

async function loadPolicies() {
  const result = [];

  const limit = 100;

  let skip = 0;

  while (true) {
    const response = await api.get(
      SLA_URL,
      {
        params: {
          skip,
          limit,
        },
      }
    );

    const records = getList(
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
   BUILD API PAYLOAD
========================================= */

function buildPayload(form) {
  return {
    policy_name: form.policy_name.trim(),

    department_id: form.department_id
      ? Number(form.department_id)
      : null,

    sub_department_id:
      form.sub_department_id
        ? Number(form.sub_department_id)
        : null,

    service_id: form.service_id
      ? Number(form.service_id)
      : null,

    priority: form.priority,

    response_minutes: toMinutes(
      form.response_time,
      form.response_unit
    ),

    resolution_minutes: toMinutes(
      form.resolution_time,
      form.resolution_unit
    ),

    business_hours_only:
      form.business_hours_only,

    pause_on_pending_user:
      form.pause_on_pending_user,

    pause_on_hold:
      form.pause_on_hold,

    breach_notification:
      form.breach_notification,

    is_active: form.is_active,
  };
}

/* =========================================
   GET EXISTING POLICY PAYLOAD
========================================= */

function existingPolicyPayload(
  policy,
  isActive
) {
  return {
    policy_name: policy.policy_name,

    department_id:
      policy.department_id ?? null,

    sub_department_id:
      policy.sub_department_id ?? null,

    service_id:
      policy.service_id ?? null,

    priority: policy.priority,

    response_minutes:
      policy.response_minutes,

    resolution_minutes:
      policy.resolution_minutes,

    business_hours_only:
      policy.business_hours_only ?? false,

    pause_on_pending_user:
      policy.pause_on_pending_user ?? false,

    pause_on_hold:
      policy.pause_on_hold ?? false,

    breach_notification:
      policy.breach_notification ?? false,

    is_active: isActive,
  };
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function SLAConfiguration() {
  const dialogRef = useRef(null);

  const [policies, setPolicies] =
    useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [subDepartments, setSubDepartments] =
    useState([]);

  const [services, setServices] =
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

  const [error, setError] =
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

  const isEditorOpen = form !== null;

  /* =========================================
     LOAD DATA
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const [
          policyRecords,
          optionsResponse,
        ] = await Promise.all([
          loadPolicies(),

          api.get(
            `${BASE_URL}/options`
          ),
        ]);

        if (cancelled) {
          return;
        }

        const options =
          optionsResponse.data;

        setPolicies(policyRecords);

        setDepartments(
          options.departments ?? []
        );

        setSubDepartments(
          options.sub_departments ?? []
        );

        setServices(
          options.services ?? []
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            getErrorMessage(err)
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
     DEPARTMENT NAME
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
     SUB-DEPARTMENT NAME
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
     SERVICE NAME
  ========================================= */

  function serviceName(id) {
    if (!id) {
      return "All Services";
    }

    const service =
      services.find(
        (item) =>
          String(item.id) === String(id)
      );

    return (
      service?.service_name ||
      `Service #${id}`
    );
  }

  /* =========================================
     SUB-DEPARTMENT OPTIONS
  ========================================= */

  const availableSubDepartments =
    subDepartments.filter(
      (item) =>
        String(item.department_id) ===
        String(form?.department_id || "")
    );

  /* =========================================
     SERVICE OPTIONS
  ========================================= */

  const availableServices =
    services.filter(
      (item) =>
        String(item.department_id) ===
          String(form?.department_id || "") &&

        String(
          item.sub_department_id ?? ""
        ) ===
          String(
            form?.sub_department_id || ""
          )
    );

  /* =========================================
     GLOBAL SLA RESOLUTION TARGET
  ========================================= */

  function getGlobalPolicy(priority) {
    return policies.find(
      (item) =>
        item.is_active &&
        item.priority === priority &&
        item.department_id == null &&
        item.sub_department_id == null &&
        item.service_id == null
    );
  }

  /* =========================================
     FILTER SLA POLICIES
  ========================================= */

  const filteredPolicies = policies.filter(
    (item) => {
      const query =
        search.trim().toLowerCase();

      const searchableText = [
        item.policy_name,
        departmentName(
          item.department_id
        ),
        subDepartmentName(
          item.sub_department_id
        ),
        serviceName(
          item.service_id
        ),
        item.priority,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !query ||
        searchableText.includes(query);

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
        item.priority === priorityFilter;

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
     OPEN CREATE POLICY
  ========================================= */

  function openCreatePolicy() {
    setEditingId(null);

    setForm({
      ...INITIAL_FORM,
    });

    setFormError("");

    setMessage("");
  }

  /* =========================================
     OPEN EDIT POLICY
  ========================================= */

  function openEditPolicy(policy) {
    const response =
      getTimeInput(
        policy.response_minutes
      );

    const resolution =
      getTimeInput(
        policy.resolution_minutes
      );

    setEditingId(policy.id);

    setForm({
      policy_name:
        policy.policy_name || "",

      department_id: String(
        policy.department_id ?? ""
      ),

      sub_department_id: String(
        policy.sub_department_id ?? ""
      ),

      service_id: String(
        policy.service_id ?? ""
      ),

      priority:
        policy.priority,

      response_time:
        response.value,

      response_unit:
        response.unit,

      resolution_time:
        resolution.value,

      resolution_unit:
        resolution.unit,

      business_hours_only:
        policy.business_hours_only ?? false,

      pause_on_pending_user:
        policy.pause_on_pending_user ?? false,

      pause_on_hold:
        policy.pause_on_hold ?? false,

      breach_notification:
        policy.breach_notification ?? false,

      is_active:
        Boolean(policy.is_active),
    });

    setFormError("");
    setMessage("");
  }

  /* =========================================
     OPEN NATIVE DIALOG
  ========================================= */

  useEffect(() => {
    if (
      isEditorOpen &&
      dialogRef.current &&
      !dialogRef.current.open
    ) {
      dialogRef.current.showModal();
    }
  }, [isEditorOpen]);

  /* =========================================
     CLOSE POLICY FORM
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
        next.service_id = "";
      }

      if (name === "sub_department_id") {
        next.service_id = "";
      }

      return next;
    });
  }

  /* =========================================
     SAVE SLA POLICY
  ========================================= */

  async function savePolicy(event) {
    event.preventDefault();

    if (!form || saving) {
      return;
    }

    setFormError("");

    const payload = buildPayload(form);

    if (!payload.policy_name) {
      setFormError(
        "Enter the SLA policy name."
      );

      return;
    }

    if (
      !Number.isSafeInteger(
        payload.response_minutes
      ) ||
      payload.response_minutes < 1 ||
      payload.response_minutes > 525600
    ) {
      setFormError(
        "Enter a valid response time from 1 minute to 365 days."
      );

      return;
    }

    if (
      !Number.isSafeInteger(
        payload.resolution_minutes
      ) ||
      payload.resolution_minutes < 1 ||
      payload.resolution_minutes > 525600
    ) {
      setFormError(
        "Enter a valid resolution time from 1 minute to 365 days."
      );

      return;
    }

    if (
      payload.resolution_minutes <
      payload.response_minutes
    ) {
      setFormError(
        "Resolution time must be greater than or equal to response time."
      );

      return;
    }

    setSaving(true);

    try {
      if (editingId !== null) {
        await api.put(
          `${SLA_URL}/${editingId}`,
          payload
        );

        setMessage(
          "SLA policy updated successfully."
        );
      } else {
        await api.post(
          SLA_URL,
          payload
        );

        setMessage(
          "SLA policy created successfully."
        );
      }

      dialogRef.current?.close();

      setForm(null);
      setEditingId(null);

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
     ACTIVATE / DEACTIVATE POLICY
  ========================================= */

  async function togglePolicyStatus(policy) {
    if (busyId !== null) {
      return;
    }

    const nextStatus =
      !policy.is_active;

    const action = nextStatus
      ? "activate"
      : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${policy.policy_name}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(policy.id);
    setError("");
    setMessage("");

    try {
      if (nextStatus) {
        await api.put(
          `${SLA_URL}/${policy.id}`,

          existingPolicyPayload(
            policy,
            true
          )
        );
      } else {
        await api.delete(
          `${SLA_URL}/${policy.id}`
        );
      }

      setMessage(
        `SLA policy ${
          nextStatus
            ? "activated"
            : "deactivated"
        } successfully.`
      );

      setLoading(true);

      setRefreshCount(
        (previous) => previous + 1
      );
    } catch (err) {
      setMessage("");

      setError(
        getErrorMessage(err)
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
    <section className="sm-page sla-page">

      {/* HEADER */}

      <div className="sm-header">
        <div className="sm-heading">

          <div className="sm-icon">
            <Timer size={25} />
          </div>

          <div>
            <h1>SLA Configuration</h1>

            <p>
              Manage service level agreements
              and resolution targets.
            </p>
          </div>

        </div>

        <button
          type="button"
          className="sla-create-button"
          disabled={
            loading ||
            saving ||
            Boolean(error)
          }
          onClick={openCreatePolicy}
        >
          <Plus size={19} />

          Create SLA Policy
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
            onClick={() => setMessage("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <div
          className="sla-message sla-error"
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

      {/* SLA PRIORITY CARDS */}

      <div className="sla-stats-grid">

        {PRIORITIES.map((item) => {
          const policy =
            getGlobalPolicy(item.name);

          const minutes =
            policy?.resolution_minutes ??
            item.minutes;

          return (
            <div
              className={`sla-stat-card sla-stat-${item.color}`}
              key={item.name}
            >
              <span className="sla-stat-label">
                {item.name}
              </span>

              <strong className="sla-stat-value">
                {loading
                  ? "—"
                  : formatTime(minutes)}
              </strong>

              <span className="sla-stat-caption">
                {error
                  ? "Policy data unavailable"
                  : policy
                    ? "Configured Global Target"
                    : "Default Resolution Target"}
              </span>
            </div>
          );
        })}

      </div>

      {/* SLA POLICIES TABLE */}

      <div className="sla-table-card">

        <div className="sla-table-header">

          <div>
            <h2>SLA Policies</h2>

            <p>
              {loading
                ? "Loading policies..."
                : `${filteredPolicies.length} of ${policies.length} policies`}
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

        {/* FILTERS */}

        <div className="sla-filters">

          <div className="sla-search">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search SLA policies..."
              aria-label="Search SLA policies"
              value={search}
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
              Global Policies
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

            {PRIORITIES.map((item) => (
              <option
                key={item.name}
                value={item.name}
              >
                {item.name}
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

          <table className="sla-table">

            <thead>
              <tr>
                <th>Policy Name</th>
                <th>Department</th>
                <th>Sub-Department</th>
                <th>Service</th>
                <th>Priority</th>
                <th>Response Time</th>
                <th>Resolution Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td
                    colSpan={9}
                    className="sla-empty"
                  >
                    Loading SLA policies...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td
                    colSpan={9}
                    className="sla-empty"
                  >
                    Unable to load SLA policies.
                  </td>
                </tr>
              ) : filteredPolicies.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="sla-empty"
                  >
                    <div className="sla-empty-content">

                      <Timer size={34} />

                      <strong>
                        No SLA policies found
                      </strong>

                      <p>
                        {policies.length === 0
                          ? "Create your first SLA policy."
                          : "Try changing your filters."}
                      </p>

                      {policies.length === 0 && (
                        <button
                          type="button"
                          className="sla-save-button"
                          onClick={openCreatePolicy}
                        >
                          <Plus size={17} />

                          Create SLA Policy
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPolicies.map((item) => (
                  <tr key={item.id}>

                    <td>
                      <strong>
                        {item.policy_name}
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
                      {serviceName(
                        item.service_id
                      )}
                    </td>

                    <td>
                      <span
                        className={`sla-priority sla-priority-${
                          String(
                            item.priority
                          ).toLowerCase()
                        }`}
                      >
                        {item.priority}
                      </span>
                    </td>

                    <td>
                      {formatTime(
                        item.response_minutes
                      )}
                    </td>

                    <td>
                      {formatTime(
                        item.resolution_minutes
                      )}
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
                          title="Edit SLA policy"
                          aria-label={`Edit ${item.policy_name}`}
                          disabled={busyId !== null}
                          onClick={() =>
                            openEditPolicy(item)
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
                          } ${item.policy_name}`}
                          disabled={busyId !== null}
                          onClick={() =>
                            togglePolicyStatus(
                              item
                            )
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

      {/* CREATE / EDIT POPUP */}

      <dialog
        ref={dialogRef}
        className="sla-dialog"
        aria-labelledby="sla-dialog-title"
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
          <form onSubmit={savePolicy}>

            {/* POPUP HEADER */}

            <div className="sla-dialog-header">

              <div className="sla-dialog-icon">
                <Timer size={24} />
              </div>

              <div>
                <h2 id="sla-dialog-title">
                  {editingId !== null
                    ? "Edit SLA Policy"
                    : "Create SLA Policy"}
                </h2>

                <p>
                  Configure service level targets.
                </p>
              </div>

              <button
                type="button"
                className="sla-close-button"
                aria-label="Close SLA form"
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

                {/* POLICY NAME */}

                <label className="sla-field sla-full">
                  <span>Policy Name *</span>

                  <input
                    type="text"
                    required
                    maxLength={150}
                    placeholder="Enter policy name"
                    value={form.policy_name}
                    onChange={(event) =>
                      changeForm(
                        "policy_name",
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
                    disabled={!form.department_id}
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

                {/* SERVICE */}

                <label className="sla-field">
                  <span>Service</span>

                  <select
                    value={form.service_id}
                    disabled={
                      !form.department_id
                    }
                    onChange={(event) =>
                      changeForm(
                        "service_id",
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      All Services
                    </option>

                    {form.service_id &&
                      !availableServices.some(
                        (item) =>
                          String(item.id) ===
                          form.service_id
                      ) && (
                        <option
                          value={form.service_id}
                        >
                          {serviceName(
                            form.service_id
                          )} (Unavailable)
                        </option>
                      )}

                    {availableServices.map(
                      (item) => (
                        <option
                          key={item.id}
                          value={item.id}
                        >
                          {item.service_name}
                        </option>
                      )
                    )}
                  </select>
                </label>

                {/* PRIORITY */}

                <label className="sla-field">
                  <span>Priority *</span>

                  <select
                    required
                    value={form.priority}
                    onChange={(event) =>
                      changeForm(
                        "priority",
                        event.target.value
                      )
                    }
                  >
                    {PRIORITIES.map((item) => (
                      <option
                        key={item.name}
                        value={item.name}
                      >
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* RESPONSE TIME */}

                <div className="sla-field">

                  <label htmlFor="sla-response">
                    Response Time *
                  </label>

                  <div className="sla-time-input">

                    <input
                      id="sla-response"
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={form.response_time}
                      onChange={(event) =>
                        changeForm(
                          "response_time",
                          event.target.value
                        )
                      }
                    />

                    <select
                      aria-label="Response time unit"
                      value={form.response_unit}
                      onChange={(event) =>
                        changeForm(
                          "response_unit",
                          event.target.value
                        )
                      }
                    >
                      <option value="minutes">
                        Minutes
                      </option>

                      <option value="hours">
                        Hours
                      </option>
                    </select>

                  </div>

                </div>

                {/* RESOLUTION TIME */}

                <div className="sla-field">

                  <label htmlFor="sla-resolution">
                    Resolution Time *
                  </label>

                  <div className="sla-time-input">

                    <input
                      id="sla-resolution"
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={form.resolution_time}
                      onChange={(event) =>
                        changeForm(
                          "resolution_time",
                          event.target.value
                        )
                      }
                    />

                    <select
                      aria-label="Resolution time unit"
                      value={form.resolution_unit}
                      onChange={(event) =>
                        changeForm(
                          "resolution_unit",
                          event.target.value
                        )
                      }
                    >
                      <option value="minutes">
                        Minutes
                      </option>

                      <option value="hours">
                        Hours
                      </option>
                    </select>

                  </div>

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
                    <strong>Active Policy</strong>

                    <p>
                      Make this policy available
                      for matching tickets.
                    </p>
                  </div>

                </label>

              </fieldset>

              {/* POLICY PREVIEW */}

              <div className="sla-preview">

                <Info size={19} />

                <div>
                  <strong>Policy Summary</strong>

                  <p>
                    {departmentName(
                      form.department_id
                    )}
                    {" / "}
                    {subDepartmentName(
                      form.sub_department_id
                    )}
                    {" / "}
                    {serviceName(
                      form.service_id
                    )}
                  </p>

                  <p>
                    Priority: {form.priority}
                  </p>

                  <p>
                    Response:{" "}
                    {formatTime(
                      toMinutes(
                        form.response_time,
                        form.response_unit
                      )
                    )}
                  </p>

                  <p>
                    Resolution:{" "}
                    {formatTime(
                      toMinutes(
                        form.resolution_time,
                        form.resolution_unit
                      )
                    )}
                  </p>
                </div>

              </div>

            </div>

            {/* POPUP FOOTER */}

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
                    ? "Update Policy"
                    : "Create Policy"}
              </button>

            </div>

          </form>
        )}

      </dialog>

    </section>
  );
}