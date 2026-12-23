import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";

import api, { errorMessage } from "../api";

import useAdminData from "./useAdminData";
import "../styles/index.css";
import "./UserManagement.css";

/* =========================================
   INITIAL FORM
========================================= */

const INITIAL_FORM = {
  employee_id: "",
  full_name: "",
  email: "",
  department_id: "",
  sub_department_id: "",
  designation: "",
  role: "employee",
  mobile_number: "",
  project_name: "",
  site_location: "",
  reporting_manager: "",
  employment_type: "",
};

const FIELD_LIMITS = { employee_id: 50, full_name: 150, email: 255, designation: 100 };

const EMPLOYEE_FIELDS = [
  ["employee_id", "Employee ID", "text"],
  ["full_name", "Employee Name", "text"],
  ["email", "Official Email", "email"],
  ["designation", "Designation", "text"],
];

const PROFILE_FIELDS = [
  ["mobile_number", "Mobile Number", "tel", 30],
  ["project_name", "Project Name", "text", 150],
  ["site_location", "Site Location", "text", 150],
  ["reporting_manager", "Reporting Manager", "text", 150],
  ["employment_type", "Employment Type", "text", 50],
];
const PAGE_SIZE = 20;
const EMPLOYMENT_TYPES = [
  "Permanent", "Contract", "Temporary", "Probation", "Trainee", "Intern", "Consultant",
];

function selectOptions(values, current) {
  return Array.from(new Set([...values, current].filter(
    (value) => typeof value === "string" && value.trim()
  )));
}

/* =========================================
   HELPERS
========================================= */

