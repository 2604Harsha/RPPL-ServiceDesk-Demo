import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Users,
  UserCheck,
  UserX,
  TrendingUp,
  Clock,
  CheckCircle,
  Gauge,
  Star,
  Layers,
  ClipboardList,
  Search,
  RefreshCw,
  Plus,
  ArrowLeft,
  ArrowRight,
  Eye,
  History,
  AlertCircle,
  CalendarDays,
  X,
  Mail,
  Briefcase,
  UserRound,
  Check,
  Flag,
  Building2,
} from "lucide-react";

import api from "../api";

import "./TeamManagement.css";

/* =========================================
   CONFIGURATION
========================================= */

const API_URL = "/manager/team";

const PAGE_LIMIT = 20;

const TASK_STATUSES = [
  "To Do",
  "In Progress",
  "Completed",
];

const PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

const VIEW_CONFIG = {
  "department-agents": {
    title: "Department Agents",
    description:
      "Monitor agents belonging to your department.",
    icon: Users,
  },

  "agent-performance": {
    title: "Agent Performance",
    description:
      "Track ticket resolution, SLA compliance and agent performance.",
    icon: TrendingUp,
  },

  "workload-management": {
    title: "Workload Management",
    description:
      "Monitor agent workloads and distribute approved tickets.",
    icon: Layers,
  },

  "task-management": {
    title: "Task Management",
    description:
      "Create, assign and monitor internal department tasks.",
    icon: ClipboardList,
  },
};

const INITIAL_TASK_FORM = {
  title: "",
  description: "",
  assigned_to: "",
  priority: "Medium",
  due_date: "",
};

/* =========================================
   HELPER FUNCTIONS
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

function initials(name) {
  return String(name || "Agent")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function formatNumber(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return Number(value).toLocaleString("en-IN");
}

function formatPercentage(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return `${Number(value).toFixed(1)}%`;
}

function formatHours(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return `${Number(value).toFixed(1)} hrs`;
}

function formatRating(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return `${Number(value).toFixed(1)} / 5`;
}

function formatDate(value) {
  if (!value) return "—";

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");

    return `${day}-${month}-${year}`;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function formatDateTime(value) {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function getDateInputValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);

  const get = (type) =>
    parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function getDefaultDates() {
  const today = getDateInputValue();

  const start = new Date(`${today}T00:00:00Z`);

  start.setUTCDate(start.getUTCDate() - 29);

  return {
    date_from: start.toISOString().slice(0, 10),
    date_to: today,
  };
}

function getPriorityClass(priority) {
  return String(priority || "Medium")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function getStatusClass(status) {
  return String(status || "")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function getWorkloadClass(value) {
  if (value >= 100) return "danger";
  if (value >= 85) return "warning";

  return "success";
}

/* =========================================
   COMMON BADGES
========================================= */

function PriorityBadge({ priority }) {
  return (
    <span
      className={`tm-priority tm-priority-${getPriorityClass(
        priority
      )}`}
    >
      <Flag size={11} />
      {priority || "Medium"}
    </span>
  );
}

function TaskStatusBadge({ status }) {
  return (
    <span
      className={`tm-status tm-status-${getStatusClass(
        status
      )}`}
    >
      <span className="tm-status-dot" />
      {status}
    </span>
  );
}

/* =========================================
   STATISTICS CARD
========================================= */

function StatCard({
  title,
  value,
  icon: Icon,
  color = "purple",
  description,
}) {
  return (
    <div className={`tm-stat-card tm-stat-${color}`}>

      <div className="tm-stat-card-top">

        <span>{title}</span>

        <div className="tm-stat-icon">
          <Icon size={20} />
        </div>

      </div>

      <strong className="tm-stat-value">
        {value}
      </strong>

      {description && (
        <span className="tm-stat-description">
          {description}
        </span>
      )}

    </div>
  );
}

/* =========================================
   LOADING STATE
========================================= */

function LoadingState() {
  return (
    <div className="tm-empty-state" role="status">

      <RefreshCw
        size={28}
        className="tm-spin"
      />

      <h3>Loading information...</h3>

    </div>
  );
}

/* =========================================
   EMPTY STATE
========================================= */

function EmptyState({
  title = "No records found",
  description,
  icon: Icon = ClipboardList,
}) {
  return (
    <div className="tm-empty-state">

      <div className="tm-empty-icon">
        <Icon size={28} />
      </div>

      <h3>{title}</h3>

      {description && <p>{description}</p>}

    </div>
  );
}

/* =========================================
   ERROR MESSAGE
========================================= */

function ErrorMessage({
  message,
  onRetry,
}) {
  if (!message) return null;

  return (
    <div
      className="tm-message tm-message-error"
      role="alert"
    >

      <AlertCircle size={18} />

      <span>{message}</span>

      {onRetry && (
        <button
          type="button"
          className="tm-text-button"
          onClick={onRetry}
        >
          Retry
        </button>
      )}

    </div>
  );
}

/* =========================================
   PAGINATION
========================================= */

