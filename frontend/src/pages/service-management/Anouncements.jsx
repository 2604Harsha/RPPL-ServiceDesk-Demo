import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Megaphone,
  Plus,
  Search,
  RefreshCw,
  Eye,
  Pencil,
  Send,
  Archive,
  RotateCcw,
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

const ANNOUNCEMENTS_URL =
  `${BASE_URL}/announcements`;

/* =========================================
   ANNOUNCEMENT TYPES
========================================= */

const ANNOUNCEMENT_TYPES = [
  "Information",
  "Warning",
  "Maintenance",
  "Critical",
];

/* =========================================
   TARGET AUDIENCES
========================================= */

const AUDIENCES = [
  "All",
  "Employees",
  "Agents",
  "Managers",
];

/* =========================================
   ANNOUNCEMENT STATUS
========================================= */

const STATUSES = [
  "Draft",
  "Published",
  "Scheduled",
  "Expired",
  "Archived",
];

/* =========================================
   INITIAL FORM
========================================= */

const INITIAL_FORM = {
  title: "",
  description: "",
  department_id: "",
  sub_department_id: "",
  target_audience: "All",
  announcement_type: "Information",
  start_at: "",
  end_at: "",
  email_notification: false,
  in_app_notification: true,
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

function getAnnouncementList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.announcements)) {
    return data.announcements;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  throw new Error(
    "Invalid announcements API response."
  );
}

/* =========================================
   LOAD ALL ANNOUNCEMENTS
========================================= */

async function loadAllAnnouncements() {
  const result = [];

  const limit = 100;

  let skip = 0;

  while (true) {
    const response = await api.get(
      ANNOUNCEMENTS_URL,
      {
        params: {
          skip,
          limit,
        },
      }
    );

    const records = getAnnouncementList(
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
   FORMAT DATE AND TIME IN IST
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
   CONVERT API UTC TIME TO IST INPUT
========================================= */

function toISTInput(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }
  ).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((item) => [
      item.type,
      item.value,
    ])
  );

  return (
    `${values.year}-${values.month}-${values.day}` +
    `T${values.hour}:${values.minute}`
  );
}

/* =========================================
   CONVERT IST INPUT TO UTC
========================================= */

function toUTC(value) {
  if (
    !value ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
      .test(value)
  ) {
    return null;
  }

  const date = new Date(
    `${value}:00+05:30`
  );

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

/* =========================================
   GET CURRENT ANNOUNCEMENT STATUS
========================================= */

function getDisplayStatus(
  announcement,
  currentTime
) {
  if (
    announcement.status === "Draft" ||
    announcement.status === "Archived"
  ) {
    return announcement.status;
  }

  if (
    announcement.status !== "Published"
  ) {
    return announcement.status;
  }

  const start = new Date(
    announcement.start_at
  ).getTime();

  const end = new Date(
    announcement.end_at
  ).getTime();

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  ) {
    return "Invalid Schedule";
  }

  if (currentTime >= end) {
    return "Expired";
  }

  if (currentTime < start) {
    return "Scheduled";
  }

  return "Published";
}

/* =========================================
   BUILD API PAYLOAD
========================================= */

