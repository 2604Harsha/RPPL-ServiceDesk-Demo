
import React, {
  useEffect,
  useState,
} from "react";

import api, { errorMessage } from "../api";

import useAdminData from "./useAdminData";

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
  role: "agent",
};

const EMPLOYEE_FIELDS = [
  ["employee_id", "Employee ID", "text"],
  ["full_name", "Employee Name", "text"],
  ["email", "Official Email", "email"],
  ["designation", "Designation", "text"],
];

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
     FORM CHANGES
  ======================================= */

  function change(event) {

    const { name, value } = event.target;

    setForm((current) => ({

      ...current,

      [name]: value,

      ...(
        name === "department_id" ||
        name === "role"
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

    if (saving) return;

    setFormError("");

    setFormMessage("");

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

      const { data } = await api.post(
        "/admin/users",
        payload
      );

      setFormMessage(
        data.message ||
          "Employee account created successfully."
      );

      setForm(INITIAL_FORM);

      setSubDepartments([]);

      refresh();

    } catch (error) {

      setFormError(
        errorMessage(error) ||
          "Unable to create employee account."
      );

    } finally {

      setSaving(false);

    }

  }

  /* =======================================
     RENDER
  ======================================= */

  return (

    <div className="admin-dashboard">

      {/* PAGE HEADING */}

      <div className="page-heading">

        <div>

          <h1>User Management</h1>

          <p>
            Create employee accounts,
            assign departments and configure
            service access.
          </p>

        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={refresh}
        >
          Refresh
        </button>

      </div>

      {/* CREATE EMPLOYEE ACCOUNT */}

      <form
        className="glass panel"
        onSubmit={createUser}
      >

        <h2>Create Employee Account</h2>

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
                  disabled={saving}
                  required
                />

              </div>

            )
          )}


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

            ? "Creating Account..."

            : "Create Account & Send Activation Email"}

        </button>

      </form>

      {/* EMPLOYEE ACCOUNTS */}

      <section className="glass panel">

        <div className="section-heading">

          <h2>Employee Accounts</h2>

          {users && (

            <small>

              {uniqueRecords(users).length} accounts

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

        {users?.length > 0 && (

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

                </tr>

              </thead>

              <tbody>

                {uniqueRecords(users).map(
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

                    </tr>

                  )
                )}

              </tbody>

            </table>

          </div>

        )}

      </section>

    </div>

  );

}
