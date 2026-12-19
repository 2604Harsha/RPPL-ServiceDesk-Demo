import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  LibraryBig,
  BookOpen,
  Plus,
  Search,
  RefreshCw,
  Eye,
  Pencil,
  Send,
  Archive,
  RotateCcw,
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

const ARTICLES_URL =
  `${BASE_URL}/knowledge-articles`;

/* =========================================
   ARTICLE STATUS
========================================= */

const STATUSES = [
  "Draft",
  "Published",
  "Archived",
];

/* =========================================
   VISIBILITY OPTIONS
========================================= */

const VISIBILITIES = [
  "All",
  "Employees",
  "Agents",
  "Managers",
];

/* =========================================
   INITIAL FORM
========================================= */

const INITIAL_FORM = {
  title: "",
  department_id: "",
  sub_department_id: "",
  category: "",
  visibility: "All",
  content: "",
  status: "Draft",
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
   GET API RESPONSE LIST
========================================= */

function getArticleList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.articles)) {
    return data.articles;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  throw new Error(
    "Invalid Knowledge Base API response."
  );
}

/* =========================================
   LOAD ALL ARTICLES
========================================= */

async function loadAllArticles() {
  const result = [];

  const limit = 100;

  let skip = 0;

  while (true) {
    const response = await api.get(
      ARTICLES_URL,
      {
        params: {
          skip,
          limit,
        },
      }
    );

    const records = getArticleList(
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
   FORMAT DATE
========================================= */

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/* =========================================
   BUILD API PAYLOAD
========================================= */

function buildPayload(form) {
  return {
    title: form.title.trim(),

    department_id: form.department_id
      ? Number(form.department_id)
      : null,

    sub_department_id:
      form.sub_department_id
        ? Number(form.sub_department_id)
        : null,

    category:
      form.category?.trim() || null,

    visibility: form.visibility,

    content: form.content.trim(),

    status: form.status,
  };
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function KnowledgeBase() {
  const dialogRef = useRef(null);

  const [articles, setArticles] =
    useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [subDepartments, setSubDepartments] =
    useState([]);

  const [services, setServices] =
    useState([]);

  const [mode, setMode] =
    useState(null);

  const [form, setForm] =
    useState(null);

  const [editingId, setEditingId] =
    useState(null);

  const [selectedArticle, setSelectedArticle] =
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

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [visibilityFilter, setVisibilityFilter] =
    useState("all");

  const dialogOpen = mode !== null;

  /* =========================================
     LOAD ARTICLES AND OPTIONS
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setLoadError("");

      try {
        const [
          articleRecords,
          optionsResponse,
        ] = await Promise.all([
          loadAllArticles(),

          api.get(
            `${BASE_URL}/options`
          ),
        ]);

        if (cancelled) {
          return;
        }

        const options =
          optionsResponse.data;

        setArticles(articleRecords);

        setDepartments(
          options.departments ?? []
        );

        setSubDepartments(
          options.sub_departments ?? []
        );

        setServices(
          options.services ?? []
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
     AVAILABLE SUB-DEPARTMENTS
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
     AVAILABLE SERVICE CATEGORIES
  ========================================= */

  const availableCategories = [
    ...new Set(
      services
        .filter((item) => {
          if (!form?.department_id) {
            return true;
          }

          if (
            String(item.department_id) !==
            form.department_id
          ) {
            return false;
          }

          if (form.sub_department_id) {
            return (
              String(
                item.sub_department_id ?? ""
              ) ===
              form.sub_department_id
            );
          }

          return true;
        })
        .map((item) => item.service_name)
        .filter(Boolean)
    ),
  ].sort();

  /* =========================================
     ARTICLE STATISTICS
  ========================================= */

  const statistics = [
    {
      title: "Total Articles",
      value: articles.length,
      color: "total",
    },
    {
      title: "Published",
      value: articles.filter(
        (item) => item.status === "Published"
      ).length,
      color: "published",
    },
    {
      title: "Drafts",
      value: articles.filter(
        (item) => item.status === "Draft"
      ).length,
      color: "draft",
    },
    {
      title: "Archived",
      value: articles.filter(
        (item) => item.status === "Archived"
      ).length,
      color: "archived",
    },
  ];

  /* =========================================
     FILTER KNOWLEDGE ARTICLES
  ========================================= */

  const filteredArticles = articles.filter(
    (item) => {
      const searchableText = [
        item.article_code,
        item.title,
        item.category,
        item.content,
        departmentName(
          item.department_id
        ),
        subDepartmentName(
          item.sub_department_id
        ),
        item.visibility,
        item.status,
      ]
        .filter(Boolean)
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

      const matchesVisibility =
        visibilityFilter === "all" ||
        item.visibility === visibilityFilter;

      const matchesStatus =
        statusFilter === "all" ||
        item.status === statusFilter;

      return (
        matchesSearch &&
        matchesDepartment &&
        matchesVisibility &&
        matchesStatus
      );
    }
  );

  /* =========================================
     CREATE ARTICLE
  ========================================= */

  function openCreateArticle() {
    setMode("create");

    setEditingId(null);

    setSelectedArticle(null);

    setForm({
      ...INITIAL_FORM,
    });

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     EDIT ARTICLE
  ========================================= */

  function openEditArticle(article) {
    if (article.status === "Archived") {
      return;
    }

    setMode("edit");

    setEditingId(article.id);

    setSelectedArticle(null);

    setForm({
      title:
        article.title || "",

      department_id: String(
        article.department_id ?? ""
      ),

      sub_department_id: String(
        article.sub_department_id ?? ""
      ),

      category:
        article.category || "",

      visibility:
        article.visibility || "All",

      content:
        article.content || "",

      status:
        article.status || "Draft",
    });

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     PREVIEW ARTICLE
  ========================================= */

  function openPreview(article) {
    setMode("preview");

    setSelectedArticle(article);

    setEditingId(null);
    setForm(null);
    setFormError("");
  }

  /* =========================================
     OPEN DIALOG
  ========================================= */

  useEffect(() => {
    if (
      dialogOpen &&
      dialogRef.current &&
      !dialogRef.current.open
    ) {
      dialogRef.current.showModal();
    }
  }, [dialogOpen]);

  /* =========================================
     RESET DIALOG
  ========================================= */

  function resetDialog() {
    setMode(null);
    setForm(null);
    setEditingId(null);
    setSelectedArticle(null);
    setFormError("");
  }

  /* =========================================
     CLOSE DIALOG
  ========================================= */

  function closeDialog() {
    if (saving) {
      return;
    }

    dialogRef.current?.close();

    resetDialog();
  }

  /* =========================================
     CHANGE FORM VALUES
  ========================================= */

  function changeForm(name, value) {
    setForm((previous) => {
      const next = {
        ...previous,
        [name]: value,
      };

      if (name === "department_id") {
        next.sub_department_id = "";
        next.category = "";
      }

      if (name === "sub_department_id") {
        next.category = "";
      }

      return next;
    });
  }

  /* =========================================
     SAVE ARTICLE
  ========================================= */

  async function saveArticle(event) {
    event.preventDefault();

    if (!form || saving) {
      return;
    }

    setFormError("");

    const payload = buildPayload(form);

    if (!payload.title) {
      setFormError(
        "Please enter the article title."
      );

      return;
    }

    if (!payload.content) {
      setFormError(
        "Please enter the article content."
      );

      return;
    }

    if (
      !VISIBILITIES.includes(
        payload.visibility
      )
    ) {
      setFormError(
        "Select a valid visibility."
      );

      return;
    }

    setSaving(true);

    try {
      if (editingId !== null) {
        await api.put(
          `${ARTICLES_URL}/${editingId}`,
          payload
        );

        setMessage(
          "Knowledge article updated successfully."
        );
      } else {
        await api.post(
          ARTICLES_URL,

          {
            ...payload,
            status: "Draft",
          }
        );

        setMessage(
          "Knowledge article saved as draft."
        );
      }

      dialogRef.current?.close();

      resetDialog();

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
     PUBLISH ARTICLE
  ========================================= */

  async function publishArticle(article) {
    if (
      busyId !== null ||
      article.status !== "Draft"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Publish "${article.title}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(article.id);
    setActionError("");
    setMessage("");

    try {
      await api.patch(
        `${ARTICLES_URL}/${article.id}/publish`
      );

      setMessage(
        "Knowledge article published successfully."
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
     ARCHIVE ARTICLE
  ========================================= */

  async function archiveArticle(article) {
    if (
      busyId !== null ||
      article.status === "Archived"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Archive "${article.title}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(article.id);
    setActionError("");
    setMessage("");

    try {
      await api.delete(
        `${ARTICLES_URL}/${article.id}`
      );

      setMessage(
        "Knowledge article archived successfully."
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
     RESTORE ARTICLE AS DRAFT
  ========================================= */

  async function restoreArticle(article) {
    if (
      busyId !== null ||
      article.status !== "Archived"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Restore "${article.title}" as a draft?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(article.id);
    setActionError("");
    setMessage("");

    try {
      await api.put(
        `${ARTICLES_URL}/${article.id}`,

        buildPayload({
          ...article,
          status: "Draft",
        })
      );

      setMessage(
        "Knowledge article restored as draft."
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
    setVisibilityFilter("all");
    setStatusFilter("all");
  }

  /* =========================================
     PAGE
  ========================================= */

  return (
    <section className="sm-page sla-page kb-page">

      {/* HEADER */}

      <div className="sm-header">

        <div className="sm-heading">

          <div className="sm-icon">
            <LibraryBig size={25} />
          </div>

          <div>
            <h1>Knowledge Base</h1>

            <p>
              Manage support articles, solutions,
              FAQs and documentation.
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
          onClick={openCreateArticle}
        >
          <Plus size={19} />

          Create Article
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

      {/* ARTICLE STATISTICS */}

      <div className="sla-stats-grid">

        {statistics.map((item) => (
          <div
            className={`sla-stat-card kb-stat-${item.color}`}
            key={item.title}
          >
            <span className="sla-stat-label">
              {item.title}
            </span>

            <strong className="sla-stat-value">
              {loading || loadError
                ? "—"
                : item.value}
            </strong>
          </div>
        ))}

      </div>

      {/* ARTICLE TABLE */}

      <div className="sla-table-card">

        <div className="sla-table-header">

          <div>
            <h2>Knowledge Articles</h2>

            <p>
              {loading
                ? "Loading articles..."
                : `${filteredArticles.length} of ${articles.length} articles`}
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
              aria-label="Search articles"
              placeholder="Search articles..."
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
              Global Articles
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
            aria-label="Filter by visibility"
            value={visibilityFilter}
            onChange={(event) =>
              setVisibilityFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Visibility
            </option>

            {VISIBILITIES.map((item) => (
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

            {STATUSES.map((item) => (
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
            className="sla-outline-button"
            onClick={resetFilters}
          >
            Reset
          </button>

        </div>

        {/* TABLE */}

        <div className="sla-table-scroll">

          <table className="sla-table kb-table">

            <thead>
              <tr>
                <th>Article ID</th>
                <th>Article Title</th>
                <th>Department</th>
                <th>Sub-Department</th>
                <th>Category</th>
                <th>Visibility</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="sla-empty"
                  >
                    Loading knowledge articles...
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td
                    colSpan={8}
                    className="sla-empty"
                  >
                    Unable to load articles.
                  </td>
                </tr>
              ) : filteredArticles.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="sla-empty"
                  >
                    <div className="sla-empty-content">

                      <BookOpen size={34} />

                      <strong>
                        No knowledge articles found
                      </strong>

                      <p>
                        {articles.length === 0
                          ? "Create your first knowledge article."
                          : "Try changing your filters."}
                      </p>

                      {articles.length === 0 && (
                        <button
                          type="button"
                          className="sla-save-button"
                          onClick={
                            openCreateArticle
                          }
                        >
                          <Plus size={17} />

                          Create Article
                        </button>
                      )}

                    </div>
                  </td>
                </tr>
              ) : (
                filteredArticles.map((item) => (
                  <tr key={item.id}>

                    {/* ARTICLE ID */}

                    <td>
                      <span className="kb-article-code">
                        {item.article_code ||
                          `#${item.id}`}
                      </span>
                    </td>

                    {/* ARTICLE TITLE */}

                    <td>
                      <button
                        type="button"
                        className="kb-title-button"
                        onClick={() =>
                          openPreview(item)
                        }
                      >
                        {item.title}
                      </button>
                    </td>

                    {/* DEPARTMENT */}

                    <td>
                      {departmentName(
                        item.department_id
                      )}
                    </td>

                    {/* SUB-DEPARTMENT */}

                    <td>
                      {subDepartmentName(
                        item.sub_department_id
                      )}
                    </td>

                    {/* CATEGORY */}

                    <td>
                      {item.category || "General"}
                    </td>

                    {/* VISIBILITY */}

                    <td>
                      <span className="kb-visibility">
                        {item.visibility}
                      </span>
                    </td>

                    {/* STATUS */}

                    <td>
                      <span
                        className={`kb-status kb-status-${
                          item.status.toLowerCase()
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>

                    {/* ACTIONS */}

                    <td>
                      <div className="sla-actions">

                        {/* PREVIEW */}

                        <button
                          type="button"
                          className="kb-view-button"
                          title="Preview article"
                          aria-label={`Preview ${item.title}`}
                          onClick={() =>
                            openPreview(item)
                          }
                        >
                          <Eye size={16} />
                        </button>

                        {/* EDIT */}

                        {item.status !==
                          "Archived" && (
                            <button
                              type="button"
                              className="sla-edit-button"
                              title="Edit article"
                              aria-label={`Edit ${item.title}`}
                              disabled={
                                busyId !== null
                              }
                              onClick={() =>
                                openEditArticle(item)
                              }
                            >
                              <Pencil size={16} />
                            </button>
                          )}

                        {/* PUBLISH */}

                        {item.status === "Draft" && (
                          <button
                            type="button"
                            className="kb-publish-button"
                            title="Publish article"
                            aria-label={`Publish ${item.title}`}
                            disabled={
                              busyId !== null
                            }
                            onClick={() =>
                              publishArticle(item)
                            }
                          >
                            <Send size={16} />
                          </button>
                        )}

                        {/* ARCHIVE */}

                        {item.status !==
                          "Archived" && (
                          <button
                            type="button"
                            className="kb-archive-button"
                            title="Archive article"
                            aria-label={`Archive ${item.title}`}
                            disabled={
                              busyId !== null
                            }
                            onClick={() =>
                              archiveArticle(item)
                            }
                          >
                            <Archive size={16} />
                          </button>
                        )}

                        {/* RESTORE */}

                        {item.status ===
                          "Archived" && (
                            <button
                              type="button"
                              className="kb-restore-button"
                              title="Restore as draft"
                              aria-label={`Restore ${item.title}`}
                              disabled={
                                busyId !== null
                              }
                              onClick={() =>
                                restoreArticle(item)
                              }
                            >
                              <RotateCcw size={16} />
                            </button>
                          )}

                        {busyId === item.id && (
                          <RefreshCw
                            size={14}
                            className="sla-spin"
                          />
                        )}

                      </div>
                    </td>

                  </tr>
                ))
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ARTICLE DIALOG */}

      <dialog
        ref={dialogRef}
        className="sla-dialog kb-dialog"
        aria-labelledby="kb-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClose={resetDialog}
      >

        {/* CREATE / EDIT ARTICLE */}

        {mode !== "preview" && form && (
          <form onSubmit={saveArticle}>

            <div className="sla-dialog-header">

              <div className="sla-dialog-icon">
                <BookOpen size={24} />
              </div>

              <div>
                <h2 id="kb-dialog-title">
                  {mode === "edit"
                    ? "Edit Knowledge Article"
                    : "Create Knowledge Article"}
                </h2>

                <p>
                  Manage support documentation.
                </p>
              </div>

              <button
                type="button"
                className="sla-close-button"
                aria-label="Close article form"
                disabled={saving}
                onClick={closeDialog}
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

                {/* ARTICLE TITLE */}

                <label className="sla-field sla-full">
                  <span>Article Title *</span>

                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={form.title}
                    placeholder="Enter article title"
                    onChange={(event) =>
                      changeForm(
                        "title",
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
                    value={
                      form.sub_department_id
                    }
                    disabled={
                      !form.department_id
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

                {/* CATEGORY */}

                <label className="sla-field">
                  <span>Category</span>

                  <input
                    type="text"
                    maxLength={150}
                    list="kb-category-options"
                    value={form.category}
                    placeholder="Select or enter category"
                    onChange={(event) =>
                      changeForm(
                        "category",
                        event.target.value
                      )
                    }
                  />

                  <datalist id="kb-category-options">
                    {availableCategories.map(
                      (item) => (
                        <option
                          key={item}
                          value={item}
                        />
                      )
                    )}
                  </datalist>
                </label>

                {/* VISIBILITY */}

                <label className="sla-field">
                  <span>Visibility *</span>

                  <select
                    value={form.visibility}
                    onChange={(event) =>
                      changeForm(
                        "visibility",
                        event.target.value
                      )
                    }
                  >
                    {VISIBILITIES.map((item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item === "All"
                          ? "All Users"
                          : item}
                      </option>
                    ))}
                  </select>
                </label>

                {/* ARTICLE CONTENT */}

                <label className="sla-field sla-full">

                  <span>Article Content *</span>

                  <textarea
                    className="kb-content-input"
                    required
                    rows={10}
                    value={form.content}
                    placeholder={
                      "Enter the article content, " +
                      "troubleshooting steps or FAQs..."
                    }
                    onChange={(event) =>
                      changeForm(
                        "content",
                        event.target.value
                      )
                    }
                  />

                  <span className="kb-character-count">
                    {form.content.length} characters
                  </span>

                </label>

              </fieldset>

              <div className="sla-preview">

                <Info size={18} />

                <div>
                  {mode === "create"
                    ? "New articles are saved as drafts. Publish the article when it is ready."
                    : form.status === "Published"
                      ? "Changes to this published article will be saved immediately."
                      : "This article remains a draft until it is published."}
                </div>

              </div>

            </div>

            {/* FORM FOOTER */}

            <div className="sla-dialog-footer">

              <button
                type="button"
                className="sla-outline-button"
                disabled={saving}
                onClick={closeDialog}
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
                  : mode === "edit"
                    ? "Save Changes"
                    : "Save as Draft"}
              </button>

            </div>

          </form>
        )}

        {/* ARTICLE PREVIEW */}

        {mode === "preview" &&
          selectedArticle && (
            <div className="kb-preview-dialog">

              <div className="sla-dialog-header">

                <div className="sla-dialog-icon">
                  <BookOpen size={24} />
                </div>

                <div>
                  <h2 id="kb-dialog-title">
                    Article Preview
                  </h2>

                  <p>
                    {selectedArticle.article_code}
                  </p>
                </div>

                <button
                  type="button"
                  className="sla-close-button"
                  aria-label="Close article preview"
                  onClick={closeDialog}
                >
                  <X size={21} />
                </button>

              </div>

              <div className="sla-dialog-body">

                <div className="kb-preview-heading">

                  <span
                    className={`kb-status kb-status-${
                      selectedArticle.status.toLowerCase()
                    }`}
                  >
                    {selectedArticle.status}
                  </span>

                  <h2>
                    {selectedArticle.title}
                  </h2>

                </div>

                <div className="kb-preview-meta">

                  <div>
                    <span>Department</span>

                    <strong>
                      {departmentName(
                        selectedArticle.department_id
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Sub-Department</span>

                    <strong>
                      {subDepartmentName(
                        selectedArticle.sub_department_id
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Category</span>

                    <strong>
                      {selectedArticle.category ||
                        "General"}
                    </strong>
                  </div>

                  <div>
                    <span>Visibility</span>

                    <strong>
                      {selectedArticle.visibility}
                    </strong>
                  </div>

                  <div>
                    <span>Created Date</span>

                    <strong>
                      {formatDate(
                        selectedArticle.created_at
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Published Date</span>

                    <strong>
                      {formatDate(
                        selectedArticle.published_at
                      )}
                    </strong>
                  </div>

                </div>

                <div className="kb-preview-content">
                  {selectedArticle.content}
                </div>

              </div>

              <div className="sla-dialog-footer">

                <button
                  type="button"
                  className="sla-outline-button"
                  onClick={closeDialog}
                >
                  Close
                </button>

                {selectedArticle.status !==
                  "Archived" && (
                    <button
                      type="button"
                      className="sla-save-button"
                      disabled={busyId !== null}
                      onClick={() =>
                        openEditArticle(
                          selectedArticle
                        )
                      }
                    >
                      <Pencil size={17} />

                      Edit Article
                    </button>
                  )}

              </div>

            </div>
          )}

      </dialog>

    </section>
  );
}