function normalize(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[-_()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isSAPDepartment(department) {
  if (!department) return false;

  return [
    department.code,
    department.name,
  ].some((value) => {
    const text = normalize(value);

    return (
      text === "SAP" ||
      text.startsWith("SAP ")
    );
  });
}

function getRoleLabel(role) {
  const labels = {
    admin: "Administrator",
    employee: "Employee",
    agent: "Support Agent",
    manager: "Department Manager",
    ho_admin: "Department Manager",
  };

  return labels[role] || role || "—";
}

function departmentName(user) {
  return typeof user.department === "string"
    ? user.department
    : user.department?.name || "—";
}

function subDepartmentName(user) {
  return user.sub_department_name ||
    (typeof user.sub_department === "string"
      ? user.sub_department
      : user.sub_department?.name) || "—";
}

function csvCell(value) {
  let text = String(value ?? "");
  // Escape spreadsheet formulas in exported employee data.
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function exportAccounts(records) {
  const header = [
    "Employee ID", "Name", "Official Email", "Designation",
    "Department", "Sub-Department", "Role", "Status",
    ...PROFILE_FIELDS.map(([, label]) => label), "Created",
  ];
  const rows = records.map((user) => [
    user.employee_id, user.full_name, user.email, user.designation,
    departmentName(user), subDepartmentName(user), getRoleLabel(user.role),
    user.is_active ? "Active" : "Pending Activation",
    ...PROFILE_FIELDS.map(([name]) => user[name]), user.created_at || "",
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "RPPL_Employee_Accounts.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isProtectedUser(user) {
  return String(user?.role || "").trim().toLowerCase() === "admin";
}

function uniqueRecords(records = []) {
  return Array.from(
    new Map(
      records.map((item) => [
        item.id,
        item,
      ])
    ).values()
  );
}

/* =========================================
   USER MANAGEMENT
========================================= */

export default function UserManagement() {

  const {
    departments,
    users,
    departmentError,
    userError,
    refresh,
  } = useAdminData();

  const [form, setForm] =
    useState(INITIAL_FORM);

  const [profileOptions, setProfileOptions] = useState({ project_names: [], site_locations: [] });
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [optionsVersion, setOptionsVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setOptionsLoading(true);
    setOptionsError("");
    api.get("/admin/employee-profile-options", { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setProfileOptions({
          project_names: Array.isArray(data?.project_names) ? data.project_names : [],
          site_locations: Array.isArray(data?.site_locations) ? data.site_locations : [],
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOptionsError("Unable to load project and site options. Click Refresh to retry.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setOptionsLoading(false);
      });
    return () => controller.abort();
  }, [optionsVersion]);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const allUsers = useMemo(() => uniqueRecords(users ?? []), [users]);
  const departmentOptions = useMemo(() => Array.from(new Set(
    allUsers.map(departmentName).filter((name) => name !== "—")
  )).sort(), [allUsers]);
  const moduleOptions = useMemo(() => Array.from(new Set(
    allUsers.filter((user) => !departmentFilter || departmentName(user) === departmentFilter)
      .map(subDepartmentName).filter((name) => name !== "—")
  )).sort(), [allUsers, departmentFilter]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allUsers.filter((user) => {
      const matchesSearch = !query || [
        user.employee_id, user.full_name, user.email, user.designation,
        departmentName(user), subDepartmentName(user), getRoleLabel(user.role),
        ...PROFILE_FIELDS.map(([name]) => user[name]),
      ].some((value) => String(value ?? "").toLowerCase().includes(query));
      return matchesSearch
        && (!departmentFilter || departmentName(user) === departmentFilter)
        && (!moduleFilter || subDepartmentName(user) === moduleFilter)
        && (!roleFilter || (user.role === "ho_admin" ? "manager" : user.role) === roleFilter)
        && (!statusFilter || (user.is_active ? "active" : "pending") === statusFilter);
    });
  }, [allUsers, search, departmentFilter, moduleFilter, roleFilter, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, departmentFilter, moduleFilter, roleFilter, statusFilter]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function resetFilters() {
    setSearch("");
    setDepartmentFilter("");
    setModuleFilter("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  }

  const [editingUserId, setEditingUserId] = useState(null);
  const [action, setAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [viewDetails, setViewDetails] = useState(null);
  const dialogRef = useRef(null);
  const formRef = useRef(null);
  const editMode = editingUserId !== null;
  const actionMode = action?.mode;
  const actionUserId = action?.user?.id;

  const [saving, setSaving] =
    useState(false);

  const [formMessage, setFormMessage] =
    useState("");

  const [formError, setFormError] =
    useState("");

  const [subDepartments, setSubDepartments] =
    useState([]);

  const [
    subDepartmentLoading,
    setSubDepartmentLoading,
  ] = useState(false);

  const [
    subDepartmentError,
    setSubDepartmentError,
  ] = useState("");

  /* =======================================
     ACTIVE DEPARTMENTS
  ======================================= */

  const activeDepartments = uniqueRecords(
    departments ?? []
  ).filter(
    (department) => department.is_active
  );

  const selectedDepartment =
    activeDepartments.find(
      (department) =>
        String(department.id) ===
        String(form.department_id)
    );

  const isSAP = isSAPDepartment(
    selectedDepartment
  );

  const requiresSubDepartment =
    isSAP && ["employee", "agent"].includes(form.role);

  const showSubDepartment = requiresSubDepartment;

  /* =======================================
     LOAD SAP SUB-DEPARTMENTS
  ======================================= */

  useEffect(() => {

    let cancelled = false;

    setSubDepartments([]);

    setSubDepartmentError("");

    setSubDepartmentLoading(false);

    if (
      !form.department_id ||
      !showSubDepartment
    ) {
      return;
    }

    async function loadSubDepartments() {

      setSubDepartmentLoading(true);

      try {

        const { data } = await api.get(
          "/admin/sub-departments",
          {
            params: {
              department_id:
                form.department_id,
            },
          }
        );

        const records = Array.isArray(data)
          ? data
          : data.sub_departments ||
            data.items ||
            [];

        const filtered = uniqueRecords(
          records
        ).filter(
          (item) =>
            String(item.department_id) ===
              String(form.department_id) &&
            item.is_active !== false
        );

        if (!cancelled) {

          setSubDepartments(filtered);

        }

      } catch (error) {

        if (!cancelled) {

          setSubDepartmentError(
            errorMessage(error) ||
              "Unable to load SAP sub-departments."
          );

        }

      } finally {

        if (!cancelled) {

          setSubDepartmentLoading(false);

        }

      }

    }

    loadSubDepartments();

    return () => {

      cancelled = true;

    };

  }, [
    form.department_id,
    showSubDepartment,
  ]);

  /* =======================================
     USER ACTIONS
  ======================================= */

  useEffect(() => {
    if (!actionMode || actionUserId == null) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [actionMode, actionUserId]);

  useEffect(() => {
    if (actionMode !== "view" || actionUserId == null) return;
    const controller = new AbortController();

    setViewDetails(null);
    setActionLoading(true);
    setActionError("");

    api.get(`/admin/users/${actionUserId}`, {
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (!controller.signal.aborted) setViewDetails(data);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setActionError(errorMessage(error) || "Unable to load employee details.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setActionLoading(false);
      });

    return () => controller.abort();
  }, [actionMode, actionUserId]);

  function openAction(mode, user) {
    if (saving || (mode === "delete" && isProtectedUser(user))) return;
    setActionError("");
    setViewDetails(null);
    setActionLoading(false);
    setAction({ mode, user });
  }

  function closeAction() {
    if (actionMode === "delete" && actionLoading) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    setAction(null);
    setActionError("");
    setViewDetails(null);
    setActionLoading(false);
  }

  function editUser(user) {
    if (saving || isProtectedUser(user)) return;
    setEditingUserId(user.id);
    setForm({
      employee_id: user.employee_id || "",
      full_name: user.full_name || "",
      email: user.email || "",
      department_id: String(user.department_id ?? user.department?.id ?? ""),
      sub_department_id: String(user.sub_department_id ?? user.sub_department?.id ?? ""),
      designation: user.designation || "",
      role: user.role === "ho_admin" ? "manager" : user.role || "employee",
      ...Object.fromEntries(PROFILE_FIELDS.map(([name]) => [name, user[name] ?? ""])),
    });
    setFormError("");
    setFormMessage("");
    closeAction();

    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    formRef.current?.querySelector("input")?.focus({ preventScroll: true });
  }

  function cancelUpdate() {
    if (saving) return;
    setEditingUserId(null);
    setForm({ ...INITIAL_FORM });
    setFormMessage("");
    setFormError("");
  }

  async function refreshAfterAction() {
    setOptionsVersion((value) => value + 1);
    try {
      await refresh();
    } catch {
      setFormError("Changes saved. Employee list could not be refreshed. Click Refresh.");
    }
  }

  async function deleteUser() {
    if (actionMode !== "delete" || !action?.user || actionLoading || saving) return;
    const user = action.user;
    if (isProtectedUser(user)) return;

    setActionLoading(true);
    setActionError("");

    try {
      const { data } = await api.delete(`/admin/users/${user.id}`);
      if (editingUserId === user.id) {
        setEditingUserId(null);
        setForm({ ...INITIAL_FORM });
      }

      setAction(null);
      setFormError("");
      setFormMessage(data?.message || "Employee account deleted successfully.");
      await refreshAfterAction();
    } catch (error) {
      setActionError(errorMessage(error) || "Unable to delete employee account.");
    } finally {
      setActionLoading(false);
    }
  }

  const displayedUser = viewDetails || action?.user;

  /* =======================================
     FORM CHANGES
  ======================================= */

  function change(event) {

    const { name, value } = event.target;

    setForm((current) => ({

      ...current,

      [name]: value,

      ...(
        name === "department_id" ||
        (name === "role" && value === "manager")
          ? { sub_department_id: "" }
          : {}
      ),

    }));

    setFormError("");

    setFormMessage("");

  }

  /* =======================================
     CREATE ACCOUNT
  ======================================= */

  async function createUser(event) {

    event.preventDefault();

    if (saving || actionLoading) return;

    setFormError("");

    setFormMessage("");

    if (EMPLOYEE_FIELDS.some(([name]) => !String(form[name] || "").trim())) {
      setFormError("Please complete all employee details.");
      return;
    }

    if (!selectedDepartment) {

      setFormError(
        "Please select an active department."
      );

      return;

    }

    if (
      requiresSubDepartment &&
      !form.sub_department_id
    ) {

      setFormError(
        "Please select a SAP module."
      );

      return;

    }

    if (
      showSubDepartment &&
      form.sub_department_id &&
      !subDepartments.some(
        (item) =>
          String(item.id) ===
          String(form.sub_department_id)
      )
    ) {

      setFormError(
        "Please select a valid SAP sub-department."
      );

      return;

    }

    if (form.mobile_number.trim() && !/^[+\d().\s-]{7,30}$/.test(form.mobile_number.trim())) {
      setFormError("Enter a valid mobile number, including country code if needed.");
      return;
    }

    setSaving(true);

    try {

      const payload = {

        employee_id:
          form.employee_id.trim(),

        full_name:
          form.full_name.trim(),

        email:
          form.email.trim().toLowerCase(),

        designation:
          form.designation.trim(),

        role: form.role,
        ...Object.fromEntries(PROFILE_FIELDS.map(([name]) => [
          name, String(form[name] ?? "").trim() || null,
        ])),

        department_id: Number(
          form.department_id
        ),

        sub_department_id:
          showSubDepartment &&
          form.sub_department_id
            ? Number(
                form.sub_department_id
              )
            : null,

      };

      const { data } = editMode
        ? await api.put(`/admin/users/${editingUserId}`, payload)
        : await api.post("/admin/users", payload);

      setFormMessage(
        data?.message ||
          (editMode
            ? "Employee account updated successfully."
            : "Employee account created successfully.")
      );

      setEditingUserId(null);
      setForm({ ...INITIAL_FORM });

      // Do not clear options manually; the department effect handles that.
      await refreshAfterAction();

    } catch (error) {

      setFormError(
        errorMessage(error) ||
          (editMode ? "Unable to update employee account." : "Unable to create employee account.")
      );

    } finally {

      setSaving(false);

    }

  }

  /* =======================================
     RENDER
  ======================================= */

  return (

    <div className="admin-dashboard um-user-management">

      {/* PAGE HEADING */}

      <div className="page-heading">

        <div>

          <h1>User Management</h1>

          <p>
            Manage employee accounts, assign departments
            and configure service access.
          </p>

        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => { setOptionsVersion((value) => value + 1); refresh(); }}
          disabled={saving || actionLoading}
        >
          Refresh
        </button>

      </div>

      {/* CREATE EMPLOYEE ACCOUNT */}

      <form
        className="glass panel um-account-form"
        ref={formRef}
        onSubmit={createUser}
      >

        <h2>{editMode ? "Update Employee Account" : "Create Employee Account"}</h2>

        {editMode && (
          <div className="um-edit-notice" role="status">
            Editing {form.full_name || "employee"} ({form.employee_id}).
            Changing the official email requires account reactivation.
          </div>
        )}

        {departmentError && (

          <p className="error" role="alert">

            {departmentError}

          </p>

        )}

        {formMessage && (

          <p className="notice" role="status">

            {formMessage}

          </p>

        )}

        {formError && (

          <p className="error" role="alert">

            {formError}

          </p>

        )}

        <div className="form-grid">

          {/* EMPLOYEE INFORMATION */}

          {EMPLOYEE_FIELDS.map(
            ([name, label, type]) => (

              <div key={name}>

                <label
                  htmlFor={`admin-${name}`}
                >

                  {label}

                </label>

                <input
                  id={`admin-${name}`}
                  name={name}
                  type={type}
                  value={form[name]}
                  onChange={change}
                  placeholder={`Enter ${label}`}
                  maxLength={FIELD_LIMITS[name]}
                  disabled={saving || actionLoading}
                  required
                />

              </div>

            )
          )}


          {PROFILE_FIELDS.map(([name, label, type, limit]) => {
            const isProject = name === "project_name";
            const isSite = name === "site_location";
            const isEmployment = name === "employment_type";
            const isDropdown = isProject || isSite || isEmployment;
            const options = isProject
              ? selectOptions(profileOptions.project_names, form[name])
              : isSite
                ? selectOptions(profileOptions.site_locations, form[name])
                : isEmployment
                  ? selectOptions(EMPLOYMENT_TYPES, form[name])
                  : [];
            return (
              <div key={name}>
                <label htmlFor={`admin-${name}`}>{label} <small>(Optional)</small></label>
                {isDropdown ? (
                  <>
                    <select
                      id={`admin-${name}`}
                      name={name}
                      value={form[name]}
                      onChange={change}
                      disabled={saving || actionLoading || ((isProject || isSite) && optionsLoading)}
                    >
                      <option value="">
                        {(isSite || isProject) && optionsLoading ? "Loading options..." : `Select ${label}`}
                      </option>
                      {options.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                    {(isProject || isSite) && !optionsLoading && !optionsError && !options.length && (
                      <small>No sites found. Add an active site in Organization Management.</small>
                    )}
                    {(isProject || isSite) && optionsError && <small role="alert">{optionsError}</small>}
                  </>
                ) : (
                  <input
                    id={`admin-${name}`}
                    name={name}
                    type={type}
                    value={form[name]}
                    onChange={change}
                    maxLength={limit}
                    placeholder={`Enter ${label}`}
                    disabled={saving || actionLoading}
                  />
                )}
              </div>
            );
          })}

          {/* DEPARTMENT */}

          <div>

            <label htmlFor="admin-department">

              Department

            </label>

            <select
              id="admin-department"
              name="department_id"
              value={form.department_id}
              onChange={change}
              disabled={saving}
              required
            >

              <option value="">

                Select Department

              </option>

              {activeDepartments.map(
                (department) => (

                  <option
                    key={department.id}
                    value={department.id}
                  >

                    {department.name}

                  </option>

                )
              )}

            </select>

            {departments &&
              activeDepartments.length === 0 && (

                <small>

                  An active department is
                  required to create an account.

                </small>

              )}

          </div>

          {/* SAP SUB-DEPARTMENT */}

          {showSubDepartment && (

            <div className="sap-sub-department">

              <label htmlFor="admin-sub-department">

                SAP Sub-Department

                {requiresSubDepartment && (

                  <span className="required-mark">

                    {" "}*

                  </span>

                )}

              </label>

              <select
                id="admin-sub-department"
                name="sub_department_id"
                value={form.sub_department_id}
                onChange={change}
                disabled={
                  saving ||
                  subDepartmentLoading ||
                  Boolean(subDepartmentError) ||
                  subDepartments.length === 0
                }
                required={requiresSubDepartment}
              >

                <option value="">

                  {subDepartmentLoading
                    ? "Loading SAP Modules..."
                    : "Select SAP Module"}

                </option>

                {subDepartments.map(
                  (subDepartment) => (

                    <option
                      key={subDepartment.id}
                      value={subDepartment.id}
                    >

                      {subDepartment.name}

                    </option>

                  )
                )}

              </select>

              {subDepartmentError && (

                <small
                  className="error"
                  role="alert"
                >

                  {subDepartmentError}

                </small>

              )}

              {!subDepartmentLoading &&
                !subDepartmentError &&
                subDepartments.length === 0 && (

                  <small className="error">

                    No active SAP modules found.
                    Create modules in Organization
                    Management.

                  </small>

                )}

              <small className="sap-field-hint">

                {requiresSubDepartment
                  ? "Employee or agent access is restricted to this SAP module."
                  : "Select the assigned SAP module."}

              </small>

            </div>

          )}
          {/* ROLE */}

          <div>

            <label htmlFor="admin-role">

              Role

            </label>

            <select
              id="admin-role"
              name="role"
              value={form.role}
              onChange={change}
              disabled={saving}
              required
            >

              <option value="employee">

                Employee

              </option>

              <option value="agent">

                Support Agent

              </option>

              <option value="manager">

                Department Manager

              </option>

            </select>

          </div>

        </div>

        

        {/* ACCESS INFORMATION */}

        {selectedDepartment && (

          <div className="sap-account-info">

            <strong>

              Service Access Configuration

            </strong>

            <p>

              {form.role === "employee"

                ? isSAP
                  ? "Employees can raise and view their own tickets and access only their assigned SAP module."
                  : "Employees can raise and view their own tickets."

                : form.role === "manager"

                ? `Manager can manage all services in ${selectedDepartment.name}.`

                : isSAP

                ? "Agent can access only the assigned SAP module services."

                : `Agent can access all configured ${selectedDepartment.name} services, subject to ticket assignment permissions.`}

            </p>

          </div>

        )}

        {/* CREATE BUTTON */}

        <button
          type="submit"
          className="primary-button"
          disabled={
            saving ||
            actionLoading ||
            activeDepartments.length === 0 ||
            (
              requiresSubDepartment &&
              (
                subDepartmentLoading ||
                Boolean(subDepartmentError) ||
                !form.sub_department_id ||
                subDepartments.length === 0
              )
            )
          }
        >

          {saving
            ? editMode ? "Updating Account..." : "Creating Account..."
            : editMode ? "Save Changes" : "Create Account & Send Activation Email"}
        </button>

        {editMode && (
          <button
            type="button"
            className="secondary-button um-cancel-update"
            onClick={cancelUpdate}
            disabled={saving || actionLoading}
          >
            Cancel Update
          </button>
        )}

      </form>

      {/* EMPLOYEE ACCOUNTS */}

      <section className="glass panel">

        <div className="section-heading">

          <h2>Employee Accounts</h2>

          {users && (

            <small>

              {filteredUsers.length} of {allUsers.length} accounts

            </small>

          )}

        </div>

        {userError && (

          <p className="error" role="alert">

            {userError}

          </p>

        )}

        {users === null && !userError && (

          <p role="status">

            Loading employee accounts...

          </p>

        )}

        {users?.length === 0 && (

          <p>No employee accounts found.</p>

        )}

        {allUsers.length > 0 && (
          <div className="um-filter-bar">
            <input aria-label="Search employees" placeholder="Search employee ID, name, email..."
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Filter by department" value={departmentFilter}
              onChange={(e) => { setDepartmentFilter(e.target.value); setModuleFilter(""); }}>
              <option value="">All Departments</option>
              {departmentOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <select aria-label="Filter by SAP module" value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}>
              <option value="">All Sub-Departments</option>
              {moduleOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">All Roles</option>
              {["employee", "agent", "manager", "admin"].map((role) => <option key={role} value={role}>{getRoleLabel(role)}</option>)}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="pending">Pending Activation</option>
            </select>
            <button type="button" className="secondary-button" onClick={resetFilters}>Clear Filters</button>
            <button type="button" className="secondary-button um-export" onClick={() => exportAccounts(filteredUsers)}
              disabled={!filteredUsers.length || saving || actionLoading}>Export CSV (Excel)</button>
          </div>
        )}

        {allUsers.length > 0 && filteredUsers.length === 0 && (
          <p role="status">No employee accounts match your filters.</p>
        )}

        {pageUsers.length > 0 && (

          <div className="table-wrapper">

            <table>

              <thead>

                <tr>

                  <th>Employee ID</th>

                  <th>Name</th>

                  <th>Email</th>

                  <th>Department</th>

                  <th>Sub-Department</th>

                  <th>Role</th>

                  <th>Status</th>
                  <th className="um-actions-heading">Actions</th>

                </tr>

              </thead>

              <tbody>

                {pageUsers.map(
                  (user) => (

                    <tr key={user.id}>

                      <td>{user.employee_id}</td>

                      <td>{user.full_name}</td>

                      <td>{user.email}</td>

                      <td>

                        {typeof user.department === "string"

                          ? user.department

                          : user.department?.name ||
                            "—"}

                      </td>

                      <td>

                        {user.sub_department_name ||

                          (
                            typeof user.sub_department === "string"

                              ? user.sub_department

                              : user.sub_department?.name
                          ) ||

                          "—"}

                      </td>

                      <td>

                        {getRoleLabel(user.role)}

                      </td>

                      <td>

                        <span
                          className={
                            user.is_active
                              ? "um-status um-status-active"
                              : "um-status um-status-pending"
                          }
                        >

                          {user.is_active

                            ? "Active"

                            : "Pending Activation"}

                        </span>

                      </td>

                      <td>
                        <div className="um-user-actions">
                          <button
                            type="button"
                            className="um-action-btn um-view-btn"
                            onClick={() => openAction("view", user)}
                            disabled={saving || actionLoading}
                            aria-label={`View ${user.full_name}`}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="um-action-btn um-edit-btn"
                            onClick={() => editUser(user)}
                            disabled={saving || actionLoading || isProtectedUser(user)}
                            aria-label={`Update ${user.full_name}`}
                            title={isProtectedUser(user) ? "Administrator account protected" : "Update employee"}
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            className="um-action-btn um-delete-btn"
                            onClick={() => openAction("delete", user)}
                            disabled={saving || actionLoading || isProtectedUser(user)}
                            aria-label={`Delete ${user.full_name}`}
                            title={isProtectedUser(user) ? "Administrator account protected" : "Delete employee"}
                          >
                            Delete
                          </button>
                        </div>
                      </td>

                    </tr>

                  )
                )}

              </tbody>

            </table>

          </div>

        )}

        {filteredUsers.length > 0 && (
          <div className="um-pagination" aria-label="Employee account pages">
            <span>Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredUsers.length)} of {filteredUsers.length}</span>
            <div>
              <button type="button" className="secondary-button" disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}>Previous</button>
              <span>Page {currentPage} of {totalPages}</span>
              <button type="button" className="secondary-button" disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}>Next</button>
            </div>
          </div>
        )}

      </section>

      {action && displayedUser && (
        <dialog
          ref={dialogRef}
          className="um-action-dialog"
          aria-labelledby="um-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            closeAction();
          }}
        >
          <div className="um-dialog-header">
            <div>
              <h2 id="um-dialog-title">
                {actionMode === "view" ? "Employee Details" : "Permanently Delete Employee"}
              </h2>
              <p>{displayedUser.employee_id}</p>
            </div>
            <button
              type="button"
              className="um-dialog-close"
              onClick={closeAction}
              disabled={actionMode === "delete" && actionLoading}
              aria-label="Close dialog"
              autoFocus={actionMode === "view"}
            >
              ×
            </button>
          </div>

          {actionMode === "view" ? (
            <>
              <div className="um-profile">
                <div className="um-avatar">
                  {displayedUser.full_name?.charAt(0).toUpperCase() || "U"}
                </div>
                <div>
                  <h3>{displayedUser.full_name}</h3>
                  <p>{getRoleLabel(displayedUser.role)}</p>
                  <span className={displayedUser.is_active ? "um-status um-status-active" : "um-status um-status-pending"}>
                    {displayedUser.is_active ? "Active" : "Pending Activation"}
                  </span>
                </div>
              </div>

              {actionLoading && <p className="um-dialog-message" role="status">Loading latest employee details...</p>}

              <dl className="um-details-grid">
                {[
                  ["Employee ID", displayedUser.employee_id],
                  ["Employee Name", displayedUser.full_name],
                  ["Official Email", displayedUser.email],
                  ["Designation", displayedUser.designation],
                  ...PROFILE_FIELDS.map(([name, label]) => [label, displayedUser[name]]),
                  ["Department", departmentName(displayedUser)],
                  ["SAP Module", subDepartmentName(displayedUser)],
                  ["Role", getRoleLabel(displayedUser.role)],
                  ["Created", displayedUser.created_at
                    ? new Date(displayedUser.created_at).toLocaleString()
                    : "—"],
                ].map(([label, value]) => (
                  <div key={label} className="um-detail-item">
                    <dt>{label}</dt>
                    <dd>{value || "—"}</dd>
                  </div>
                ))}
              </dl>

              {actionError && <p className="um-dialog-error" role="alert">{actionError}</p>}

              <div className="um-dialog-footer">
                <button type="button" className="um-dialog-secondary" onClick={closeAction}>Close</button>
                {!isProtectedUser(displayedUser) && (
                  <button
                    type="button"
                    className="um-dialog-primary"
                    onClick={() => editUser(displayedUser)}
                    disabled={actionLoading || Boolean(actionError)}
                  >
                    Update Employee
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="um-delete-content">
                <h3>Delete {displayedUser.full_name}?</h3>
                <p>{displayedUser.employee_id} · {displayedUser.email}</p>
                <div className="um-delete-warning">
                  This permanently deletes the employee account and cannot be undone.
                  Existing tickets, history and attachments are kept. Assigned tickets
                  become unassigned and default service assignments are cleared.
                  Account credentials, personal notifications and escalation deliveries
                  are removed. Any authored knowledge articles or announcements
                  are transferred to the administrator. Optional account links in other modules
                  are cleared. Required links may need reassignment first.
                </div>
              </div>
              {actionError && <p className="um-dialog-error" role="alert">{actionError}</p>}
              <div className="um-dialog-footer">
                <button
                  type="button"
                  className="um-dialog-secondary"
                  onClick={closeAction}
                  disabled={actionLoading}
                  autoFocus
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="um-dialog-danger"
                  onClick={deleteUser}
                  disabled={actionLoading}
                >
                  {actionLoading ? "Deleting..." : "Permanently Delete"}
                </button>
              </div>
            </>
          )}
        </dialog>
      )}

    </div>

  );

}