function buildPayload(
  form,
  convertDates = true
) {
  return {
    title: form.title.trim(),

    description:
      form.description.trim(),

    department_id: form.department_id
      ? Number(form.department_id)
      : null,

    sub_department_id:
      form.sub_department_id
        ? Number(form.sub_department_id)
        : null,

    target_audience:
      form.target_audience,

    announcement_type:
      form.announcement_type,

    start_at: convertDates
      ? toUTC(form.start_at)
      : form.start_at,

    end_at: convertDates
      ? toUTC(form.end_at)
      : form.end_at,

    email_notification:
      Boolean(form.email_notification),

    in_app_notification:
      Boolean(form.in_app_notification),

    status: form.status,
  };
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function Announcements() {
  const dialogRef = useRef(null);

  const [announcements, setAnnouncements] =
    useState([]);

  const [departments, setDepartments] =
    useState([]);

  const [subDepartments, setSubDepartments] =
    useState([]);

  const [mode, setMode] =
    useState(null);

  const [form, setForm] =
    useState(null);

  const [editingId, setEditingId] =
    useState(null);

  const [
    selectedAnnouncement,
    setSelectedAnnouncement,
  ] = useState(null);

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

  const [typeFilter, setTypeFilter] =
    useState("all");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [currentTime, setCurrentTime] =
    useState(Date.now());

  const dialogOpen = mode !== null;

  /* =========================================
     UPDATE SCHEDULE STATUS
  ========================================= */

  useEffect(() => {
    const timer = window.setInterval(
      () => {
        setCurrentTime(Date.now());
      },
      30000
    );

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  /* =========================================
     LOAD RECORDS AND OPTIONS
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setLoadError("");

      try {
        const [
          announcementRecords,
          optionsResponse,
        ] = await Promise.all([
          loadAllAnnouncements(),

          api.get(
            `${BASE_URL}/options`
          ),
        ]);

        if (cancelled) {
          return;
        }

        const options =
          optionsResponse.data;

        setAnnouncements(
          announcementRecords
        );

        setDepartments(
          options.departments ?? []
        );

        setSubDepartments(
          options.sub_departments ?? []
        );

        setCurrentTime(Date.now());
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
     ANNOUNCEMENT STATISTICS
  ========================================= */

  const statistics = [
    {
      title: "Total Announcements",
      value: announcements.length,
      color: "total",
    },
    {
      title: "Published",
      value: announcements.filter(
        (item) =>
          getDisplayStatus(
            item,
            currentTime
          ) === "Published"
      ).length,
      color: "published",
    },
    {
      title: "Scheduled",
      value: announcements.filter(
        (item) =>
          getDisplayStatus(
            item,
            currentTime
          ) === "Scheduled"
      ).length,
      color: "scheduled",
    },
    {
      title: "Expired",
      value: announcements.filter(
        (item) =>
          getDisplayStatus(
            item,
            currentTime
          ) === "Expired"
      ).length,
      color: "expired",
    },
  ];

  /* =========================================
     FILTER ANNOUNCEMENTS
  ========================================= */

  const filteredAnnouncements =
    announcements.filter((item) => {
      const actualStatus =
        getDisplayStatus(
          item,
          currentTime
        );

      const searchableText = [
        item.announcement_code,
        item.title,
        item.description,
        item.announcement_type,
        item.target_audience,
        departmentName(
          item.department_id
        ),
        subDepartmentName(
          item.sub_department_id
        ),
        actualStatus,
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

      const matchesType =
        typeFilter === "all" ||
        item.announcement_type ===
          typeFilter;

      const matchesStatus =
        statusFilter === "all" ||
        actualStatus === statusFilter;

      return (
        matchesSearch &&
        matchesDepartment &&
        matchesType &&
        matchesStatus
      );
    });

  /* =========================================
     OPEN CREATE ANNOUNCEMENT
  ========================================= */

  function openCreateAnnouncement() {
    setMode("create");

    setEditingId(null);

    setSelectedAnnouncement(null);

    setForm({
      ...INITIAL_FORM,
    });

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     OPEN EDIT ANNOUNCEMENT
  ========================================= */

  function openEditAnnouncement(item) {
    if (item.status === "Archived") {
      return;
    }

    setMode("edit");

    setEditingId(item.id);

    setSelectedAnnouncement(null);

    setForm({
      title:
        item.title || "",

      description:
        item.description || "",

      department_id: String(
        item.department_id ?? ""
      ),

      sub_department_id: String(
        item.sub_department_id ?? ""
      ),

      target_audience:
        item.target_audience || "All",

      announcement_type:
        item.announcement_type ||
        "Information",

      start_at:
        toISTInput(item.start_at),

      end_at:
        toISTInput(item.end_at),

      email_notification:
        Boolean(item.email_notification),

      in_app_notification:
        Boolean(item.in_app_notification),

      status:
        item.status || "Draft",
    });

    setFormError("");
    setActionError("");
    setMessage("");
  }

  /* =========================================
     OPEN PREVIEW
  ========================================= */

  function openPreview(item) {
    setMode("preview");

    setSelectedAnnouncement(item);

    setForm(null);
    setEditingId(null);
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
    setSelectedAnnouncement(null);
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
     SAVE ANNOUNCEMENT
  ========================================= */

  async function saveAnnouncement(event) {
    event.preventDefault();

    if (!form || saving) {
      return;
    }

    setFormError("");

    const payload = buildPayload(form);

    if (!payload.title) {
      setFormError(
        "Please enter the announcement title."
      );

      return;
    }

    if (!payload.description) {
      setFormError(
        "Please enter the announcement description."
      );

      return;
    }

    if (
      !payload.start_at ||
      !payload.end_at
    ) {
      setFormError(
        "Please select a valid start and end date."
      );

      return;
    }

    if (
      new Date(payload.end_at).getTime() <=
      new Date(payload.start_at).getTime()
    ) {
      setFormError(
        "End date and time must be after the start date and time."
      );

      return;
    }

    setSaving(true);

    try {
      if (editingId !== null) {
        await api.put(
          `${ANNOUNCEMENTS_URL}/${editingId}`,
          payload
        );

        setMessage(
          "Announcement updated successfully."
        );
      } else {
        await api.post(
          ANNOUNCEMENTS_URL,

          {
            ...payload,
            status: "Draft",
          }
        );

        setMessage(
          "Announcement saved as draft."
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
     PUBLISH / SCHEDULE ANNOUNCEMENT
  ========================================= */

  async function publishAnnouncement(item) {
    if (
      busyId !== null ||
      item.status !== "Draft"
    ) {
      return;
    }

    const start = new Date(
      item.start_at
    ).getTime();

    const end = new Date(
      item.end_at
    ).getTime();

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      end <= Date.now()
    ) {
      setActionError(
        "Update the announcement schedule before publishing."
      );

      return;
    }

    const scheduled =
      start > Date.now();

    const confirmed = window.confirm(
      scheduled
        ? `Schedule "${item.title}" for ${formatDate(item.start_at)} IST?`
        : `Publish "${item.title}" now?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(item.id);
    setActionError("");
    setMessage("");

    try {
      await api.patch(
        `${ANNOUNCEMENTS_URL}/${item.id}/publish`
      );

      setMessage(
        scheduled
          ? "Announcement scheduled successfully."
          : "Announcement published successfully."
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
     ARCHIVE ANNOUNCEMENT
  ========================================= */

  async function archiveAnnouncement(item) {
    if (
      busyId !== null ||
      item.status === "Archived"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Archive "${item.title}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(item.id);
    setActionError("");
    setMessage("");

    try {
      await api.delete(
        `${ANNOUNCEMENTS_URL}/${item.id}`
      );

      setMessage(
        "Announcement archived successfully."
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
     RESTORE ANNOUNCEMENT AS DRAFT
  ========================================= */

  async function restoreAnnouncement(item) {
    if (
      busyId !== null ||
      item.status !== "Archived"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Restore "${item.title}" as a draft?`
    );

    if (!confirmed) {
      return;
    }

    setBusyId(item.id);
    setActionError("");
    setMessage("");

    try {
      const payload = buildPayload(
        {
          ...item,
          status: "Draft",
        },
        false
      );

      await api.put(
        `${ANNOUNCEMENTS_URL}/${item.id}`,
        payload
      );

      setMessage(
        "Announcement restored as draft."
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
    setTypeFilter("all");
    setStatusFilter("all");
  }

  /* =========================================
     PAGE
  ========================================= */

  return (
    <section className="sm-page sla-page ann-page">

      {/* HEADER */}

      <div className="sm-header">

        <div className="sm-heading">

          <div className="sm-icon">
            <Megaphone size={25} />
          </div>

          <div>
            <h1>Announcements</h1>

            <p>
              Manage organization-wide
              announcements and
              maintenance notifications.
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
          onClick={
            openCreateAnnouncement
          }
        >
          <Plus size={19} />

          Create Announcement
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

      {/* STATISTICS */}

      <div className="sla-stats-grid">

        {statistics.map((item) => (
          <div
            className={`sla-stat-card ann-stat-${item.color}`}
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

      {/* ANNOUNCEMENTS TABLE */}

      <div className="sla-table-card">

        <div className="sla-table-header">

          <div>
            <h2>All Announcements</h2>

            <p>
              {loading
                ? "Loading announcements..."
                : `${filteredAnnouncements.length} of ${announcements.length} announcements`}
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

        {/* COMPACT FILTERS */}

        <div className="sla-filters">

          <div className="sla-search">

            <Search size={17} />

            <input
              type="search"
              value={search}
              aria-label="Search announcements"
              placeholder="Search announcements..."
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
              Global Announcements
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
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Types
            </option>

            {ANNOUNCEMENT_TYPES.map(
              (item) => (
                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>
              )
            )}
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

          <table className="sla-table ann-table">

            <thead>
              <tr>
                <th>Announcement ID</th>
                <th>Title</th>
                <th>Type</th>
                <th>Department</th>
                <th>Audience</th>
                <th>Start Date (IST)</th>
                <th>End Date (IST)</th>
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
                    Loading announcements...
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td
                    colSpan={9}
                    className="sla-empty"
                  >
                    Unable to load announcements.
                  </td>
                </tr>
              ) : filteredAnnouncements.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="sla-empty"
                  >
                    <div className="sla-empty-content">

                      <Megaphone size={34} />

                      <strong>
                        No announcements found
                      </strong>

                      <p>
                        {announcements.length === 0
                          ? "Create your first announcement."
                          : "Try changing your filters."}
                      </p>

                      {announcements.length === 0 && (
                        <button
                          type="button"
                          className="sla-save-button"
                          onClick={
                            openCreateAnnouncement
                          }
                        >
                          <Plus size={17} />

                          Create Announcement
                        </button>
                      )}

                    </div>
                  </td>
                </tr>
              ) : (
                filteredAnnouncements.map(
                  (item) => {
                    const actualStatus =
                      getDisplayStatus(
                        item,
                        currentTime
                      );

                    return (
                      <tr key={item.id}>

                        {/* ANNOUNCEMENT ID */}

                        <td>
                          <span className="ann-code">
                            {item.announcement_code ||
                              `#${item.id}`}
                          </span>
                        </td>

                        {/* TITLE */}

                        <td>
                          <button
                            type="button"
                            className="ann-title-button"
                            onClick={() =>
                              openPreview(item)
                            }
                          >
                            {item.title}
                          </button>
                        </td>

                        {/* TYPE */}

                        <td>
                          <span
                            className={`ann-type ann-type-${
                              item.announcement_type.toLowerCase()
                            }`}
                          >
                            {item.announcement_type}
                          </span>
                        </td>

                        {/* DEPARTMENT */}

                        <td>
                          <div className="ann-department">

                            <span>
                              {departmentName(
                                item.department_id
                              )}
                            </span>

                            {item.sub_department_id && (
                              <small>
                                {subDepartmentName(
                                  item.sub_department_id
                                )}
                              </small>
                            )}

                          </div>
                        </td>

                        {/* AUDIENCE */}

                        <td>
                          <span className="ann-audience">
                            {item.target_audience}
                          </span>
                        </td>

                        {/* START DATE */}

                        <td>
                          {formatDate(
                            item.start_at
                          )}
                        </td>

                        {/* END DATE */}

                        <td>
                          {formatDate(
                            item.end_at
                          )}
                        </td>

                        {/* STATUS */}

                        <td>
                          <span
                            className={`ann-status ann-status-${
                              actualStatus
                                .toLowerCase()
                                .replace(/\s+/g, "-")
                            }`}
                          >
                            {actualStatus}
                          </span>
                        </td>

                        {/* ACTIONS */}

                        <td>
                          <div className="sla-actions">

                            {/* PREVIEW */}

                            <button
                              type="button"
                              className="ann-view-button"
                              title="Preview announcement"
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
                                  title="Edit announcement"
                                  aria-label={`Edit ${item.title}`}
                                  disabled={
                                    busyId !== null
                                  }
                                  onClick={() =>
                                    openEditAnnouncement(
                                      item
                                    )
                                  }
                                >
                                  <Pencil size={16} />
                                </button>
                              )}

                            {/* PUBLISH */}

                            {item.status === "Draft" && (
                              <button
                                type="button"
                                className="ann-publish-button"
                                title="Publish or schedule"
                                aria-label={`Publish ${item.title}`}
                                disabled={
                                  busyId !== null
                                }
                                onClick={() =>
                                  publishAnnouncement(
                                    item
                                  )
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
                                  className="ann-archive-button"
                                  title="Archive announcement"
                                  aria-label={`Archive ${item.title}`}
                                  disabled={
                                    busyId !== null
                                  }
                                  onClick={() =>
                                    archiveAnnouncement(
                                      item
                                    )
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
                                  className="ann-restore-button"
                                  title="Restore as draft"
                                  aria-label={`Restore ${item.title}`}
                                  disabled={
                                    busyId !== null
                                  }
                                  onClick={() =>
                                    restoreAnnouncement(
                                      item
                                    )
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
                    );
                  }
                )
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ANNOUNCEMENT DIALOG */}

      <dialog
        ref={dialogRef}
        className="sla-dialog ann-dialog"
        aria-labelledby="ann-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClose={resetDialog}
      >

        {/* CREATE / EDIT FORM */}

        {mode !== "preview" && form && (
          <form onSubmit={saveAnnouncement}>

            {/* DIALOG HEADER */}

            <div className="sla-dialog-header">

              <div className="sla-dialog-icon">
                <Megaphone size={24} />
              </div>

              <div>
                <h2 id="ann-dialog-title">
                  {mode === "edit"
                    ? "Edit Announcement"
                    : "Create Announcement"}
                </h2>

                <p>
                  Configure communication
                  and maintenance notices.
                </p>
              </div>

              <button
                type="button"
                className="sla-close-button"
                aria-label="Close announcement form"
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

                {/* TITLE */}

                <label className="sla-field sla-full">

                  <span>Announcement Title *</span>

                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={form.title}
                    placeholder="Enter announcement title"
                    onChange={(event) =>
                      changeForm(
                        "title",
                        event.target.value
                      )
                    }
                  />

                </label>

                {/* ANNOUNCEMENT TYPE */}

                <label className="sla-field">

                  <span>Announcement Type *</span>

                  <select
                    value={
                      form.announcement_type
                    }
                    onChange={(event) =>
                      changeForm(
                        "announcement_type",
                        event.target.value
                      )
                    }
                  >
                    {ANNOUNCEMENT_TYPES.map(
                      (item) => (
                        <option
                          key={item}
                          value={item}
                        >
                          {item}
                        </option>
                      )
                    )}
                  </select>

                </label>

                {/* TARGET AUDIENCE */}

                <label className="sla-field">

                  <span>Target Audience *</span>

                  <select
                    value={
                      form.target_audience
                    }
                    onChange={(event) =>
                      changeForm(
                        "target_audience",
                        event.target.value
                      )
                    }
                  >
                    {AUDIENCES.map((item) => (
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

                {/* START DATE */}

                <label className="sla-field">

                  <span>
                    Start Date & Time (IST) *
                  </span>

                  <input
                    type="datetime-local"
                    required
                    step="60"
                    value={form.start_at}
                    onChange={(event) =>
                      changeForm(
                        "start_at",
                        event.target.value
                      )
                    }
                  />

                </label>

                {/* END DATE */}

                <label className="sla-field">

                  <span>
                    End Date & Time (IST) *
                  </span>

                  <input
                    type="datetime-local"
                    required
                    step="60"
                    min={
                      form.start_at || undefined
                    }
                    value={form.end_at}
                    onChange={(event) =>
                      changeForm(
                        "end_at",
                        event.target.value
                      )
                    }
                  />

                </label>

                {/* DESCRIPTION */}

                <label className="sla-field sla-full">

                  <span>Description *</span>

                  <textarea
                    className="ann-description-input"
                    rows={6}
                    required
                    value={form.description}
                    placeholder="Enter announcement details..."
                    onChange={(event) =>
                      changeForm(
                        "description",
                        event.target.value
                      )
                    }
                  />

                  <span className="ann-character-count">
                    {form.description.length} characters
                  </span>

                </label>

                {/* NOTIFICATION SETTINGS */}

                <div className="ann-notification-section sla-full">

                  <h3>
                    Notification Settings
                  </h3>

                  <label className="ann-checkbox-row">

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
                        Configure email delivery
                        to the target audience.
                      </p>
                    </div>

                  </label>

                  <label className="ann-checkbox-row">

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
                        Configure a service desk
                        notification for the audience.
                      </p>
                    </div>

                  </label>

                </div>

              </fieldset>

              {/* INFORMATION */}

              <div className="sla-preview">

                <Info size={18} />

                <div>
                  {mode === "create"
                    ? "New announcements are saved as drafts. Publish the announcement to activate its schedule."
                    : form.status === "Published"
                      ? "Changing the dates of a published announcement may change when it is visible."
                      : "This announcement remains a draft until published."}

                  <p>
                    Notification delivery requires
                    the backend notification worker.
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

        {/* ANNOUNCEMENT PREVIEW */}

        {mode === "preview" &&
          selectedAnnouncement && (
            <div className="ann-preview-dialog">

              <div className="sla-dialog-header">

                <div className="sla-dialog-icon">
                  <Megaphone size={24} />
                </div>

                <div>
                  <h2 id="ann-dialog-title">
                    Announcement Preview
                  </h2>

                  <p>
                    {selectedAnnouncement.announcement_code}
                  </p>
                </div>

                <button
                  type="button"
                  className="sla-close-button"
                  aria-label="Close preview"
                  onClick={closeDialog}
                >
                  <X size={21} />
                </button>

              </div>

              <div className="sla-dialog-body">

                <div className="ann-preview-heading">

                  <span
                    className={`ann-type ann-type-${
                      selectedAnnouncement
                        .announcement_type
                        .toLowerCase()
                    }`}
                  >
                    {
                      selectedAnnouncement
                        .announcement_type
                    }
                  </span>

                  <span
                    className={`ann-status ann-status-${
                      getDisplayStatus(
                        selectedAnnouncement,
                        currentTime
                      )
                        .toLowerCase()
                        .replace(/\s+/g, "-")
                    }`}
                  >
                    {getDisplayStatus(
                      selectedAnnouncement,
                      currentTime
                    )}
                  </span>

                  <h2>
                    {selectedAnnouncement.title}
                  </h2>

                </div>

                <div className="ann-preview-meta">

                  <div>
                    <span>Department</span>

                    <strong>
                      {departmentName(
                        selectedAnnouncement
                          .department_id
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Sub-Department</span>

                    <strong>
                      {subDepartmentName(
                        selectedAnnouncement
                          .sub_department_id
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Target Audience</span>

                    <strong>
                      {
                        selectedAnnouncement
                          .target_audience
                      }
                    </strong>
                  </div>

                  <div>
                    <span>Start Date (IST)</span>

                    <strong>
                      {formatDate(
                        selectedAnnouncement.start_at
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>End Date (IST)</span>

                    <strong>
                      {formatDate(
                        selectedAnnouncement.end_at
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Notification Preferences</span>

                    <strong>
                      {[
                        selectedAnnouncement
                          .email_notification
                          ? "Email"
                          : null,

                        selectedAnnouncement
                          .in_app_notification
                          ? "In-App"
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || "None"}
                    </strong>
                  </div>

                </div>

                <div className="ann-preview-content">
                  {
                    selectedAnnouncement.description
                  }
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

                {selectedAnnouncement.status !==
                  "Archived" && (
                    <button
                      type="button"
                      className="sla-save-button"
                      disabled={busyId !== null}
                      onClick={() =>
                        openEditAnnouncement(
                          selectedAnnouncement
                        )
                      }
                    >
                      <Pencil size={17} />

                      Edit Announcement
                    </button>
                  )}

              </div>

            </div>
          )}

      </dialog>

    </section>
  );
}