function Pagination({
  page,
  total,
  limit = PAGE_LIMIT,
  onChange,
  disabled = false,
}) {
  const totalPages = Math.max(
    1,
    Math.ceil(total / limit)
  );

  return (
    <div className="tm-pagination">

      <span className="tm-pagination-total">
        Total: {formatNumber(total)}
      </span>

      <div className="tm-pagination-buttons">

        <button
          type="button"
          className="tm-button tm-button-secondary"
          disabled={disabled || page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ArrowLeft size={14} />
          Previous
        </button>

        <span>
          Page {page} of {totalPages}
        </span>

        <button
          type="button"
          className="tm-button tm-button-secondary"
          disabled={disabled || page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next
          <ArrowRight size={14} />
        </button>

      </div>

    </div>
  );
}

/* =========================================
   AGENT PROFILE
========================================= */

function AgentProfile({ agent }) {
  return (
    <div className="tm-agent-profile">

      <div className="tm-agent-avatar">
        {initials(agent.full_name)}
      </div>

      <div className="tm-agent-profile-info">

        <strong>
          {agent.full_name}
        </strong>

        <span>
          {agent.employee_id || "—"}
        </span>

      </div>

    </div>
  );
}

/* =========================================
   WORKLOAD PROGRESS BAR
========================================= */

function WorkloadBar({
  percentage = 0,
}) {
  const value = Number(percentage || 0);

  return (
    <div className="tm-progress-wrapper">

      <div className="tm-progress-label">

        <span>Workload</span>

        <strong>{value.toFixed(0)}%</strong>

      </div>

      <div
        className="tm-progress-track"
        role="progressbar"
        aria-label="Agent workload"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(value, 100)}
      >

        <div
          className={`tm-progress-fill tm-progress-${getWorkloadClass(
            value
          )}`}
          style={{
            width: `${Math.min(
              100,
              Math.max(0, value)
            )}%`,
          }}
        />

      </div>

    </div>
  );
}

/* =========================================
   COMMON POPUP CARD / MODAL
========================================= */

function ModalCard({
  title,
  description,
  icon: Icon = ClipboardList,
  children,
  onClose,
  saving = false,
  wide = false,
}) {
  const dialogRef = useRef(null);

  const titleId = React.useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  function handleClose() {
    if (!saving) {
      onClose();
    }
  }

  function handleBackdropClick(event) {
    if (event.target !== event.currentTarget) {
      return;
    }

    const rectangle =
      event.currentTarget.getBoundingClientRect();

    const outside =
      event.clientX < rectangle.left ||
      event.clientX > rectangle.right ||
      event.clientY < rectangle.top ||
      event.clientY > rectangle.bottom;

    if (outside) {
      handleClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`tm-modal ${
        wide ? "tm-modal-wide" : ""
      }`}
      aria-labelledby={titleId}
      onClick={handleBackdropClick}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
    >

      <div className="tm-modal-header">

        <div className="tm-modal-heading">

          <div className="tm-modal-icon">
            <Icon size={25} />
          </div>

          <div>

            <h2 id={titleId}>
              {title}
            </h2>

            {description && (
              <p>{description}</p>
            )}

          </div>

        </div>

        <button
          type="button"
          className="tm-modal-close"
          onClick={handleClose}
          disabled={saving}
          aria-label="Close popup"
        >
          <X size={21} />
        </button>

      </div>

      {children}

    </dialog>
  );
}

/* =========================================
   CREATE INTERNAL TASK MODAL
========================================= */

function CreateTaskModal({
  agents,
  onClose,
  onCreated,
}) {
  const [form, setForm] = useState({
    ...INITIAL_TASK_FORM,
  });

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const activeAgents = agents.filter(
    (agent) => agent.is_active
  );

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function createTask(event) {
    event.preventDefault();

    if (saving) return;

    setError("");

    if (!form.title.trim()) {
      setError("Task title is required.");
      return;
    }

    if (!form.assigned_to) {
      setError("Please select an agent.");
      return;
    }

    if (!form.due_date) {
      setError("Please select a due date.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: form.title.trim(),

        description:
          form.description.trim(),

        assigned_to:
          Number(form.assigned_to),

        priority:
          form.priority,

        due_date:
          form.due_date,
      };

      const { data } = await api.post(
        `${API_URL}/tasks`,
        payload
      );

      onCreated(data);

    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalCard
      title="Create Internal Task"
      description="Assign a task to your department agent."
      icon={ClipboardList}
      onClose={onClose}
      saving={saving}
    >

      <form
        className="tm-modal-form"
        onSubmit={createTask}
      >

        <div className="tm-modal-body">

          <ErrorMessage message={error} />

          {/* TASK TITLE */}

          <div className="tm-form-field">

            <label htmlFor="tm-task-title">
              Task Title <span>*</span>
            </label>

            <input
              id="tm-task-title"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Enter task title"
              maxLength={255}
              autoFocus
              required
              disabled={saving}
            />

          </div>

          {/* DESCRIPTION */}

          <div className="tm-form-field">

            <label htmlFor="tm-description">
              Description
            </label>

            <textarea
              id="tm-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Describe the task..."
              rows={4}
              maxLength={5000}
              disabled={saving}
            />

          </div>

          {/* ASSIGNED AGENT */}

          <div className="tm-form-field">

            <label htmlFor="tm-assigned-agent">
              Assigned Agent <span>*</span>
            </label>

            <select
              id="tm-assigned-agent"
              name="assigned_to"
              value={form.assigned_to}
              onChange={handleChange}
              required
              disabled={
                saving ||
                activeAgents.length === 0
              }
            >

              <option value="">
                Select department agent
              </option>

              {activeAgents.map((agent) => (
                <option
                  key={agent.id}
                  value={agent.id}
                >
                  {agent.full_name}

                  {agent.sub_department
                    ? ` — ${agent.sub_department}`
                    : ""}
                </option>
              ))}

            </select>

            {activeAgents.length === 0 && (
              <small className="tm-field-warning">
                No active department agents available.
              </small>
            )}

          </div>

          {/* PRIORITY AND DUE DATE */}

          <div className="tm-form-grid">

            <div className="tm-form-field">

              <label htmlFor="tm-task-priority">
                Priority
              </label>

              <select
                id="tm-task-priority"
                name="priority"
                value={form.priority}
                onChange={handleChange}
                disabled={saving}
              >

                {PRIORITIES.map((priority) => (
                  <option
                    key={priority}
                    value={priority}
                  >
                    {priority}
                  </option>
                ))}

              </select>

            </div>

            <div className="tm-form-field">

              <label htmlFor="tm-task-due-date">
                Due Date <span>*</span>
              </label>

              <input
                id="tm-task-due-date"
                type="date"
                name="due_date"
                value={form.due_date}
                onChange={handleChange}
                required
                disabled={saving}
              />

            </div>

          </div>

        </div>

        {/* MODAL FOOTER */}

        <div className="tm-modal-footer">

          <button
            type="button"
            className="tm-button tm-button-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="tm-button tm-button-primary"
            disabled={
              saving ||
              activeAgents.length === 0
            }
          >

            {saving ? (
              <>
                <RefreshCw
                  size={16}
                  className="tm-spin"
                />
                Creating...
              </>
            ) : (
              <>
                <Plus size={17} />
                Create Task
              </>
            )}

          </button>

        </div>

      </form>

    </ModalCard>
  );
}

/* =========================================
   TASK DETAILS MODAL
========================================= */

function TaskDetailsModal({
  task,
  onClose,
  onUpdated,
}) {
  const [currentTask, setCurrentTask] =
    useState(task);

  const [status, setStatus] =
    useState(task.status);

  const [remarks, setRemarks] =
    useState("");

  const [history, setHistory] =
    useState([]);

  const [historyLoading, setHistoryLoading] =
    useState(true);

  const [historyError, setHistoryError] =
    useState("");

  const [historyRefresh, setHistoryRefresh] =
    useState(0);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  /* LOAD TASK HISTORY */

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    setHistoryLoading(true);
    setHistoryError("");

    async function loadHistory() {
      try {
        const { data } = await api.get(
          `${API_URL}/tasks/${task.id}/history`,
          {
            signal: controller.signal,
          }
        );

        if (active) {
          setHistory(
            Array.isArray(data) ? data : []
          );
        }

      } catch (error) {
        if (active) {
          setHistoryError(
            getErrorMessage(error)
          );
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    }

    loadHistory();

    return () => {
      active = false;
      controller.abort();
    };

  }, [task.id, historyRefresh]);

  /* UPDATE TASK STATUS */

  async function updateTask(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { data } = await api.patch(
        `${API_URL}/tasks/${task.id}`,
        {
          status,
          remarks: remarks.trim(),
        }
      );

      setCurrentTask(data);
      setStatus(data.status);
      setRemarks("");

      setSuccess(
        "Task updated successfully."
      );

      setHistoryRefresh(
        (value) => value + 1
      );

      onUpdated(data);

    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalCard
      title="Task Details"
      description={currentTask.task_number}
      icon={ClipboardList}
      onClose={onClose}
      saving={saving}
      wide
    >

      <div className="tm-modal-body">

        <ErrorMessage message={error} />

        {success && (
          <div
            className="tm-message tm-message-success"
            role="status"
          >
            <CheckCircle size={18} />
            {success}
          </div>
        )}

        {/* TASK INFORMATION */}

        <div className="tm-task-details-header">

          <div>
            <h3>{currentTask.title}</h3>

            <div className="tm-inline-badges">

              <PriorityBadge
                priority={currentTask.priority}
              />

              <TaskStatusBadge
                status={currentTask.status}
              />

              {currentTask.is_overdue && (
                <span className="tm-overdue">
                  Overdue
                </span>
              )}

            </div>
          </div>

        </div>

        <div className="tm-details-grid">

          <div className="tm-detail-item">

            <span>Assigned Agent</span>

            <strong>
              {currentTask.agent_name || "—"}
            </strong>

          </div>

          <div className="tm-detail-item">

            <span>Created By</span>

            <strong>
              {currentTask.created_by || "—"}
            </strong>

          </div>

          <div className="tm-detail-item">

            <span>Due Date</span>

            <strong>
              {formatDate(currentTask.due_date)}
            </strong>

          </div>

          <div className="tm-detail-item">

            <span>Created Date</span>

            <strong>
              {formatDateTime(currentTask.created_at)}
            </strong>

          </div>

          <div className="tm-detail-item">

            <span>Completed Date</span>

            <strong>
              {formatDateTime(
                currentTask.completed_at
              )}
            </strong>

          </div>

          <div className="tm-detail-item">

            <span>Last Updated</span>

            <strong>
              {formatDateTime(
                currentTask.updated_at
              )}
            </strong>

          </div>

        </div>

        <div className="tm-description-card">

          <h4>Description</h4>

          <p>
            {currentTask.description ||
              "No description provided."}
          </p>

        </div>

        {/* UPDATE TASK */}

        <form
          className="tm-task-update-form"
          onSubmit={updateTask}
        >

          <h3>Update Task Status</h3>

          <div className="tm-form-field">

            <label htmlFor="tm-update-status">
              Status
            </label>

            <select
              id="tm-update-status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value)
              }
              disabled={saving}
            >

              {TASK_STATUSES.map((item) => (
                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>
              ))}

            </select>

          </div>

          <div className="tm-form-field">

            <label htmlFor="tm-task-remarks">
              Remarks
            </label>

            <textarea
              id="tm-task-remarks"
              value={remarks}
              onChange={(event) =>
                setRemarks(event.target.value)
              }
              placeholder="Enter progress or update remarks..."
              rows={3}
              maxLength={2000}
              disabled={saving}
            />

          </div>

          <div className="tm-form-actions">

            <button
              type="submit"
              className="tm-button tm-button-primary"
              disabled={saving}
            >

              {saving ? (
                <RefreshCw
                  size={16}
                  className="tm-spin"
                />
              ) : (
                <Check size={16} />
              )}

              {saving
                ? "Saving..."
                : "Update Task"}

            </button>

          </div>

        </form>

        {/* TASK HISTORY */}

        <div className="tm-history-section">

          <div className="tm-section-heading">

            <History size={19} />

            <h3>Task History</h3>

          </div>

          {historyLoading ? (

            <LoadingState />

          ) : historyError ? (

            <ErrorMessage
              message={historyError}
              onRetry={() =>
                setHistoryRefresh(
                  (value) => value + 1
                )
              }
            />

          ) : history.length === 0 ? (

            <p className="tm-muted">
              No task history available.
            </p>

          ) : (

            <div className="tm-history-list">

              {history.map((item) => (
                <div
                  key={item.id}
                  className="tm-history-item"
                >

                  <div className="tm-history-dot" />

                  <div className="tm-history-content">

                    <strong>
                      {item.old_status
                        ? `${item.old_status} → ${item.new_status}`
                        : item.new_status}
                    </strong>

                    <p>
                      {item.remarks ||
                        "Task updated"}
                    </p>

                    <span>
                      {item.changed_by || "System"}
                      {" · "}
                      {formatDateTime(item.created_at)}
                    </span>

                  </div>

                </div>
              ))}

            </div>

          )}

        </div>

      </div>

      <div className="tm-modal-footer">

        <button
          type="button"
          className="tm-button tm-button-secondary"
          onClick={onClose}
          disabled={saving}
        >
          Close
        </button>

      </div>

    </ModalCard>
  );
}

/* =========================================
   DEPARTMENT AGENTS VIEW
========================================= */

function DepartmentAgents({
  agents,
  summary,
  loading,
}) {
  const [search, setSearch] = useState("");

  const [accountStatus, setAccountStatus] =
    useState("All");

  const [module, setModule] =
    useState("All");

  const modules = useMemo(
    () => [
      ...new Set(
        agents
          .map((agent) => agent.sub_department)
          .filter(Boolean)
      ),
    ].sort(),
    [agents]
  );

  const filteredAgents = useMemo(() => {
    const text = search.trim().toLowerCase();

    return agents.filter((agent) => {
      const matchesSearch = [
        agent.full_name,
        agent.employee_id,
        agent.email,
        agent.designation,
        agent.sub_department,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(text)
      );

      const matchesStatus =
        accountStatus === "All" ||
        (
          accountStatus === "Active" &&
          agent.is_active
        ) ||
        (
          accountStatus === "Inactive" &&
          !agent.is_active
        );

      const matchesModule =
        module === "All" ||
        agent.sub_department === module;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesModule
      );
    });

  }, [agents, search, accountStatus, module]);

  return (
    <>

      <div className="tm-stat-grid">

        <StatCard
          title="Total Agents"
          value={formatNumber(summary.total_agents)}
          icon={Users}
          color="purple"
        />

        <StatCard
          title="Active Agents"
          value={formatNumber(summary.active_agents)}
          icon={UserCheck}
          color="green"
        />

        <StatCard
          title="Inactive Agents"
          value={formatNumber(summary.inactive_agents)}
          icon={UserX}
          color="red"
        />

        <StatCard
          title="Available Agents"
          value={formatNumber(summary.available_agents)}
          icon={CheckCircle}
          color="blue"
          description="Below workload capacity"
        />

      </div>

      <section className="tm-panel">

        <div className="tm-panel-heading">

          <h2>Department Agent Directory</h2>

          <span className="tm-muted">
            {filteredAgents.length} agents
          </span>

        </div>

        <div className="tm-filter-bar">

          <div className="tm-search">

            <Search size={17} />

            <input
              aria-label="Search agents"
              placeholder="Search name, employee ID or email..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

          </div>

          {modules.length > 0 && (
            <select
              value={module}
              aria-label="Filter SAP module"
              onChange={(event) =>
                setModule(event.target.value)
              }
            >

              <option value="All">
                All Modules
              </option>

              {modules.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}

            </select>
          )}

          <select
            value={accountStatus}
            aria-label="Filter account status"
            onChange={(event) =>
              setAccountStatus(event.target.value)
            }
          >
            <option value="All">
              All Statuses
            </option>

            <option value="Active">
              Active
            </option>

            <option value="Inactive">
              Inactive
            </option>
          </select>

        </div>

        {loading ? (

          <LoadingState />

        ) : filteredAgents.length === 0 ? (

          <EmptyState
            title="No agents found"
            icon={Users}
          />

        ) : (

          <div className="tm-table-wrapper">

            <table className="tm-table">

              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Email</th>
                  <th>Designation</th>
                  <th>Department</th>
                  <th>Module</th>
                  <th>Active Tickets</th>
                  <th>Resolved</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>

                {filteredAgents.map((agent) => (
                  <tr key={agent.id}>

                    <td>
                      <AgentProfile agent={agent} />
                    </td>

                    <td>{agent.email || "—"}</td>

                    <td>
                      {agent.designation || "—"}
                    </td>

                    <td>{agent.department}</td>

                    <td>
                      {agent.sub_department || "—"}
                    </td>

                    <td>
                      <strong>
                        {agent.active_workload}
                      </strong>
                    </td>

                    <td>{agent.resolved_total}</td>

                    <td>
                      <span
                        className={`tm-status ${
                          agent.is_active
                            ? "tm-status-active"
                            : "tm-status-inactive"
                        }`}
                      >
                        <span className="tm-status-dot" />

                        {agent.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

        )}

      </section>

    </>
  );
}

/* =========================================
   AGENT PERFORMANCE VIEW
========================================= */

function AgentPerformance({
  agents,
  summary,
  loading,
  dates,
  onApplyDates,
}) {
  const [filters, setFilters] =
    useState(dates);

  const [dateError, setDateError] =
    useState("");

  const [search, setSearch] =
    useState("");

  const filteredAgents = useMemo(() => {
    const text = search.trim().toLowerCase();

    return agents.filter((agent) =>
      [
        agent.full_name,
        agent.employee_id,
        agent.sub_department,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(text)
      )
    );

  }, [agents, search]);

  function applyFilters(event) {
    event.preventDefault();

    setDateError("");

    if (filters.date_from > filters.date_to) {
      setDateError("Select a valid date range.");
      return;
    }

    const days =
      (
        new Date(filters.date_to) -
        new Date(filters.date_from)
      ) / 86400000;

    if (days > 366) {
      setDateError(
        "Maximum report period is 366 days."
      );
      return;
    }

    onApplyDates({
      ...filters,
    });
  }

  const chartAgents = [...filteredAgents]
    .sort(
      (a, b) => b.resolved - a.resolved
    )
    .slice(0, 10);

  const maxResolved = Math.max(
    1,
    ...chartAgents.map(
      (agent) => agent.resolved || 0
    )
  );

  return (
    <>

      <section className="tm-panel">

        <form
          className="tm-date-filters"
          onSubmit={applyFilters}
        >

          <div className="tm-form-field">

            <label htmlFor="tm-date-from">
              From Date
            </label>

            <input
              id="tm-date-from"
              type="date"
              value={filters.date_from}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  date_from: event.target.value,
                }))
              }
              required
            />

          </div>

          <div className="tm-form-field">

            <label htmlFor="tm-date-to">
              To Date
            </label>

            <input
              id="tm-date-to"
              type="date"
              value={filters.date_to}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  date_to: event.target.value,
                }))
              }
              required
            />

          </div>

          <button
            type="submit"
            className="tm-button tm-button-primary"
            disabled={loading}
          >
            <Search size={16} />
            Apply Filters
          </button>

        </form>

        <ErrorMessage message={dateError} />

      </section>

      <div className="tm-stat-grid">

        <StatCard
          title="Resolved Tickets"
          value={formatNumber(summary.resolved)}
          icon={CheckCircle}
          color="green"
        />

        <StatCard
          title="SLA Compliance"
          value={formatPercentage(
            summary.sla_compliance
          )}
          icon={Gauge}
          color="purple"
        />

        <StatCard
          title="Average Resolution Time"
          value={formatHours(
            summary.average_resolution_hours
          )}
          icon={Clock}
          color="orange"
        />

        <StatCard
          title="Average Feedback Rating"
          value={formatRating(summary.rating)}
          icon={Star}
          color="blue"
        />

      </div>

      <section className="tm-panel">

        <div className="tm-panel-heading">
          <h2>Ticket Resolution by Agent</h2>
        </div>

        {loading ? (

          <LoadingState />

        ) : chartAgents.length === 0 ? (

          <EmptyState
            title="No performance records"
            icon={TrendingUp}
          />

        ) : (

          <div className="tm-performance-chart">

            {chartAgents.map((agent) => (
              <div
                key={agent.id}
                className="tm-chart-row"
              >

                <span className="tm-chart-agent">
                  {agent.full_name}
                </span>

                <div className="tm-chart-track">

                  <div
                    className="tm-chart-bar"
                    style={{
                      width: `${
                        (agent.resolved /
                          maxResolved) * 100
                      }%`,
                    }}
                  />

                </div>

                <strong>
                  {agent.resolved}
                </strong>

              </div>
            ))}

          </div>

        )}

      </section>

      <section className="tm-panel">

        <div className="tm-panel-heading">

          <h2>Agent Performance Report</h2>

        </div>

        <div className="tm-filter-bar">

          <div className="tm-search">

            <Search size={17} />

            <input
              placeholder="Search agents..."
              aria-label="Search performance report"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

          </div>

        </div>

        {loading ? (

          <LoadingState />

        ) : filteredAgents.length === 0 ? (

          <EmptyState />

        ) : (

          <div className="tm-table-wrapper">

            <table className="tm-table">

              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Module</th>
                  <th>Resolved</th>
                  <th>SLA Met</th>
                  <th>SLA Breached</th>
                  <th>SLA Compliance</th>
                  <th>Avg. Resolution</th>
                  <th>Feedback Rating</th>
                </tr>
              </thead>

              <tbody>

                {filteredAgents.map((agent) => (
                  <tr key={agent.id}>

                    <td>
                      <AgentProfile agent={agent} />
                    </td>

                    <td>
                      {agent.sub_department || "—"}
                    </td>

                    <td>{agent.resolved}</td>

                    <td>
                      <span className="tm-text-success">
                        {agent.sla_met}
                      </span>
                    </td>

                    <td>
                      <span className="tm-text-danger">
                        {agent.sla_breached}
                      </span>
                    </td>

                    <td>
                      {formatPercentage(
                        agent.sla_compliance
                      )}
                    </td>

                    <td>
                      {formatHours(
                        agent.average_resolution_hours
                      )}
                    </td>

                    <td>

                      <div className="tm-rating">

                        <Star size={14} />

                        {formatRating(agent.rating)}

                      </div>

                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

        )}

      </section>

    </>
  );
}

/* =========================================
   WORKLOAD MANAGEMENT VIEW
========================================= */

function WorkloadManagement({
  agents,
  summary,
  departmentCode,
  queue,
  search,
  onSearch,
  page,
  onPage,
  loading,
  onRefresh,
}) {
  const [selectedAgents, setSelectedAgents] =
    useState({});

  const [assigning, setAssigning] =
    useState(null);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const activeAgents = agents.filter(
    (agent) => agent.is_active
  );

  /* SAP MODULE VALIDATION */

  function getEligibleAgents(ticket) {
    if (
      String(departmentCode || "")
        .toUpperCase() !== "SAP"
    ) {
      return activeAgents;
    }

    if (
      !ticket.sub_department_id ||
      String(ticket.category || "")
        .trim()
        .toLowerCase() === "unclassified"
    ) {
      return [];
    }

    return activeAgents.filter(
      (agent) =>
        String(agent.sub_department_id) ===
        String(ticket.sub_department_id)
    );
  }

  /* ASSIGN APPROVED TICKET */

  async function assignTicket(ticket) {
    if (assigning !== null) return;

    const agentId = Number(
      selectedAgents[ticket.id]
    );

    setError("");
    setSuccess("");

    if (
      !agentId ||
      !getEligibleAgents(ticket).some(
        (agent) => agent.id === agentId
      )
    ) {
      setError(
        "Please select an eligible department agent."
      );
      return;
    }

    setAssigning(ticket.id);

    try {
      await api.post(
        `${API_URL}/workload/${ticket.id}/assign`,
        {
          agent_id: agentId,
        }
      );

      setSuccess(
        `${ticket.ticket_number} assigned successfully.`
      );

      setSelectedAgents((previous) => {
        const next = { ...previous };

        delete next[ticket.id];

        return next;
      });

      onRefresh();

    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setAssigning(null);
    }
  }

  return (
    <>

      <div className="tm-stat-grid">

        <StatCard
          title="Active Workload"
          value={formatNumber(
            summary.active_workload
          )}
          icon={Layers}
          color="purple"
        />

        <StatCard
          title="Available Capacity"
          value={formatNumber(
            summary.available_capacity
          )}
          icon={Gauge}
          color="green"
        />

        <StatCard
          title="High Workload Agents"
          value={formatNumber(
            summary.high_workload
          )}
          icon={AlertCircle}
          color="orange"
        />

        <StatCard
          title="Approved Unassigned"
          value={formatNumber(summary.unassigned)}
          icon={UserX}
          color="blue"
        />

      </div>

      {/* AGENT WORKLOAD CARDS */}

      <section className="tm-panel">

        <div className="tm-panel-heading">
          <h2>Agent Workload</h2>
        </div>

        {loading ? (

          <LoadingState />

        ) : activeAgents.length === 0 ? (

          <EmptyState
            title="No active agents"
            icon={Users}
          />

        ) : (

          <div className="tm-workload-grid">

            {activeAgents.map((agent) => (

              <div
                key={agent.id}
                className="tm-workload-card"
              >

                <AgentProfile agent={agent} />

                <div className="tm-workload-module">

                  <Briefcase size={14} />

                  {agent.sub_department ||
                    agent.department}

                </div>

                <div className="tm-workload-numbers">

                  <div>

                    <span>Active</span>

                    <strong>
                      {agent.active_workload}
                    </strong>

                  </div>

                  <div>

                    <span>Capacity</span>

                    <strong>
                      {agent.capacity}
                    </strong>

                  </div>

                  <div>

                    <span>Available</span>

                    <strong>
                      {agent.available_capacity}
                    </strong>

                  </div>

                </div>

                <WorkloadBar
                  percentage={
                    agent.workload_percentage
                  }
                />

                <div className="tm-workload-details">

                  <span>
                    Assigned: {agent.assigned}
                  </span>

                  <span>
                    In Progress: {agent.in_progress}
                  </span>

                  <span>
                    Pending User: {agent.pending_user}
                  </span>

                  <span>
                    On Hold: {agent.on_hold}
                  </span>

                </div>

              </div>

            ))}

          </div>

        )}

      </section>

      {/* APPROVED UNASSIGNED QUEUE */}

      <section className="tm-panel">

        <div className="tm-panel-heading">

          <h2>Approved Unassigned Tickets</h2>

          <span className="tm-muted">
            Awaiting assignment
          </span>

        </div>

        <ErrorMessage message={error} />

        {success && (
          <div
            className="tm-message tm-message-success"
            role="status"
          >
            <CheckCircle size={18} />
            {success}
          </div>
        )}

        <div className="tm-filter-bar">

          <div className="tm-search">

            <Search size={17} />

            <input
              value={search}
              aria-label="Search unassigned tickets"
              placeholder="Search ticket ID, subject or service..."
              onChange={(event) =>
                onSearch(event.target.value)
              }
            />

          </div>

        </div>

        {loading ? (

          <LoadingState />

        ) : queue.items.length === 0 ? (

          <EmptyState
            title="No approved unassigned tickets"
            description="Approved tickets awaiting assignment will appear here."
          />

        ) : (

          <div className="tm-table-wrapper">

            <table className="tm-table">

              <thead>
                <tr>
                  <th>Ticket ID / Subject</th>
                  <th>Service</th>
                  <th>Priority</th>
                  <th>Approval</th>
                  <th>Created Date</th>
                  <th>Assign Agent</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {queue.items.map((ticket) => {
                  const eligibleAgents =
                    getEligibleAgents(ticket);

                  return (
                    <tr key={ticket.id}>

                      <td>

                        <div className="tm-ticket-cell">

                          <strong>
                            {ticket.ticket_number}
                          </strong>

                          <span>
                            {ticket.subject}
                          </span>

                        </div>

                      </td>

                      <td>{ticket.category}</td>

                      <td>

                        <PriorityBadge
                          priority={ticket.priority}
                        />

                      </td>

                      <td>

                        <span className="tm-status tm-status-active">
                          Approved
                        </span>

                      </td>

                      <td>
                        {formatDateTime(
                          ticket.created_at
                        )}
                      </td>

                      <td>

                        <select
                          className="tm-agent-select"
                          aria-label={`Assign ${ticket.ticket_number}`}
                          value={
                            selectedAgents[ticket.id] ||
                            ""
                          }
                          disabled={
                            eligibleAgents.length === 0 ||
                            assigning !== null
                          }
                          onChange={(event) =>
                            setSelectedAgents(
                              (previous) => ({
                                ...previous,

                                [ticket.id]:
                                  event.target.value,
                              })
                            )
                          }
                        >

                          <option value="">

                            {eligibleAgents.length === 0
                              ? "No eligible agents"
                              : "Select Agent"}

                          </option>

                          {eligibleAgents.map(
                            (agent) => (
                              <option
                                key={agent.id}
                                value={agent.id}
                              >
                                {agent.full_name}
                                {" "}
                                ({agent.active_workload})
                              </option>
                            )
                          )}

                        </select>

                      </td>

                      <td>

                        <button
                          type="button"
                          className="tm-button tm-button-primary tm-button-small"
                          onClick={() =>
                            assignTicket(ticket)
                          }
                          disabled={
                            !selectedAgents[ticket.id] ||
                            assigning !== null
                          }
                        >

                          {assigning === ticket.id
                            ? "Assigning..."
                            : "Assign"}

                        </button>

                      </td>

                    </tr>
                  );
                })}

              </tbody>

            </table>

          </div>

        )}

        <Pagination
          page={page}
          total={queue.total}
          onChange={onPage}
          disabled={
            loading || assigning !== null
          }
        />

      </section>

    </>
  );
}

/* =========================================
   KANBAN TASK CARD
========================================= */

function TaskCard({
  task,
  onView,
}) {
  return (
    <button
      type="button"
      className={`tm-task-card ${
        task.is_overdue
          ? "tm-task-card-overdue"
          : ""
      }`}
      onClick={() => onView(task)}
    >

      <div className="tm-task-card-top">

        <span className="tm-task-number">
          {task.task_number}
        </span>

        <PriorityBadge
          priority={task.priority}
        />

      </div>

      <h3>{task.title}</h3>

      <p className="tm-task-description">

        {task.description ||
          "No description provided."}

      </p>

      <div className="tm-task-card-agent">

        <div className="tm-task-avatar">
          {initials(task.agent_name)}
        </div>

        <span>
          {task.agent_name || "Unknown Agent"}
        </span>

      </div>

      <div className="tm-task-card-footer">

        <span
          className={
            task.is_overdue
              ? "tm-due-overdue"
              : "tm-task-date"
          }
        >

          <CalendarDays size={14} />

          {formatDate(task.due_date)}

        </span>

        {task.is_overdue ? (

          <span className="tm-overdue">
            Overdue
          </span>

        ) : (

          <span className="tm-view-task">
            <Eye size={15} />
            View
          </span>

        )}

      </div>

    </button>
  );
}

/* =========================================
   TASK MANAGEMENT VIEW
========================================= */

function TaskManagement({
  tasks,
  search,
  onSearch,
  status,
  onStatus,
  page,
  onPage,
  loading,
  onViewTask,
}) {
  const summary = tasks.summary || {};

  const columns = [
    {
      status: "To Do",
      color: "todo",
    },
    {
      status: "In Progress",
      color: "progress",
    },
    {
      status: "Completed",
      color: "completed",
    },
  ];

  return (
    <>

      {/* TASK STATISTICS */}

      <div className="tm-stat-grid tm-task-stat-grid">

        <StatCard
          title="Total Tasks"
          value={formatNumber(summary.total)}
          icon={ClipboardList}
          color="purple"
        />

        <StatCard
          title="To Do"
          value={formatNumber(summary.todo)}
          icon={ClipboardList}
          color="blue"
        />

        <StatCard
          title="In Progress"
          value={formatNumber(summary.in_progress)}
          icon={Clock}
          color="orange"
        />

        <StatCard
          title="Completed"
          value={formatNumber(summary.completed)}
          icon={CheckCircle}
          color="green"
        />

        <StatCard
          title="Overdue"
          value={formatNumber(summary.overdue)}
          icon={AlertCircle}
          color="red"
        />

      </div>

      {/* TASK BOARD */}

      <section className="tm-panel tm-task-board-panel">

        <div className="tm-panel-heading">

          <h2>Task Board</h2>

        </div>

        <div className="tm-filter-bar">

          <div className="tm-search">

            <Search size={17} />

            <input
              value={search}
              aria-label="Search tasks"
              placeholder="Search tasks..."
              onChange={(event) =>
                onSearch(event.target.value)
              }
            />

          </div>

          <select
            aria-label="Filter task status"
            value={status}
            onChange={(event) =>
              onStatus(event.target.value)
            }
          >

            <option value="All">
              All Statuses
            </option>

            {TASK_STATUSES.map((item) => (
              <option
                key={item}
                value={item}
              >
                {item}
              </option>
            ))}

          </select>

        </div>

        {loading ? (

          <LoadingState />

        ) : (

          <div className="tm-kanban-board">

            {columns
              .filter(
                (column) =>
                  status === "All" ||
                  status === column.status
              )
              .map((column) => {

                const items =
                  tasks.items.filter(
                    (task) =>
                      task.status === column.status
                  );

                return (
                  <section
                    key={column.status}
                    className={`tm-kanban-column tm-column-${column.color}`}
                  >

                    <div className="tm-kanban-header">

                      <div className="tm-kanban-title">

                        <span className="tm-kanban-dot" />

                        <h3>
                          {column.status}
                        </h3>

                      </div>

                      <span className="tm-kanban-count">
                        {items.length}
                      </span>

                    </div>

                    <div className="tm-kanban-items">

                      {items.length === 0 ? (

                        <div className="tm-kanban-empty">

                          <ClipboardList size={24} />

                          <span>No tasks</span>

                        </div>

                      ) : (

                        items.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            onView={onViewTask}
                          />
                        ))

                      )}

                    </div>

                  </section>
                );
              })}

          </div>

        )}

        <Pagination
          page={page}
          total={tasks.total}
          onChange={onPage}
          disabled={loading}
        />

      </section>

    </>
  );
}

