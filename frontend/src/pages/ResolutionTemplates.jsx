import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ClipboardList,
  Copy,
  Eye,
  Pencil,
  Plus,
  X,
  RefreshCw,
  Search,
  CheckCircle2,
  CircleOff,
  Building2,
} from "lucide-react";

import api from "../api";

import {
  ResourceHeader,
  ResourceSearch,
  ResourceState,
  isAgentResourceUser,
  normalizeResource,
  resourceError,
  useResources,
} from "./AgentKnowledgeBase";

import "./ResolutionTemplates.css";

// ============================================================
// DEFAULT FORM
// ============================================================

const EMPTY = {
  title: "",
  category: "",
  body: "",
  department_id: "",
  sub_department_id: "",
  is_active: true,
};

// ============================================================
// COPY TEMPLATE
// ============================================================

async function copyBody(body) {
  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard unavailable");
  }

  await navigator.clipboard.writeText(body || "");
}

// ============================================================
// REMOVE DUPLICATE RECORDS
// ============================================================

function uniqueTemplates(items) {
  if (!Array.isArray(items)) return [];

  const seen = new Set();

  return items.filter((item) => {
    if (!item || item.id == null) return false;

    const key = String(item.id);

    if (seen.has(key)) return false;

    seen.add(key);

    return true;
  });
}

// ============================================================
// AGENT RESOLUTION TEMPLATE PICKER
// ============================================================

export function ResolutionTemplatePicker({
  ticketId,
  onApply,
}) {
  const endpoint =
    `/agent/resolution-templates?ticket_id=${encodeURIComponent(ticketId)}`;

  const {
    items,
    loading,
    error,
    reload,
  } = useResources(
    endpoint,
    Boolean(ticketId),
    String(ticketId)
  );

  const [value, setValue] = useState("");

  const templates = useMemo(
    () => uniqueTemplates(items),
    [items]
  );

  const selected = templates.find(
    (item) => String(item.id) === value
  );

  return (
    <div className="rsv-template-picker">

      <label htmlFor="agent-resolution-template">
        Resolution template (optional)
      </label>

      <div className="rsv-picker-row">

        <select
          id="agent-resolution-template"
          disabled={
            loading ||
            Boolean(error) ||
            !templates.length
          }
          value={selected ? value : ""}
          onChange={(e) => setValue(e.target.value)}
        >
          <option value="">
            {loading
              ? "Loading templates..."
              : templates.length
                ? "Select a template"
                : "No matching templates"}
          </option>

          {templates.map((item) => (
            <option
              key={item.id}
              value={String(item.id)}
            >
              {item.title}
            </option>
          ))}
        </select>

        <button
          className="rsv-btn"
          type="button"
          disabled={!selected}
          onClick={() => onApply(selected.body)}
        >
          Use Template
        </button>

      </div>

      {error && (
        <p role="alert">
          {error}

          <button
            type="button"
            className="rsv-btn"
            onClick={reload}
          >
            Retry
          </button>
        </p>
      )}

      <small>
        Templates add editable text only.
        Replace placeholders and verify the actual
        resolution before submitting.
      </small>

    </div>
  );
}

// ============================================================
// RESOLUTION TEMPLATES
// ============================================================

