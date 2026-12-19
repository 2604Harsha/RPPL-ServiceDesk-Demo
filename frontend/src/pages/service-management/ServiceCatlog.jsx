import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  BookOpen,
  Search,
  Plus,
  Pencil,
  RefreshCw,
  Power,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import api from "../../api";

import "./ServiceManagement.css";


/* =========================================
   CONSTANTS
========================================= */

const BASE_URL = "/admin/service-management";

const PAGE_SIZE = 10;

const PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
];

const EMPTY_FORM = {
  service_name: "",
  department_id: "",
  sub_department_id: "",
  description: "",
  default_priority: "Medium",
  default_agent_id: "",
  is_active: true,
};

const EMPTY_OPTIONS = {
  departments: [],
  sub_departments: [],
  agents: [],
};


/* =========================================
   COMMON HELPERS
========================================= */

function normalize(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, " ");
}


function isSAPDepartment(department) {
  return [
    department?.code,
    department?.name,
  ].some((value) =>
    [
      "SAP",
      "SAP SUPPORT",
      "SAP SERVICES",
    ].includes(normalize(value))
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
    (typeof detail === "string" ? detail : null) ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}


function toPayload(form) {
  return {
    service_name: form.service_name.trim(),

    department_id: Number(form.department_id),

    sub_department_id: form.sub_department_id
      ? Number(form.sub_department_id)
      : null,

    description: form.description?.trim() || null,

    default_priority: form.default_priority,

    default_agent_id: form.default_agent_id
      ? Number(form.default_agent_id)
      : null,

    is_active: Boolean(form.is_active),
  };
}


/* =========================================
   FETCH ALL SERVICES
========================================= */

async function fetchAllServices(signal) {
  const limit = 500;

  let skip = 0;

  const records = [];

  while (true) {
    const response = await api.get(
      `${BASE_URL}/services`,
      {
        params: {
          skip,
          limit,
        },
        signal,
      }
    );

    if (!Array.isArray(response.data)) {
      throw new Error(
        "Invalid Service Catalog API response."
      );
    }

    const items = response.data;

    records.push(...items);

    if (items.length < limit) {
      break;
    }

    skip += limit;
  }

  return records;
}


/* =========================================
   SERVICE CATALOG
========================================= */

export default function ServiceCatalog() {

  const [services, setServices] = useState([]);

  const [options, setOptions] = useState(
    EMPTY_OPTIONS
  );

  const [summary, setSummary] = useState(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const [refreshKey, setRefreshKey] = useState(0);

  const [loadError, setLoadError] = useState("");

  const [actionError, setActionError] = useState("");

  const [message, setMessage] = useState("");

  /* FILTERS */

  const [search, setSearch] = useState("");

  const [departmentFilter, setDepartmentFilter] =
    useState("all");

  const [moduleFilter, setModuleFilter] =
    useState("all");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [page, setPage] = useState(1);

  /* SERVICE FORM */

  const [showForm, setShowForm] =
    useState(false);

  const [editingService, setEditingService] =
    useState(null);

  const [form, setForm] = useState({
    ...EMPTY_FORM,
  });


  /* =========================================
     LOAD SERVICE MANAGEMENT DATA
  ========================================= */

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function loadData() {
      setLoading(true);
      setLoadError("");

      try {
        const [
          serviceData,
          optionsResponse,
          summaryResponse,
        ] = await Promise.all([

          fetchAllServices(controller.signal),

          api.get(
            `${BASE_URL}/options`,
            {
              signal: controller.signal,
            }
          ),

          api.get(
            `${BASE_URL}/summary`,
            {
              signal: controller.signal,
            }
          ),
        ]);

        if (!active) return;

        setServices(serviceData);

        setOptions({
          departments:
            optionsResponse.data?.departments || [],

          sub_departments:
            optionsResponse.data?.sub_departments || [],

          agents:
            optionsResponse.data?.agents || [],
        });

        setSummary(
          summaryResponse.data?.service_catalog || null
        );

      } catch (error) {
        if (!active) return;

        setLoadError(
          getErrorMessage(error)
        );

      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      active = false;
      controller.abort();
    };

  }, [refreshKey]);


  /* =========================================
     LOOKUP MAPS
  ========================================= */

  const departmentMap = useMemo(() => {
    return Object.fromEntries(
      options.departments.map((item) => [
        String(item.id),
        item.name,
      ])
    );
  }, [options.departments]);


  const moduleMap = useMemo(() => {
    return Object.fromEntries(
      options.sub_departments.map((item) => [
        String(item.id),
        item.name,
      ])
    );
  }, [options.sub_departments]);


  const agentMap = useMemo(() => {
    return Object.fromEntries(
      options.agents.map((item) => [
        String(item.id),
        item.full_name,
      ])
    );
  }, [options.agents]);


  /* =========================================
     SELECTED FORM DEPARTMENT
  ========================================= */

  const selectedDepartment =
    options.departments.find(
      (item) =>
        String(item.id) === form.department_id
    );

  const isSAP = isSAPDepartment(
    selectedDepartment
  );


  /* =========================================
     FORM MODULE OPTIONS
  ========================================= */

  const availableModules =
    options.sub_departments.filter(
      (item) =>
        String(item.department_id) ===
        form.department_id
    );


  /* =========================================
     FORM AGENT OPTIONS
  ========================================= */

  const availableAgents =
    options.agents.filter((agent) => {

      if (
        String(agent.department_id) !==
        form.department_id
      ) {
        return false;
      }

      if (isSAP) {
        return (
          Boolean(form.sub_department_id) &&
          String(agent.sub_department_id) ===
            form.sub_department_id
        );
      }

      return !agent.sub_department_id;
    });


  /* =========================================
     FILTER MODULE OPTIONS
  ========================================= */

  const filterModules =
    options.sub_departments.filter(
      (item) =>
        departmentFilter === "all" ||
        String(item.department_id) ===
          departmentFilter
    );


  /* =========================================
     FILTER SERVICES
  ========================================= */

  const filteredServices = useMemo(() => {

    const query = search.trim().toLowerCase();

    return services.filter((service) => {

      const matchesSearch =
        !query ||
        [
          service.service_code,
          service.service_name,
          service.description,
          departmentMap[String(service.department_id)],
          moduleMap[String(service.sub_department_id)],
        ].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query)
        );

      const matchesDepartment =
        departmentFilter === "all" ||
        String(service.department_id) ===
          departmentFilter;

      const matchesModule =
        moduleFilter === "all" ||
        String(service.sub_department_id) ===
          moduleFilter;

      const matchesStatus =
        statusFilter === "all" ||
        (
          statusFilter === "active" &&
          service.is_active
        ) ||
        (
          statusFilter === "inactive" &&
          !service.is_active
        );

      return (
        matchesSearch &&
        matchesDepartment &&
        matchesModule &&
        matchesStatus
      );
    });

  }, [
    services,
    search,
    departmentFilter,
    moduleFilter,
    statusFilter,
    departmentMap,
    moduleMap,
  ]);


  /* =========================================
     PAGINATION
  ========================================= */

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredServices.length / PAGE_SIZE
    )
  );

  const currentPage = Math.min(
    page,
    totalPages
  );

  const startIndex =
    (currentPage - 1) * PAGE_SIZE;

  const visibleServices =
    filteredServices.slice(
      startIndex,
      startIndex + PAGE_SIZE
    );


  /* =========================================
     STATISTICS
  ========================================= */

  const statistics = [
    {
      label: "Total Services",
      value: summary?.total ?? "—",
    },
    {
      label: "Active Services",
      value: summary?.active ?? "—",
    },
    {
      label: "Inactive Services",
      value: summary?.inactive ?? "—",
    },
    {
      label: "Departments",
      value: summary?.departments ?? "—",
    },
  ];


  /* =========================================
     CREATE FORM
  ========================================= */

  function openCreateForm() {

    setEditingService(null);

    setForm({
      ...EMPTY_FORM,
    });

    setMessage("");

    setActionError("");

    setShowForm(true);
  }


  /* =========================================
     EDIT FORM
  ========================================= */

  function openEditForm(service) {

    setEditingService(service);

    setForm({
      service_name:
        service.service_name || "",

      department_id:
        String(service.department_id || ""),

      sub_department_id:
        String(service.sub_department_id || ""),

      description:
        service.description || "",

      default_priority:
        service.default_priority || "Medium",

      default_agent_id:
        String(service.default_agent_id || ""),

      is_active:
        Boolean(service.is_active),
    });

    setMessage("");

    setActionError("");

    setShowForm(true);
  }


  /* =========================================
     CLOSE FORM
  ========================================= */

  function closeForm() {

    if (saving) return;

    setShowForm(false);

    setEditingService(null);

    setForm({
      ...EMPTY_FORM,
    });

    setActionError("");
  }


  /* =========================================
     FORM CHANGE
  ========================================= */

  function handleChange(event) {

    const {
      name,
      value,
      type,
      checked,
    } = event.target;

    setForm((previous) => {

      const next = {
        ...previous,

        [name]:
          type === "checkbox"
            ? checked
            : value,
      };

      if (name === "department_id") {
        next.sub_department_id = "";
        next.default_agent_id = "";
      }

      if (name === "sub_department_id") {
        next.default_agent_id = "";
      }

      return next;
    });
  }


  /* =========================================
     CREATE / UPDATE SERVICE
  ========================================= */

  async function handleSubmit(event) {

    event.preventDefault();

    if (saving) return;

    setActionError("");

    setMessage("");

    if (!form.service_name.trim()) {
      setActionError(
        "Please enter a service name."
      );
      return;
    }

    if (!form.department_id) {
      setActionError(
        "Please select a department."
      );
      return;
    }

    if (
      isSAP &&
      !form.sub_department_id
    ) {
      setActionError(
        "Please select a SAP module."
      );
      return;
    }

    setSaving(true);

    try {

      const payload = toPayload(form);

      if (editingService) {

        await api.put(
          `${BASE_URL}/services/${editingService.id}`,
          payload
        );

        setMessage(
          "Service updated successfully."
        );

      } else {

        await api.post(
          `${BASE_URL}/services`,
          payload
        );

        setMessage(
          "Service created successfully."
        );
      }

      setShowForm(false);

      setEditingService(null);

      setForm({
        ...EMPTY_FORM,
      });

      setRefreshKey((value) => value + 1);

    } catch (error) {

      setActionError(
        getErrorMessage(error)
      );

    } finally {

      setSaving(false);
    }
  }


  /* =========================================
     ACTIVATE / DEACTIVATE SERVICE
  ========================================= */

  async function toggleServiceStatus(service) {

    if (busyId !== null || saving) return;

    if (
      service.is_active &&
      !window.confirm(
        `Deactivate "${service.service_name}"?`
      )
    ) {
      return;
    }

    setBusyId(service.id);

    setActionError("");

    setMessage("");

    try {

      if (service.is_active) {

        await api.delete(
          `${BASE_URL}/services/${service.id}`
        );

        setMessage(
          "Service deactivated successfully."
        );

      } else {

        await api.put(
          `${BASE_URL}/services/${service.id}`,
          toPayload({
            ...service,
            is_active: true,
          })
        );

        setMessage(
          "Service activated successfully."
        );
      }

      setRefreshKey((value) => value + 1);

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

    setModuleFilter("all");

    setStatusFilter("all");

    setPage(1);
  }


  /* =========================================
     RENDER
  ========================================= */

  return (
    <section className="sm-page sm-catalog">

      {/* HEADER */}

      <div className="sm-header">

        <div className="sm-heading">

          <div className="sm-icon">
            <BookOpen size={25} />
          </div>

          <div>

            <h1>Service Catalog</h1>

            <p>
              Manage department-wise services and SAP
              module services.
            </p>

          </div>

        </div>

        <div className="sm-header-actions">

          <button
            type="button"
            className="sm-secondary-button"
            disabled={loading || saving || busyId !== null}
            onClick={() =>
              setRefreshKey((value) => value + 1)
            }
          >
            <RefreshCw
              size={17}
              className={
                loading ? "sm-spin" : ""
              }
            />

            {loading
              ? "Refreshing..."
              : "Refresh"}
          </button>

          <button
            type="button"
            className="sm-primary-button"
            disabled={loading || saving || busyId !== null}
            onClick={openCreateForm}
          >
            <Plus size={18} />

            Create Service
          </button>

        </div>

      </div>


      {/* SUCCESS MESSAGE */}

      {message && (
        <div
          className="sm-message sm-message-success"
          role="status"
        >
          <CheckCircle2 size={18} />

          <span>{message}</span>

          <button
            type="button"
            className="sm-close-button"
            aria-label="Dismiss message"
            onClick={() => setMessage("")}
          >
            <X size={17} />
          </button>
        </div>
      )}


      {/* ERROR MESSAGE */}

      {(loadError || actionError) && (
        <div
          className="sm-message sm-message-error"
          role="alert"
        >
          <AlertCircle size={18} />

          <span>
            {actionError || loadError}
          </span>

          {loadError && (
            <button
              type="button"
              className="sm-secondary-button"
              disabled={loading}
              onClick={() =>
                setRefreshKey((value) => value + 1)
              }
            >
              Retry
            </button>
          )}
        </div>
      )}


      {/* SUMMARY CARDS */}

      <div className="sm-stats">

        {statistics.map((item) => (
          <div
            className="sm-stat-card"
            key={item.label}
          >

            <span>{item.label}</span>

            <h2>{item.value}</h2>

          </div>
        ))}

      </div>


      {/* CREATE / EDIT SERVICE FORM */}

      {showForm && (
        <div className="sm-panel sm-form-panel">

          <div className="sm-panel-header">

            <h3>
              {editingService
                ? "Edit Service"
                : "Create New Service"}
            </h3>

            <button
              type="button"
              className="sm-close-button"
              aria-label="Close form"
              disabled={saving}
              onClick={closeForm}
            >
              <X size={20} />
            </button>

          </div>

          <form
            className="sm-service-form"
            onSubmit={handleSubmit}
          >

            {editingService && (
              <div className="sm-edit-notice">
                Service name, department and module
                cannot be changed to preserve
                existing ticket references.
              </div>
            )}

            <div className="sm-form-grid">

              {/* SERVICE ID */}

              {editingService && (
                <label className="sm-field">

                  <span>Service ID</span>

                  <input
                    value={
                      editingService.service_code
                    }
                    readOnly
                  />

                </label>
              )}


              {/* SERVICE NAME */}

              <label className="sm-field">

                <span>Service Name *</span>

                <input
                  type="text"
                  name="service_name"
                  value={form.service_name}
                  onChange={handleChange}
                  placeholder="Enter service name"
                  maxLength={100}
                  required
                  readOnly={Boolean(editingService)}
                />

              </label>


              {/* DEPARTMENT */}

              <label className="sm-field">

                <span>Department *</span>

                <select
                  name="department_id"
                  value={form.department_id}
                  onChange={handleChange}
                  disabled={Boolean(editingService)}
                  required
                >

                  <option value="">
                    Select Department
                  </option>

                  {form.department_id &&
                    !selectedDepartment && (
                      <option
                        value={form.department_id}
                      >
                        Department #{form.department_id}
                        {" (Unavailable)"}
                      </option>
                    )}

                  {options.departments.map(
                    (department) => (
                      <option
                        key={department.id}
                        value={String(department.id)}
                      >
                        {department.name}
                      </option>
                    )
                  )}

                </select>

              </label>


              {/* SAP MODULE */}

              {(isSAP || form.sub_department_id) && (
                <label className="sm-field">

                  <span>SAP Module *</span>

                  <select
                    name="sub_department_id"
                    value={form.sub_department_id}
                    onChange={handleChange}
                    disabled={Boolean(editingService)}
                    required
                  >

                    <option value="">
                      Select SAP Module
                    </option>

                    {form.sub_department_id &&
                      !availableModules.some(
                        (item) =>
                          String(item.id) ===
                            form.sub_department_id
                      ) && (
                        <option
                          value={form.sub_department_id}
                        >
                          Module #{form.sub_department_id}
                          {" (Unavailable)"}
                        </option>
                      )}

                    {availableModules.map(
                      (module) => (
                        <option
                          key={module.id}
                          value={String(module.id)}
                        >
                          {module.name}
                        </option>
                      )
                    )}

                  </select>

                </label>
              )}


              {/* PRIORITY */}

              <label className="sm-field">

                <span>Default Priority *</span>

                <select
                  name="default_priority"
                  value={form.default_priority}
                  onChange={handleChange}
                  required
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

              </label>


              {/* DEFAULT AGENT */}

              <label className="sm-field">

                <span>Default Agent</span>

                <select
                  name="default_agent_id"
                  value={form.default_agent_id}
                  onChange={handleChange}
                  disabled={
                    !form.department_id ||
                    (
                      isSAP &&
                      !form.sub_department_id
                    )
                  }
                >

                  <option value="">
                    No Default Agent
                  </option>

                  {form.default_agent_id &&
                    !availableAgents.some(
                      (agent) =>
                        String(agent.id) ===
                          form.default_agent_id
                    ) && (
                      <option
                        value={form.default_agent_id}
                      >
                        Previously selected agent
                        {" (Unavailable)"}
                      </option>
                    )}

                  {availableAgents.map((agent) => (
                    <option
                      key={agent.id}
                      value={String(agent.id)}
                    >
                      {agent.full_name}
                    </option>
                  ))}

                </select>

              </label>


              {/* SERVICE STATUS */}

              <div className="sm-field">

                <span>Status</span>

                <label className="sm-checkbox-field">

                  <input
                    type="checkbox"
                    name="is_active"
                    checked={form.is_active}
                    onChange={handleChange}
                  />

                  Active Service

                </label>

              </div>


              {/* DESCRIPTION */}

              <label className="sm-field sm-field-full">

                <span>Description</span>

                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Enter service description"
                  rows={4}
                />

              </label>

            </div>


            {/* FORM BUTTONS */}

            <div className="sm-form-actions">

              <button
                type="button"
                className="sm-secondary-button"
                disabled={saving}
                onClick={closeForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="sm-primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingService
                    ? "Update Service"
                    : "Create Service"}
              </button>

            </div>

          </form>

        </div>
      )}


      {/* SERVICE TABLE PANEL */}

      <div className="sm-panel">

        <div className="sm-panel-header">

          <h3>All Services</h3>

          <span className="sm-record-count">
            {filteredServices.length} Services
          </span>

        </div>


        {/* SEARCH AND FILTERS */}

        <div className="sm-toolbar">

          <div className="sm-search">

            <Search size={18} />

            <input
              type="search"
              aria-label="Search services"
              placeholder="Search services..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />

          </div>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(event) => {
              setDepartmentFilter(
                event.target.value
              );
              setModuleFilter("all");
              setPage(1);
            }}
          >

            <option value="all">
              All Departments
            </option>

            {options.departments.map(
              (department) => (
                <option
                  key={department.id}
                  value={String(department.id)}
                >
                  {department.name}
                </option>
              )
            )}

          </select>

          <select
            aria-label="Filter by SAP module"
            value={moduleFilter}
            onChange={(event) => {
              setModuleFilter(event.target.value);
              setPage(1);
            }}
          >

            <option value="all">
              All Modules
            </option>

            {filterModules.map((module) => (
              <option
                key={module.id}
                value={String(module.id)}
              >
                {module.name}
              </option>
            ))}

          </select>

          <select
            aria-label="Filter by service status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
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
            className="sm-secondary-button"
            onClick={resetFilters}
          >
            <X size={16} />

            Reset
          </button>

        </div>


        {/* TABLE */}

        <div className="sm-table-wrapper">

          <table className="sm-table">

            <thead>
              <tr>
                <th>Service ID</th>
                <th>Service Name</th>
                <th>Department</th>
                <th>Sub-Department</th>
                <th>Priority</th>
                <th>Default Agent</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan={8}
                    className="sm-empty"
                  >
                    <RefreshCw
                      size={20}
                      className="sm-spin"
                    />

                    <p>Loading services...</p>
                  </td>
                </tr>

              ) : loadError ? (

                <tr>
                  <td
                    colSpan={8}
                    className="sm-empty"
                  >
                    Unable to load Service Catalog.
                    Please refresh or retry.
                  </td>
                </tr>

              ) : visibleServices.length === 0 ? (

                <tr>
                  <td
                    colSpan={8}
                    className="sm-empty"
                  >
                    {services.length === 0
                      ? "No services have been configured."
                      : "No services match the selected filters."}
                  </td>
                </tr>

              ) : (

                visibleServices.map((service) => (

                  <tr key={service.id}>

                    <td>
                      <span className="sm-service-code">
                        {service.service_code}
                      </span>
                    </td>

                    <td>
                      <span className="sm-service-name">
                        {service.service_name}
                      </span>
                    </td>

                    <td>
                      {
                        departmentMap[
                          String(service.department_id)
                        ]
                        ||
                        `Department #${service.department_id}`
                      }
                    </td>

                    <td>
                      {service.sub_department_id
                        ? (
                            moduleMap[
                              String(service.sub_department_id)
                            ]
                            ||
                            `Module #${service.sub_department_id}`
                          )
                        : "—"}
                    </td>

                    <td>
                      <span
                        className={
                          `sm-priority-badge sm-priority-${
                            String(
                              service.default_priority
                              || "medium"
                            ).toLowerCase()
                          }`
                        }
                      >
                        {service.default_priority}
                      </span>
                    </td>

                    <td>
                      {service.default_agent_id
                        ? (
                            agentMap[
                              String(service.default_agent_id)
                            ]
                            || "Unavailable Agent"
                          )
                        : "Unassigned"}
                    </td>

                    <td>
                      <span
                        className={
                          `sm-status-badge ${
                            service.is_active
                              ? "sm-status-active"
                              : "sm-status-inactive"
                          }`
                        }
                      >
                        {service.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td>

                      <div className="sm-row-actions">

                        <button
                          type="button"
                          className="sm-action-button sm-edit-action"
                          aria-label={
                            `Edit ${service.service_name}`
                          }
                          title="Edit Service"
                          disabled={
                            saving ||
                            busyId !== null
                          }
                          onClick={() =>
                            openEditForm(service)
                          }
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          className={
                            `sm-action-button ${
                              service.is_active
                                ? "sm-deactivate-action"
                                : "sm-activate-action"
                            }`
                          }
                          title={
                            service.is_active
                              ? "Deactivate Service"
                              : "Activate Service"
                          }
                          aria-label={
                            `${
                              service.is_active
                                ? "Deactivate"
                                : "Activate"
                            } ${service.service_name}`
                          }
                          disabled={
                            busyId !== null ||
                            saving
                          }
                          onClick={() =>
                            toggleServiceStatus(service)
                          }
                        >
                          {busyId === service.id
                            ? (
                              <RefreshCw
                                size={16}
                                className="sm-spin"
                              />
                            )
                            : <Power size={16} />}
                        </button>

                      </div>

                    </td>

                  </tr>
                ))

              )}

            </tbody>

          </table>

        </div>


        {/* PAGINATION */}

        {!loading &&
          !loadError &&
          filteredServices.length > 0 && (

            <div className="sm-pagination">

              <span>
                Showing {startIndex + 1}–
                {Math.min(
                  startIndex + PAGE_SIZE,
                  filteredServices.length
                )} of {filteredServices.length} services
              </span>

              <div className="sm-page-controls">

                <button
                  type="button"
                  className="sm-secondary-button"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setPage(currentPage - 1)
                  }
                >
                  <ChevronLeft size={16} />

                  Previous
                </button>

                <span>
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  className="sm-secondary-button"
                  disabled={
                    currentPage === totalPages
                  }
                  onClick={() =>
                    setPage(currentPage + 1)
                  }
                >
                  Next

                  <ChevronRight size={16} />
                </button>

              </div>

            </div>
        )}

      </div>

    </section>
  );
}