/* =========================================
   MAIN TEAM MANAGEMENT COMPONENT
========================================= */

export default function TeamManagement({
  view = "department-agents",
}) {

  const config =
    VIEW_CONFIG[view] ||
    VIEW_CONFIG["department-agents"];

  const PageIcon = config.icon;

  const [overview, setOverview] = useState({
    department: "",
    department_code: "",
    agents: [],
    summary: {},
  });

  const [queue, setQueue] = useState({
    total: 0,
    items: [],
  });

  const [tasks, setTasks] = useState({
    total: 0,
    items: [],
    summary: {},
  });

  const [dates, setDates] =
    useState(getDefaultDates);

  const [search, setSearch] =
    useState("");

  const [taskStatus, setTaskStatus] =
    useState("All");

  const [page, setPage] =
    useState(1);

  const [refreshCount, setRefreshCount] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [showCreateTask, setShowCreateTask] =
    useState(false);

  const [selectedTask, setSelectedTask] =
    useState(null);

  /* =====================================
     REFRESH DATA
  ===================================== */

  function refresh() {
    setRefreshCount(
      (value) => value + 1
    );
  }

  /* =====================================
     SEARCH AND FILTERS
  ===================================== */

  function handleSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function handleTaskStatus(value) {
    setTaskStatus(value);
    setPage(1);
  }

  /* =====================================
     LOAD TEAM MANAGEMENT DATA
  ===================================== */

  useEffect(() => {
    let active = true;

    const controller =
      new AbortController();

    setLoading(true);
    setError("");

    async function loadData() {
      try {
        const options = {
          signal: controller.signal,
        };

        const requests = [
          api.get(
            `${API_URL}/overview`,
            {
              ...options,

              params: {
                date_from: dates.date_from,
                date_to: dates.date_to,
              },
            }
          ),
        ];

        if (view === "workload-management") {
          requests.push(
            api.get(
              `${API_URL}/workload`,
              {
                ...options,

                params: {
                  search: search.trim(),
                  page,
                  limit: PAGE_LIMIT,
                },
              }
            )
          );
        }

        if (view === "task-management") {
          requests.push(
            api.get(
              `${API_URL}/tasks`,
              {
                ...options,

                params: {
                  search: search.trim(),
                  status: taskStatus,
                  page,
                  limit: PAGE_LIMIT,
                },
              }
            )
          );
        }

        const responses =
          await Promise.all(requests);

        if (!active) return;

        setOverview(responses[0].data);

        if (view === "workload-management") {
          const data = responses[1].data;

          setQueue(data);

          const maxPage = Math.max(
            1,
            Math.ceil(data.total / PAGE_LIMIT)
          );

          if (page > maxPage) {
            setPage(maxPage);
          }
        }

        if (view === "task-management") {
          const data = responses[1].data;

          setTasks(data);

          const maxPage = Math.max(
            1,
            Math.ceil(data.total / PAGE_LIMIT)
          );

          if (page > maxPage) {
            setPage(maxPage);
          }
        }

      } catch (error) {
        if (active) {
          setError(getErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    const timer = setTimeout(
      loadData,
      search ? 250 : 0
    );

    return () => {
      active = false;

      clearTimeout(timer);

      controller.abort();
    };

  }, [
    view,
    dates.date_from,
    dates.date_to,
    search,
    taskStatus,
    page,
    refreshCount,
  ]);

  /* =====================================
     TASK CREATED SUCCESSFULLY
  ===================================== */

  function handleTaskCreated(task) {
    setShowCreateTask(false);

    setSuccess(
      `${task.task_number || "Task"} created successfully.`
    );

    setSearch("");
    setTaskStatus("All");
    setPage(1);

    refresh();
  }

  /* =====================================
     TASK UPDATED SUCCESSFULLY
  ===================================== */

  function handleTaskUpdated(task) {
    setSelectedTask(task);

    setTasks((previous) => ({
      ...previous,

      items: previous.items.map(
        (item) =>
          item.id === task.id
            ? task
            : item
      ),
    }));

    refresh();
  }

  const agents = overview.agents || [];

  const summary = overview.summary || {};

  /* =====================================
     MAIN PAGE UI
  ===================================== */

  return (
    <div className="tm-page">

      {/* PAGE HEADER */}

      <header className="tm-page-header">

        <div className="tm-page-heading">

          <div className="tm-page-icon">
            <PageIcon size={26} />
          </div>

          <div>

            <h1>{config.title}</h1>

            <p>{config.description}</p>

          </div>

        </div>

        <div className="tm-header-actions">

          <button
            type="button"
            className="tm-button tm-button-secondary"
            onClick={refresh}
            disabled={loading}
          >

            <RefreshCw
              size={16}
              className={
                loading ? "tm-spin" : ""
              }
            />

            Refresh

          </button>

          {view === "task-management" && (

            <button
              type="button"
              className="tm-button tm-button-primary"
              disabled={loading || Boolean(error)}
              onClick={() => {
                setSuccess("");
                setShowCreateTask(true);
              }}
            >

              <Plus size={19} />

              Create Task

            </button>

          )}

        </div>

      </header>

      {/* DEPARTMENT INFORMATION */}

      <div className="tm-department-banner">

        <div className="tm-department-info">

          <div className="tm-department-icon">
            <Building2 size={23} />
          </div>

          <div>

            <span>Assigned Department</span>

            <h3>
              {overview.department ||
                "Department Workspace"}
            </h3>

          </div>

        </div>

        <span className="tm-department-badge">

          <UserCheck size={14} />

          Manager Access

        </span>

      </div>

      {/* ERROR MESSAGE */}

      <ErrorMessage
        message={error}
        onRetry={refresh}
      />

      {/* SUCCESS MESSAGE */}

      {success && (
        <div
          className="tm-message tm-message-success"
          role="status"
        >

          <CheckCircle size={18} />

          <span>{success}</span>

          <button
            type="button"
            className="tm-message-close"
            aria-label="Dismiss message"
            onClick={() => setSuccess("")}
          >
            <X size={16} />
          </button>

        </div>
      )}

      {/* =================================
          DEPARTMENT AGENTS
      ================================= */}

      {!error &&
        view === "department-agents" && (

          <DepartmentAgents
            agents={agents}
            summary={summary}
            loading={loading}
          />

        )}

      {/* =================================
          AGENT PERFORMANCE
      ================================= */}

      {!error &&
        view === "agent-performance" && (

          <AgentPerformance
            agents={agents}
            summary={summary}
            loading={loading}
            dates={dates}
            onApplyDates={setDates}
          />

        )}

      {/* =================================
          WORKLOAD MANAGEMENT
      ================================= */}

      {!error &&
        view === "workload-management" && (

          <WorkloadManagement
            agents={agents}
            summary={summary}
            departmentCode={
              overview.department_code
            }
            queue={queue}
            search={search}
            onSearch={handleSearch}
            page={page}
            onPage={setPage}
            loading={loading}
            onRefresh={refresh}
          />

        )}

      {/* =================================
          TASK MANAGEMENT
      ================================= */}

      {!error &&
        view === "task-management" && (

          <TaskManagement
            tasks={tasks}
            search={search}
            onSearch={handleSearch}
            status={taskStatus}
            onStatus={handleTaskStatus}
            page={page}
            onPage={setPage}
            loading={loading}
            onViewTask={setSelectedTask}
          />

        )}

      {/* =================================
          CREATE TASK POPUP CARD
      ================================= */}

      {view === "task-management" &&
        showCreateTask && (

          <CreateTaskModal
            agents={agents}
            onClose={() =>
              setShowCreateTask(false)
            }
            onCreated={handleTaskCreated}
          />

        )}

      {/* =================================
          TASK DETAILS POPUP CARD
      ================================= */}

      {view === "task-management" &&
        selectedTask && (

          <TaskDetailsModal
            key={selectedTask.id}
            task={selectedTask}
            onClose={() =>
              setSelectedTask(null)
            }
            onUpdated={handleTaskUpdated}
          />

        )}

    </div>
  );
}