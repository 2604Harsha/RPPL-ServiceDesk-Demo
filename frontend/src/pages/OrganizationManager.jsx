import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import {
  Plus,
  Search,
  RefreshCw,
  Pencil,
  X,
  ArrowLeft,
  ChevronDown,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  Inbox,
} from "lucide-react";

import { Link } from "react-router-dom";

import api from "../api";

import OrganizationCharts from "./OrganizationCharts";

import "../styles/index.css";

/* =========================================
   HELPER FUNCTIONS
========================================= */

function createInitialForm(fields) {
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      field.type === "status"
        ? true
        : field.type === "multiple"
        ? []
        : field.defaultValue ?? "",
    ])
  );
}

function getRecordId(record) {
  return (
    record.id ??
    record.dept_id ??
    record.sub_department_id ??
    record.site_id ??
    record.role_id ??
    record.permission_id
  );
}

function getOptionName(option) {
  return (
    option.name ??
    option.label ??
    option.full_name ??
    option.role_name ??
    option.permission_name ??
    option.department_name ??
    String(getRecordId(option))
  );
}

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail;

  if (Array.isArray(detail)) {
    return detail
      .map((item) => item.msg || "Invalid value")
      .join(", ");
  }

  return (
    (typeof detail === "string" ? detail : "") ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

function getFieldValue(record, field) {
  if (record[field.name] !== undefined &&
      record[field.name] !== null) {
    return record[field.name];
  }

  if (field.name === "role_ids") {
    return (record.roles ?? []).map((role) =>
      typeof role === "object"
        ? getRecordId(role)
        : role
    );
  }

  if (field.name === "permission_ids") {
    return (record.permissions ?? []).map(
      (permission) =>
        typeof permission === "object"
          ? getRecordId(permission)
          : permission
    );
  }

  return field.type === "multiple" ? [] : "";
}

/* =========================================
   MULTI-SELECT DROPDOWN
========================================= */

function MultiSelect({
  options = [],
  value = [],
  onChange,
  disabled,
  label,
}) {
  const [open, setOpen] = useState(false);

  const dropdownRef = useRef(null);

  const selectedOptions = options.filter(
    (option) =>
      value.includes(String(getRecordId(option)))
  );

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
  }, []);

  function toggleOption(id) {
    const optionId = String(id);

    if (value.includes(optionId)) {
      onChange(
        value.filter((item) => item !== optionId)
      );
    } else {
      onChange([...value, optionId]);
    }
  }

  return (
    <div
      className="om-multi-select"
      ref={dropdownRef}
    >
      <button
        type="button"
        className="om-select-trigger"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span>
          {value.length
            ? `${value.length} selected`
            : `Select ${label}`}
        </span>

        <ChevronDown
          size={17}
          className={open ? "om-rotate" : ""}
        />
      </button>

      {open && (
        <div className="om-dropdown">
          {options.length === 0 ? (
            <div className="om-dropdown-empty">
              No options available
            </div>
          ) : (
            options.map((option) => {
              const id = String(getRecordId(option));

              return (
                <label
                  key={id}
                  className="om-dropdown-option"
                >
                  <input
                    type="checkbox"
                    checked={value.includes(id)}
                    disabled={disabled}
                    onChange={() => toggleOption(id)}
                  />

                  <span>{getOptionName(option)}</span>
                </label>
              );
            })
          )}

          <button
            type="button"
            className="om-dropdown-done"
            onClick={() => setOpen(false)}
          >
            Done
          </button>
        </div>
      )}

      {selectedOptions.length > 0 && (
        <div className="om-selected-tags">
          {selectedOptions.map((option) => (
            <span
              className="om-selected-tag"
              key={getRecordId(option)}
            >
              {getOptionName(option)}

              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${getOptionName(
                  option
                )}`}
                onClick={() =>
                  toggleOption(getRecordId(option))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================
   MAIN ORGANIZATION MANAGER
========================================= */

export default function OrganizationManager({
  config,
}) {
  const Icon = config.icon;

  /* =====================================
     STATES
  ===================================== */

  const [records, setRecords] = useState([]);

  const [dropdownData, setDropdownData] =
    useState({});

  const [form, setForm] = useState(
    () => createInitialForm(config.fields)
  );

  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [showForm, setShowForm] =
    useState(false);

  const [editingId, setEditingId] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] = useState("");

  const [formError, setFormError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const modalRef = useRef(null);

  const savingRef = useRef(false);

  const requestRef = useRef(null);

  /* =====================================
     LOAD RECORDS AND DROPDOWNS
  ===================================== */

  async function loadData() {
    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    const signal = controller.signal;

    setLoading(true);
    setError("");

    try {
      const sources = [
        ...new Set(
          config.fields
            .filter((field) => field.source)
            .map((field) => field.source)
        ),
      ];

      const [recordResponse, ...sourceResponses] =
        await Promise.allSettled([
          api.get(config.endpoint, { signal }),

          ...sources.map((source) =>
            api.get(source, { signal })
          ),
        ]);

      if (signal.aborted) return;

      const options = {};

      const failedSources = [];

      sources.forEach((source, index) => {
        const response = sourceResponses[index];

        if (
          response.status === "fulfilled" &&
          Array.isArray(response.value.data)
        ) {
          options[source] = response.value.data;
        } else {
          options[source] = [];
          failedSources.push(source);
        }
      });

      setDropdownData(options);

      if (recordResponse.status === "rejected") {
        throw recordResponse.reason;
      }

      const data = recordResponse.value.data;

      if (!Array.isArray(data)) {
        throw new Error(
          "Invalid API response. Expected an array."
        );
      }

      /* REMOVE DUPLICATE RECORDS */

      const uniqueRecords = Array.from(
        new Map(
          data.map((record, index) => [
            String(
              getRecordId(record) ?? `row-${index}`
            ),
            record,
          ])
        ).values()
      );

      setRecords(uniqueRecords);

      if (failedSources.length > 0) {
        setError(
          `Some dropdown options could not be loaded: ${failedSources.join(
            ", "
          )}`
        );
      }
    } catch (err) {
      if (!signal.aborted) {
        setError(getErrorMessage(err));
      }
    } finally {
      if (!signal.aborted) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    setRecords([]);
    setDropdownData({});
    setSearch("");
    setStatusFilter("all");
    setShowForm(false);
    setEditingId(null);
    setSuccess("");
    setFormError("");

    setForm(createInitialForm(config.fields));

    loadData();

    return () => {
      requestRef.current?.abort();
    };
  }, [config.endpoint]);

  /* =====================================
     MODAL KEYBOARD AND SCROLL CONTROL
  ===================================== */

  useEffect(() => {
    if (!showForm) return;

    const previousOverflow =
      document.body.style.overflow;

    const previousFocus =
      document.activeElement;

    document.body.style.overflow = "hidden";

    modalRef.current?.focus();

    function handleKeyDown(event) {
      if (
        event.key === "Escape" &&
        !savingRef.current
      ) {
        closeForm();
      }

      if (event.key === "Tab") {
        const focusable =
          modalRef.current?.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
          );

        const elements = Array.from(
          focusable || []
        ).filter(
          (element) => element.getClientRects().length
        );

        if (!elements.length) {
          event.preventDefault();
          return;
        }

        const first = elements[0];

        const last =
          elements[elements.length - 1];

        if (
          event.shiftKey &&
          (
            document.activeElement === first ||
            document.activeElement === modalRef.current
          )
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.body.style.overflow =
        previousOverflow;

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      previousFocus?.focus();
    };
  }, [showForm]);

  /* =====================================
     UPDATE FORM FIELD
  ===================================== */

  function updateField(name, value) {
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  }

  /* =====================================
     OPEN CREATE POPUP
  ===================================== */

  function openCreateForm() {
    setForm(createInitialForm(config.fields));

    setEditingId(null);
    setFormError("");
    setSuccess("");
    setShowForm(true);
  }

  /* =====================================
     OPEN EDIT POPUP
  ===================================== */

  function openEditForm(record) {
    const values = {};

    config.fields.forEach((field) => {
      const value = getFieldValue(record, field);

      if (field.type === "multiple") {
        values[field.name] = Array.isArray(value)
          ? value.map((item) =>
              String(
                typeof item === "object"
                  ? getRecordId(item)
                  : item
              )
            )
          : [];
      } else if (field.type === "status") {
        values[field.name] =
          record.is_active !== false;
      } else {
        values[field.name] = String(value ?? "");
      }
    });

    setForm(values);

    setEditingId(getRecordId(record));

    setFormError("");
    setSuccess("");
    setShowForm(true);
  }

  /* =====================================
     CLOSE POPUP
  ===================================== */

  function closeForm() {
    setShowForm(false);

    setEditingId(null);

    setFormError("");

    setForm(createInitialForm(config.fields));
  }

  function requestCloseForm() {
    if (savingRef.current) return;

    closeForm();
  }

  /* =====================================
     GET DROPDOWN OPTIONS
  ===================================== */

  function getOptions(field) {
    const options =
      field.options ??
      dropdownData[field.source] ??
      [];

    return options.filter((option) => {
      if (option.is_active !== false) {
        return true;
      }

      const currentValue = form[field.name];

      const id = String(getRecordId(option));

      return Array.isArray(currentValue)
        ? currentValue.includes(id)
        : currentValue === id;
    });
  }

  /* =====================================
     VALIDATE FORM
  ===================================== */

  function validateForm() {
    for (const field of config.fields) {
      const value = form[field.name];

      if (!field.required) continue;

      if (
        value === undefined ||
        value === null ||
        (
          typeof value === "string" &&
          !value.trim()
        ) ||
        (
          Array.isArray(value) &&
          value.length === 0
        )
      ) {
        return `${field.label} is required.`;
      }
    }

    const idField = config.fields.find(
      (field) => field.immutable
    );

    if (idField) {
      const duplicate = records.some((record) => {
        if (
          editingId !== null &&
          String(getRecordId(record)) ===
            String(editingId)
        ) {
          return false;
        }

        return (
          String(getFieldValue(record, idField))
            .trim()
            .toLowerCase() ===
          String(form[idField.name])
            .trim()
            .toLowerCase()
        );
      });

      if (duplicate) {
        return `${idField.label} already exists.`;
      }
    }

    return "";
  }

  /* =====================================
     PREPARE API PAYLOAD
  ===================================== */

  function preparePayload() {
    const payload = {};

    config.fields.forEach((field) => {
      const value = form[field.name];

      const options = getOptions(field);

      function originalId(id) {
        const option = options.find(
          (item) =>
            String(getRecordId(item)) ===
            String(id)
        );

        return option
          ? getRecordId(option)
          : id;
      }

      if (field.type === "multiple") {
        payload[field.name] = value.map(originalId);
      } else if (field.type === "select") {
        payload[field.name] = originalId(value);
      } else if (field.type === "status") {
        payload[field.name] = Boolean(value);
      } else if (typeof value === "string") {
        payload[field.name] = value.trim();
      } else {
        payload[field.name] = value;
      }
    });

    return payload;
  }

  /* =====================================
     CREATE AND UPDATE RECORDS
  ===================================== */

  async function saveRecord(event) {
    event.preventDefault();

    if (savingRef.current) return;

    setFormError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    savingRef.current = true;

    setSaving(true);

    try {
      const payload = preparePayload();

      if (editingId !== null) {
        await api.put(
          `${config.endpoint}/${encodeURIComponent(
            editingId
          )}`,
          payload
        );

        setSuccess(
          `${config.singular} updated successfully.`
        );
      } else {
        await api.post(
          config.endpoint,
          payload
        );

        setSuccess(
          `${config.singular} created successfully.`
        );
      }

      closeForm();

      /* REFRESH TABLE AND CHARTS */

      await loadData();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      savingRef.current = false;

      setSaving(false);
    }
  }

  /* =====================================
     TABLE DISPLAY VALUE
  ===================================== */

  function getDisplayValue(record, name) {
    if (name === "is_active") {
      return record.is_active === true
        ? "Active"
        : record.is_active === false
        ? "Inactive"
        : "Unknown";
    }

    const field = config.fields.find(
      (item) => item.name === name
    );

    if (!field) {
      return record[name] ?? "—";
    }

    const value = getFieldValue(record, field);

    const options =
      field.options ??
      dropdownData[field.source] ??
      [];

    function resolveName(id) {
      if (typeof id === "object" && id !== null) {
        return getOptionName(id);
      }

      const option = options.find(
        (item) =>
          String(getRecordId(item)) === String(id)
      );

      return option
        ? getOptionName(option)
        : String(id);
    }

    if (field.type === "multiple") {
      return Array.isArray(value)
        ? value.map(resolveName).join(", ") || "—"
        : value || "—";
    }

    if (field.type === "select") {
      return value !== "" &&
        value !== null &&
        value !== undefined
        ? resolveName(value)
        : "—";
    }

    return value === "" ? "—" : value ?? "—";
  }

  /* =====================================
     REMOVE DUPLICATE COLUMNS
  ===================================== */

  const columns = useMemo(() => {
    return Array.from(
      new Map(
        config.columns.map((column) => [
          column[0],
          column,
        ])
      ).values()
    );
  }, [config.columns]);

  /* =====================================
     SEARCH AND STATUS FILTER
  ===================================== */

  const filteredRecords = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch = columns.some(
        ([name]) =>
          String(getDisplayValue(record, name))
            .toLowerCase()
            .includes(keyword)
      );

      const matchesStatus =
        statusFilter === "all" ||
        (
          statusFilter === "active" &&
          record.is_active === true
        ) ||
        (
          statusFilter === "inactive" &&
          record.is_active === false
        );

      return matchesSearch && matchesStatus;
    });
  }, [
    records,
    search,
    statusFilter,
    dropdownData,
    config,
    columns,
  ]);

  /* =====================================
     SUMMARY COUNTS
  ===================================== */

  const activeCount = records.filter(
    (record) => record.is_active === true
  ).length;

  const inactiveCount = records.filter(
    (record) => record.is_active === false
  ).length;

  /* =====================================
     RENDER FORM FIELDS
  ===================================== */

  function renderField(field) {
    if (field.type === "multiple") {
      return (
        <MultiSelect
          label={field.label}
          options={getOptions(field)}
          value={form[field.name] || []}
          disabled={saving || loading}
          onChange={(value) =>
            updateField(field.name, value)
          }
        />
      );
    }

    if (field.type === "status") {
      return (
        <select
          id={`om-${field.name}`}
          value={
            form[field.name]
              ? "active"
              : "inactive"
          }
          disabled={saving}
          onChange={(event) =>
            updateField(
              field.name,
              event.target.value === "active"
            )
          }
        >
          <option value="active">
            Active
          </option>

          <option value="inactive">
            Inactive
          </option>
        </select>
      );
    }

    if (field.type === "select") {
      return (
        <select
          id={`om-${field.name}`}
          value={form[field.name] ?? ""}
          required={field.required}
          disabled={saving || loading}
          onChange={(event) =>
            updateField(
              field.name,
              event.target.value
            )
          }
        >
          <option value="">
            Select {field.label}
          </option>

          {getOptions(field).map((option) => (
            <option
              key={getRecordId(option)}
              value={String(getRecordId(option))}
            >
              {getOptionName(option)}
            </option>
          ))}
        </select>
      );
    }

    return (
      <input
        id={`om-${field.name}`}
        type={field.type || "text"}
        value={form[field.name] ?? ""}
        placeholder={field.placeholder}
        required={field.required}
        disabled={saving}
        readOnly={
          field.immutable &&
          editingId !== null
        }
        onChange={(event) =>
          updateField(
            field.name,
            event.target.value
          )
        }
      />
    );
  }

  /* =====================================
     CREATE / EDIT MODAL CARD
  ===================================== */

  function renderModal() {
    if (!showForm) return null;

    return createPortal(
      <div
        className="om-modal-overlay"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            requestCloseForm();
          }
        }}
      >
        <section
          className="om-modal-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="om-modal-title"
          ref={modalRef}
          tabIndex={-1}
        >
          {/* MODAL HEADER */}

          <div className="om-modal-header">
            <div className="om-modal-heading">
              <span className="om-modal-icon">
                <Icon size={24} />
              </span>

              <div>
                <h2 id="om-modal-title">
                  {editingId !== null
                    ? `Edit ${config.singular}`
                    : `Create ${config.singular}`}
                </h2>

                <p>
                  {editingId !== null
                    ? "Update the record details below."
                    : `Enter the details to create a new ${config.singular.toLowerCase()}.`}
                </p>
              </div>
            </div>

            <button
              type="button"
              className="om-modal-close"
              aria-label="Close popup"
              disabled={saving}
              onClick={requestCloseForm}
            >
              <X size={22} />
            </button>
          </div>

          {/* MODAL FORM */}

          <form
            className="om-modal-form"
            onSubmit={saveRecord}
          >
            <div className="om-modal-body">
              {formError && (
                <div
                  className="om-error"
                  role="alert"
                >
                  <AlertCircle size={18} />

                  <span>{formError}</span>
                </div>
              )}

              <div className="om-form-grid">
                {config.fields.map((field) => (
                  <div
                    className="om-field"
                    key={field.name}
                  >
                    <label
                      htmlFor={
                        field.type !== "multiple"
                          ? `om-${field.name}`
                          : undefined
                      }
                    >
                      {field.label}

                      {field.required && (
                        <span className="om-required">
                          *
                        </span>
                      )}
                    </label>

                    {renderField(field)}
                  </div>
                ))}
              </div>
            </div>

            {/* MODAL FOOTER */}

            <div className="om-modal-footer">
              <button
                type="button"
                className="om-btn om-secondary"
                disabled={saving}
                onClick={requestCloseForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="om-btn om-primary"
                disabled={saving || loading}
              >
                {saving ? (
                  <>
                    <RefreshCw
                      size={17}
                      className="om-spin"
                    />

                    Saving...
                  </>
                ) : (
                  <>
                    {editingId !== null ? (
                      <CheckCircle size={17} />
                    ) : (
                      <Plus size={17} />
                    )}

                    {editingId !== null
                      ? `Update ${config.singular}`
                      : `Create ${config.singular}`}
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      </div>,
      document.body
    );
  }

  /* =====================================
     MAIN PAGE RENDER
  ===================================== */

  return (
    <div className="om-page">

      {/* =================================
          BACK TO DASHBOARD
      ================================= */}

      <Link
        to="/dashboard"
        className="om-back-link"
      >
        <ArrowLeft size={17} />

        Back to Dashboard
      </Link>

      {/* =================================
          SUMMARY CARDS
      ================================= */}

      <div className="om-stats-grid">

        <article className="om-stat-card purple">
          <span>Total Records</span>

          <strong>
            {loading ? "—" : records.length}
          </strong>
        </article>

        <article className="om-stat-card green">
          <span>Active Records</span>

          <strong>
            {loading ? "—" : activeCount}
          </strong>
        </article>

        <article className="om-stat-card orange">
          <span>Inactive Records</span>

          <strong>
            {loading ? "—" : inactiveCount}
          </strong>
        </article>

      </div>

      {/* =================================
          SUCCESS MESSAGE
      ================================= */}

      {success && (
        <div
          className="om-success"
          role="status"
        >
          <CheckCircle size={19} />

          <span>{success}</span>

          <button
            type="button"
            className="om-icon-button"
            aria-label="Dismiss message"
            onClick={() => setSuccess("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* =================================
          ERROR MESSAGE
      ================================= */}

      {error && (
        <div
          className="om-error"
          role="alert"
        >
          <AlertCircle size={19} />

          <span>{error}</span>

          <button
            type="button"
            className="om-icon-button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      
      

      {/* =================================
          RECORDS TABLE
      ================================= */}

      <section className="om-panel">

        {/* TABLE HEADING */}

        <div className="om-table-heading">
          <div>
            <h2>{config.title}</h2>

            <p>{config.description}</p>
          </div>

          <span className="om-admin-badge">
            <ShieldCheck size={15} />

            Admin Only
          </span>
        </div>

        {/* =================================
            SEARCH AND TOOLBAR
        ================================= */}

        <div className="om-toolbar">

          {/* SEARCH */}

          <div className="om-search">
            <Search size={18} />

            <input
              type="search"
              aria-label="Search records"
              placeholder={`Search ${config.title.toLowerCase()}...`}
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

            {search && (
              <button
                type="button"
                className="om-icon-button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* STATUS FILTER */}

          <select
            className="om-status-filter"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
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

          {/* REFRESH BUTTON */}

          <button
            type="button"
            className="om-btn om-secondary"
            disabled={loading || saving}
            onClick={loadData}
          >
            <RefreshCw
              size={17}
              className={loading ? "om-spin" : ""}
            />

            {loading
              ? "Refreshing..."
              : "Refresh"}
          </button>

          {/* CREATE BUTTON */}

          <button
            type="button"
            className="om-btn om-primary"
            disabled={loading || saving}
            onClick={openCreateForm}
          >
            <Plus size={18} />

            Create {config.singular}
          </button>

        </div>

        {/* =================================
            TABLE CONTENT
        ================================= */}

        <div className="om-table-wrapper">

          <table className="om-table">

            <thead>
              <tr>
                <th>S.No</th>

                {columns.map(([name, label]) => (
                  <th key={name}>
                    {label}
                  </th>
                ))}

                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {/* LOADING STATE */}

              {loading ? (
                <tr>
                  <td colSpan={columns.length + 2}>
                    <div className="om-empty">
                      <RefreshCw
                        size={28}
                        className="om-spin"
                      />

                      <strong>
                        Loading records...
                      </strong>

                      <span>
                        Please wait.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (

                /* EMPTY STATE */

                <tr>
                  <td colSpan={columns.length + 2}>
                    <div className="om-empty">
                      <Inbox size={34} />

                      <strong>
                        No records found
                      </strong>

                      <span>
                        Create a record or change
                        your filters.
                      </span>
                    </div>
                  </td>
                </tr>

              ) : (

                /* RECORD ROWS */

                filteredRecords.map(
                  (record, index) => (
                    <tr
                      key={
                        getRecordId(record) ??
                        `record-${index}`
                      }
                    >
                      <td>{index + 1}</td>

                      {columns.map(([name]) => (
                        <td key={name}>
                          {name === "is_active" ? (
                            <span
                              className={`om-status ${
                                record.is_active === true
                                  ? "active"
                                  : record.is_active === false
                                  ? "inactive"
                                  : "unknown"
                              }`}
                            >
                              <span className="om-status-dot" />

                              {getDisplayValue(
                                record,
                                name
                              )}
                            </span>
                          ) : (
                            getDisplayValue(
                              record,
                              name
                            )
                          )}
                        </td>
                      ))}

                      {/* EDIT ACTION */}

                      <td>
                        <button
                          type="button"
                          className="om-edit-button"
                          disabled={saving}
                          onClick={() =>
                            openEditForm(record)
                          }
                        >
                          <Pencil size={15} />

                          Edit
                        </button>
                      </td>
                    </tr>
                  )
                )

              )}

            </tbody>
          </table>
        </div>

        <OrganizationCharts
        key={config.endpoint}
        config={config}
        records={records}
        dropdownData={dropdownData}
        loading={loading}
      />

        {/* =================================
            TABLE FOOTER
        ================================= */}

        <div className="om-table-footer">
          Showing{" "}
          {loading ? "—" : filteredRecords.length}
          {" "}of{" "}
          {loading ? "—" : records.length}
          {" "}records
        </div>

      </section>

      {/* =================================
          CREATE / EDIT POPUP
      ================================= */}

      {renderModal()}

    </div>
  );
}