export default function ResolutionTemplates({
  user,
  admin = false,
}) {

  // ==========================================================
  // ACCESS CONTROL
  // ==========================================================

  const allowed = admin
    ? normalizeResource(user?.role) === "admin" &&
      user?.is_active !== false
    : isAgentResourceUser(user);

  const endpoint = admin
    ? "/admin/resolution-templates"
    : "/agent/resolution-templates";

  const {
    items,
    loading,
    error,
    reload,
  } = useResources(
    endpoint,
    allowed,
    user?.id
  );

  // ==========================================================
  // STATES
  // ==========================================================

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");

  const [notice, setNotice] = useState("");
  const [openedId, setOpenedId] = useState(null);

  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [options, setOptions] = useState({
    departments: [],
    modules: [],
  });

  const [optionError, setOptionError] = useState("");
  const [optionsLoading, setOptionsLoading] =
    useState(admin);

  const [optionsRefresh, setOptionsRefresh] =
    useState(0);

  // ==========================================================
  // FETCH DEPARTMENTS AND SUB-DEPARTMENTS
  // ==========================================================

  useEffect(() => {
    if (!allowed || !admin) return undefined;

    let active = true;

    const controller = new AbortController();

    setOptionsLoading(true);
    setOptionError("");

    api
      .get("/admin/resolution-templates/options", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!active) return;

        setOptions({
          departments: Array.isArray(data.departments)
            ? data.departments
            : [],

          modules: Array.isArray(data.modules)
            ? data.modules
            : [],
        });
      })
      .catch((e) => {
        if (active && !controller.signal.aborted) {
          setOptionError(
            resourceError(
              e,
              "Could not load departments."
            )
          );
        }
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };

  }, [
    admin,
    allowed,
    user?.id,
    optionsRefresh,
  ]);

  // ==========================================================
  // UNIQUE TEMPLATES
  // ==========================================================

  const templates = useMemo(
    () => uniqueTemplates(items),
    [items]
  );

  // ==========================================================
  // SUMMARY STATISTICS
  // ==========================================================

  const stats = useMemo(() => {
    return {
      total: templates.length,

      active: templates.filter(
        (item) => item.is_active
      ).length,

      inactive: templates.filter(
        (item) => !item.is_active
      ).length,

      departments: new Set(
        templates
          .filter((item) => item.department_id != null)
          .map((item) => String(item.department_id))
      ).size,
    };
  }, [templates]);

  // ==========================================================
  // CATEGORY OPTIONS
  // ==========================================================

  const categories = useMemo(() => {
    return [
      ...new Set(
        templates
          .map((item) => item.category)
          .filter(Boolean)
      ),
    ].sort();
  }, [templates]);

  // ==========================================================
  // DEPARTMENT NAME
  // ==========================================================

  function departmentName(id) {
    if (id == null || id === "") {
      return "All Departments";
    }

    return (
      options.departments.find(
        (item) => String(item.id) === String(id)
      )?.name || `Department #${id}`
    );
  }

  // ==========================================================
  // SUB-DEPARTMENT NAME
  // ==========================================================

  function moduleName(id) {
    if (id == null || id === "") {
      return "—";
    }

    return (
      options.modules.find(
        (item) => String(item.id) === String(id)
      )?.name || `Module #${id}`
    );
  }

  // ==========================================================
  // FILTER TEMPLATES
  // ==========================================================

  const filtered = useMemo(() => {
    const searchValue = normalizeResource(search);

    return templates.filter((item) => {
      const departmentLabel =
        options.departments.find(
          (d) =>
            String(d.id) ===
            String(item.department_id)
        )?.name || "";

      const moduleLabel =
        options.modules.find(
          (m) =>
            String(m.id) ===
            String(item.sub_department_id)
        )?.name || "";

      const searchable = normalizeResource(
        [
          item.id,
          item.title,
          item.category,
          item.body,
          departmentLabel,
          moduleLabel,
          `RT-${String(item.id).padStart(4, "0")}`,
        ].join(" ")
      );

      const matchesSearch =
        !searchValue ||
        searchable.includes(searchValue);

      const matchesCategory =
        !category ||
        item.category === category;

      const matchesDepartment =
        !admin ||
        !department ||
        (
          department === "global"
            ? item.department_id == null
            : String(item.department_id) === department
        );

      const matchesStatus =
        !admin ||
        !status ||
        (
          status === "active"
            ? Boolean(item.is_active)
            : !item.is_active
        );

      return (
        matchesSearch &&
        matchesCategory &&
        matchesDepartment &&
        matchesStatus
      );
    });

  }, [
    templates,
    search,
    category,
    department,
    status,
    admin,
    options,
  ]);

  // ==========================================================
  // SELECTED TEMPLATE
  // ==========================================================

  const opened = templates.find(
    (item) => String(item.id) === String(openedId)
  );

  const modules = options.modules.filter(
    (item) =>
      String(item.department_id) ===
      form?.department_id
  );

  // ==========================================================
  // RESET FILTERS
  // ==========================================================

  function resetFilters() {
    setSearch("");
    setCategory("");
    setDepartment("");
    setStatus("");
    setOpenedId(null);
  }

  // ==========================================================
  // OPEN CREATE / EDIT FORM
  // ==========================================================

  function openEditor(item = null) {
    setFormError("");
    setNotice("");
    setOpenedId(null);

    setEditing(item?.id ?? null);

    setForm(
      item
        ? {
            title: item.title || "",
            category: item.category || "",
            body: item.body || "",

            department_id:
              item.department_id == null
                ? ""
                : String(item.department_id),

            sub_department_id:
              item.sub_department_id == null
                ? ""
                : String(item.sub_department_id),

            is_active: Boolean(item.is_active),
          }
        : { ...EMPTY }
    );
  }

  // ==========================================================
  // FORM CHANGE
  // ==========================================================

  function change(key, value) {
    setForm((prev) => ({
      ...prev,

      [key]: value,

      ...(key === "department_id"
        ? { sub_department_id: "" }
        : {}),
    }));
  }

  // ==========================================================
  // SAVE TEMPLATE
  // ==========================================================

  async function save(event) {
    event.preventDefault();

    if (
      saving ||
      !form ||
      !admin ||
      !allowed ||
      optionsLoading ||
      optionError
    ) {
      return;
    }

    if (
      form.title.trim().length < 3 ||
      form.body.trim().length < 5
    ) {
      setFormError(
        "Enter a valid title and template content."
      );

      return;
    }

    setSaving(true);
    setFormError("");

    const payload = {
      ...form,

      title: form.title.trim(),

      body: form.body.trim(),

      category: form.category.trim() || null,

      department_id: form.department_id
        ? Number(form.department_id)
        : null,

      sub_department_id: form.sub_department_id
        ? Number(form.sub_department_id)
        : null,
    };

    try {
      if (editing != null) {
        await api.put(
          `/admin/resolution-templates/${editing}`,
          payload
        );
      } else {
        await api.post(
          "/admin/resolution-templates",
          payload
        );
      }

      setForm(null);

      setNotice(
        editing != null
          ? "Template updated successfully."
          : "Template created successfully."
      );

      setEditing(null);

      reload();

    } catch (e) {
      setFormError(
        resourceError(
          e,
          "Unable to save template."
        )
      );

    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // COPY TEMPLATE
  // ==========================================================

  async function copy(item) {
    try {
      await copyBody(item.body);

      setNotice(
        "Template copied successfully. Edit placeholders before using it."
      );

    } catch {
      setOpenedId(item.id);

      setNotice(
        "Clipboard unavailable. Select and copy the text in the preview."
      );
    }
  }

  // ==========================================================
  // CLOSE MODAL USING ESCAPE
  // ==========================================================

  useEffect(() => {
    if (!form && !opened) return undefined;

    function handleKeyDown(event) {
      if (event.key !== "Escape" || saving) return;

      setForm(null);
      setOpenedId(null);
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };

  }, [form, opened, saving]);

  // ==========================================================
  // ACCESS RESTRICTION
  // ==========================================================

  if (!allowed) {
    return (
      <section className="rsv-page">
        <p role="alert">
          Access required.
        </p>
      </section>
    );
  }

  // ==========================================================
  // MAIN PAGE
  // ==========================================================

  return (
    <section
      className={`rsv-page rsv-templates ${
        admin ? "art-page" : "agent-templates-page"
      }`}
    >

      {/* =====================================================
          ADMIN PAGE HEADER
      ===================================================== */}

      {admin ? (
        <div className="art-header">

          <div className="art-header-left">

            <div className="art-heading-icon">
              <ClipboardList size={27} />
            </div>

            <div>
              <h1>Resolution Templates</h1>

              <p>
                Create and manage reusable resolution
                notes for agents.
              </p>
            </div>

          </div>

          <button
            type="button"
            className="art-create-btn"
            onClick={() => openEditor()}
          >
            <Plus size={17} />

            Create Template
          </button>

        </div>
      ) : (
        <ResourceHeader
          title="Resolution Templates"
          description="Preview and copy approved notes for your workspace."
          icon={ClipboardList}
          loading={loading}
          onRefresh={reload}
        />
      )}

      {/* =====================================================
          ADMIN SUMMARY CARDS
      ===================================================== */}

      {admin && (
        <div className="art-stats-grid">

          <div className="art-stat art-stat-total">

            <div className="art-stat-label">
              Total Templates
            </div>

            <strong>
              {loading ? "—" : stats.total}
            </strong>

            <ClipboardList
              className="art-stat-icon"
              size={48}
            />

          </div>

          <div className="art-stat art-stat-active">

            <div className="art-stat-label">
              Active
            </div>

            <strong>
              {loading ? "—" : stats.active}
            </strong>

            <CheckCircle2
              className="art-stat-icon"
              size={48}
            />

          </div>

          <div className="art-stat art-stat-inactive">

            <div className="art-stat-label">
              Inactive
            </div>

            <strong>
              {loading ? "—" : stats.inactive}
            </strong>

            <CircleOff
              className="art-stat-icon"
              size={48}
            />

          </div>

          <div className="art-stat art-stat-department">

            <div className="art-stat-label">
              Departments
            </div>

            <strong>
              {loading ? "—" : stats.departments}
            </strong>

            <Building2
              className="art-stat-icon"
              size={48}
            />

          </div>

        </div>
      )}

      {/* =====================================================
          SUCCESS NOTIFICATION
      ===================================================== */}

      {notice && (
        <div
          className="art-notice"
          role="status"
        >
          <CheckCircle2 size={18} />

          <span>{notice}</span>

          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setNotice("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* =====================================================
          ADMIN TABLE
      ===================================================== */}

      {admin && (
        <div className="art-table-panel">

          {/* TABLE HEADER */}

          <div className="art-panel-heading">

            <div>
              <h2>Resolution Templates</h2>

              <p>
                {filtered.length} of{" "}
                {templates.length} templates
              </p>
            </div>

            <button
              type="button"
              className="art-refresh-btn"
              disabled={loading}
              onClick={reload}
            >
              <RefreshCw
                size={15}
                className={loading ? "art-spin" : ""}
              />

              Refresh
            </button>

          </div>

          {/* FILTER TOOLBAR */}

          <div className="art-toolbar">

            <div className="art-search">

              <Search size={16} />

              <input
                type="search"
                value={search}
                placeholder="Search templates..."
                aria-label="Search templates"
                onChange={(e) =>
                  setSearch(e.target.value)
                }
              />

            </div>

            <select
              value={department}
              aria-label="Filter department"
              onChange={(e) =>
                setDepartment(e.target.value)
              }
            >
              <option value="">
                All Departments
              </option>

              <option value="global">
                Global Templates
              </option>

              {options.departments.map((item) => (
                <option
                  key={item.id}
                  value={String(item.id)}
                >
                  {item.name}
                </option>
              ))}

            </select>

            <select
              value={category}
              aria-label="Filter category"
              onChange={(e) =>
                setCategory(e.target.value)
              }
            >
              <option value="">
                All Categories
              </option>

              {categories.map((item) => (
                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>
              ))}

            </select>

            <select
              value={status}
              aria-label="Filter status"
              onChange={(e) =>
                setStatus(e.target.value)
              }
            >
              <option value="">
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
              className="art-reset-btn"
              onClick={resetFilters}
            >
              Reset
            </button>

          </div>

          {optionError && (
            <div className="art-inline-error" role="alert">
              {optionError}

              <button
                type="button"
                className="art-refresh-btn"
                onClick={() =>
                  setOptionsRefresh((n) => n + 1)
                }
              >
                Retry
              </button>
            </div>
          )}

          {/* TABLE */}

          <div className="art-table-scroll">

            <table className="art-table">

              <thead>
                <tr>
                  <th>Template ID</th>
                  <th>Template Title</th>
                  <th>Department</th>
                  <th>Sub-Department</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {!loading &&
                  !error &&
                  filtered.map((item) => (
                    <tr key={item.id}>

                      <td>
                        <span className="art-template-id">
                          RT-
                          {String(item.id).padStart(4, "0")}
                        </span>
                      </td>

                      <td>
                        <div className="art-title-cell">

                          <strong>
                            {item.title}
                          </strong>

                          <small>
                            {String(item.body || "")
                              .replace(/\s+/g, " ")
                              .slice(0, 65)}

                            {String(item.body || "").length > 65
                              ? "..."
                              : ""}
                          </small>

                        </div>
                      </td>

                      <td>
                        {departmentName(
                          item.department_id
                        )}
                      </td>

                      <td>
                        {moduleName(
                          item.sub_department_id
                        )}
                      </td>

                      <td>
                        <span className="art-category">
                          {item.category || "General"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`art-status ${
                            item.is_active
                              ? "art-status-active"
                              : "art-status-inactive"
                          }`}
                        >
                          {item.is_active
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="art-actions">

                          <button
                            type="button"
                            className="art-action art-view"
                            title="View template"
                            aria-label={`View ${item.title}`}
                            onClick={() =>
                              setOpenedId(item.id)
                            }
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            type="button"
                            className="art-action art-copy"
                            title="Copy template"
                            aria-label={`Copy ${item.title}`}
                            onClick={() => copy(item)}
                          >
                            <Copy size={15} />
                          </button>

                          <button
                            type="button"
                            className="art-action art-edit"
                            title="Edit template"
                            aria-label={`Edit ${item.title}`}
                            onClick={() =>
                              openEditor(item)
                            }
                          >
                            <Pencil size={15} />
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))}

                {/* LOADING STATE */}

                {loading && (
                  <tr>
                    <td colSpan={7}>
                      <div className="art-empty">

                        <RefreshCw
                          size={30}
                          className="art-spin"
                        />

                        <strong>
                          Loading resolution templates...
                        </strong>

                      </div>
                    </td>
                  </tr>
                )}

                {/* ERROR STATE */}

                {!loading && error && (
                  <tr>
                    <td colSpan={7}>
                      <div className="art-empty">

                        <CircleOff size={32} />

                        <strong>
                          Unable to load templates
                        </strong>

                        <p>{error}</p>

                        <button
                          type="button"
                          className="art-refresh-btn"
                          onClick={reload}
                        >
                          <RefreshCw size={15} />
                          Retry
                        </button>

                      </div>
                    </td>
                  </tr>
                )}

                {/* EMPTY STATE */}

                {!loading &&
                  !error &&
                  filtered.length === 0 && (
                    <tr>
                      <td colSpan={7}>

                        <div className="art-empty">

                          <ClipboardList size={34} />

                          <strong>
                            No resolution templates found
                          </strong>

                          <p>
                            {templates.length === 0
                              ? "Create your first resolution template."
                              : "No templates match your selected filters."}
                          </p>

                          {templates.length === 0 ? (
                            <button
                              type="button"
                              className="art-primary-btn"
                              onClick={() => openEditor()}
                            >
                              <Plus size={16} />
                              Create Template
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="art-refresh-btn"
                              onClick={resetFilters}
                            >
                              Reset Filters
                            </button>
                          )}

                        </div>

                      </td>
                    </tr>
                  )}

              </tbody>

            </table>

          </div>

        </div>
      )}

      {/* =====================================================
          AGENT INTERFACE
      ===================================================== */}

      {!admin && (
        <>

          <div className="rsv-toolbar">

            <ResourceSearch
              search={search}
              setSearch={setSearch}
              placeholder="Search templates..."
            />

            <select
              value={category}
              aria-label="Template category"
              onChange={(e) =>
                setCategory(e.target.value)
              }
            >
              <option value="">
                All Categories
              </option>

              {categories.map((item) => (
                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>
              ))}

            </select>

            <button
              type="button"
              className="rsv-btn"
              onClick={resetFilters}
            >
              Reset
            </button>

            <span className="rsv-count">
              {filtered.length} templates
            </span>

          </div>

          <ResourceState
            loading={loading}
            error={error}
            empty={!filtered.length}
            message="No active templates match your workspace or filters."
            onRetry={reload}
          />

          {!loading && !error && (
            <div className="rsv-grid">

              {filtered.map((item) => (
                <article
                  className="rsv-card"
                  key={item.id}
                >

                  <div className="rsv-card-top">

                    <span className="rsv-card-icon">
                      <ClipboardList size={21} />
                    </span>

                    <span className="rsv-tag">
                      {item.category || "General"}
                    </span>

                  </div>

                  <h2>{item.title}</h2>

                  <p className="rsv-preview">
                    {String(item.body || "").slice(0, 160)}

                    {String(item.body || "").length > 160
                      ? "..."
                      : ""}
                  </p>

                  <div className="rsv-card-actions">

                    <button
                      type="button"
                      className="rsv-btn"
                      onClick={() =>
                        setOpenedId(item.id)
                      }
                    >
                      <Eye size={15} />
                      Preview
                    </button>

                    <button
                      type="button"
                      className="rsv-btn rsv-primary"
                      onClick={() => copy(item)}
                    >
                      <Copy size={15} />
                      Copy
                    </button>

                  </div>

                </article>
              ))}

            </div>
          )}

        </>
      )}

      {/* =====================================================
          CREATE / EDIT TEMPLATE MODAL
      ===================================================== */}

      {admin && form && (
        <div className="art-modal-overlay">

          <form
            className="art-modal art-editor"
            onSubmit={save}
            role="dialog"
            aria-modal="true"
            aria-labelledby="art-editor-title"
          >

            <div className="art-modal-header">

              <div className="art-modal-heading">

                <div className="art-modal-icon">
                  {editing == null
                    ? <Plus size={23} />
                    : <Pencil size={21} />}
                </div>

                <div>
                  <h2 id="art-editor-title">
                    {editing == null
                      ? "Create Resolution Template"
                      : "Edit Resolution Template"}
                  </h2>

                  <p>
                    Configure reusable resolution notes.
                  </p>
                </div>

              </div>

              <button
                type="button"
                className="art-close-btn"
                disabled={saving}
                aria-label="Close editor"
                onClick={() => setForm(null)}
              >
                <X size={21} />
              </button>

            </div>

            <div className="art-modal-body">

              {optionError && (
                <div
                  className="art-inline-error"
                  role="alert"
                >
                  {optionError}

                  <button
                    type="button"
                    className="art-refresh-btn"
                    onClick={() =>
                      setOptionsRefresh((n) => n + 1)
                    }
                  >
                    Retry
                  </button>

                </div>
              )}

              <div className="art-form-grid">

                <label>
                  Template Title
                  <span className="art-required"> *</span>

                  <input
                    autoFocus
                    required
                    minLength={3}
                    maxLength={250}
                    value={form.title}
                    placeholder="Enter template title"
                    onChange={(e) =>
                      change("title", e.target.value)
                    }
                  />

                </label>

                <label>
                  Category

                  <input
                    maxLength={150}
                    value={form.category}
                    placeholder="Enter ticket category"
                    onChange={(e) =>
                      change("category", e.target.value)
                    }
                  />

                </label>

                <label>
                  Department

                  <select
                    disabled={
                      optionsLoading ||
                      Boolean(optionError)
                    }
                    value={form.department_id}
                    onChange={(e) =>
                      change(
                        "department_id",
                        e.target.value
                      )
                    }
                  >
                    <option value="">
                      All Departments
                    </option>

                    {options.departments.map((item) => (
                      <option
                        key={item.id}
                        value={String(item.id)}
                      >
                        {item.name}
                      </option>
                    ))}

                  </select>

                </label>

                <label>
                  Sub-Department / SAP Module

                  <select
                    disabled={
                      !form.department_id ||
                      optionsLoading ||
                      Boolean(optionError)
                    }
                    value={form.sub_department_id}
                    onChange={(e) =>
                      change(
                        "sub_department_id",
                        e.target.value
                      )
                    }
                  >
                    <option value="">
                      All Modules
                    </option>

                    {modules.map((item) => (
                      <option
                        key={item.id}
                        value={String(item.id)}
                      >
                        {item.name}
                      </option>
                    ))}

                  </select>

                </label>

              </div>

              <label className="art-content-label">

                Template Content
                <span className="art-required"> *</span>

                <textarea
                  rows={9}
                  required
                  minLength={5}
                  maxLength={20000}
                  value={form.body}
                  placeholder={
                    "Issue: [Reported problem]\n\n" +
                    "Root Cause: [Findings]\n\n" +
                    "Resolution: [Actions taken]\n\n" +
                    "Verification: [Results]"
                  }
                  onChange={(e) =>
                    change("body", e.target.value)
                  }
                />

              </label>

              <label className="art-checkbox">

                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    change(
                      "is_active",
                      e.target.checked
                    )
                  }
                />

                <div>
                  <strong>Active Template</strong>

                  <small>
                    Available to permitted department agents.
                  </small>
                </div>

              </label>

              {formError && (
                <div
                  className="art-inline-error"
                  role="alert"
                >
                  {formError}
                </div>
              )}

            </div>

            <div className="art-modal-footer">

              <button
                type="button"
                className="art-cancel-btn"
                disabled={saving}
                onClick={() => setForm(null)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="art-primary-btn"
                disabled={
                  saving ||
                  optionsLoading ||
                  Boolean(optionError)
                }
              >
                {saving
                  ? "Saving..."
                  : editing == null
                    ? "Create Template"
                    : "Update Template"}
              </button>

            </div>

          </form>

        </div>
      )}

      {/* =====================================================
          VIEW TEMPLATE MODAL
      ===================================================== */}

      {opened && !form && (
        <div className="art-modal-overlay">

          <article
            className="art-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="art-preview-title"
          >

            <div className="art-modal-header">

              <div className="art-modal-heading">

                <div className="art-modal-icon">
                  <ClipboardList size={23} />
                </div>

                <div>
                  <h2 id="art-preview-title">
                    {opened.title}
                  </h2>

                  <p>
                    Resolution Template Preview
                  </p>
                </div>

              </div>

              <button
                type="button"
                className="art-close-btn"
                aria-label="Close preview"
                onClick={() => setOpenedId(null)}
              >
                <X size={21} />
              </button>

            </div>

            <div className="art-modal-body">

              <div className="art-preview-meta">

                <span className="art-category">
                  {opened.category || "General"}
                </span>

                {admin && (
                  <>
                    <span className="art-category">
                      {departmentName(
                        opened.department_id
                      )}
                    </span>

                    <span
                      className={`art-status ${
                        opened.is_active
                          ? "art-status-active"
                          : "art-status-inactive"
                      }`}
                    >
                      {opened.is_active
                        ? "Active"
                        : "Inactive"}
                    </span>
                  </>
                )}

              </div>

              <div className="art-preview-content">
                {opened.body}
              </div>

            </div>

            <div className="art-modal-footer">

              <button
                type="button"
                className="art-cancel-btn"
                onClick={() => setOpenedId(null)}
              >
                Close
              </button>

              {admin && (
                <button
                  type="button"
                  className="art-cancel-btn"
                  onClick={() => openEditor(opened)}
                >
                  <Pencil size={15} />
                  Edit
                </button>
              )}

              <button
                type="button"
                className="art-primary-btn"
                onClick={() => copy(opened)}
              >
                <Copy size={16} />
                Copy Template
              </button>

            </div>

          </article>

        </div>
      )}

    </section>
  );
}