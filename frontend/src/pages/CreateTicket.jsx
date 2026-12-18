import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import api, { errorMessage } from "../api";

/* =========================================
   NORMALIZE DEPARTMENT
========================================= */

function normalizeDepartment(value) {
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
    ].includes(normalizeDepartment(value))
  );
}

/* =========================================
   CREATE TICKET
========================================= */

export default function CreateTicket({ user }) {
  const navigate = useNavigate();

  const [departments, setDepartments] =
    useState(null);

  const [departmentId, setDepartmentId] =
    useState("");

  const [subDepartmentId, setSubDepartmentId] =
    useState("");

  const [category, setCategory] =
    useState("");

  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);

  const [attempt, setAttempt] = useState(0);

  const busy = useRef(false);

  /* =======================================
     USER ROLE
  ======================================= */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isAdmin = role === "admin";

  const isEmployee = role === "employee";

  const isAgent = role === "agent";

  const isManager = [
    "manager",
    "ho_admin",
  ].includes(role);

  /* =======================================
     SELECTED DEPARTMENT
  ======================================= */

  const selected = departments?.find(
    (item) =>
      String(item.id) === departmentId
  );

  const isSAP = isSAPDepartment(selected);

  /* =======================================
     SAP SUB-DEPARTMENTS
  ======================================= */

  const subDepartments =
    isSAP &&
      Array.isArray(selected?.sub_departments)
      ? selected.sub_departments
      : [];

  const selectedSubDepartment =
    subDepartments.find(
      (item) =>
        String(item.id) === subDepartmentId
    );

  /* =======================================
     DEPARTMENT / SAP MODULE CATEGORIES
  ======================================= */

  const categories = Array.from(
    new Set(
      (
        isSAP
          ? selectedSubDepartment?.categories || []
          : selected?.categories || []
      ).filter(
        (item) =>
          String(item).trim() &&
          String(item).trim().toLowerCase() !==
          "unclassified"
      )
    )
  );

  /* =======================================
     LOAD ROLE-BASED DEPARTMENTS
  ======================================= */

  useEffect(() => {
    const controller = new AbortController();

    setError("");
    setDepartments(null);
    setDepartmentId("");
    setSubDepartmentId("");
    setCategory("");

    async function loadDepartments() {
      try {
        const { data } = await api.get(
          "/ticket-options",
          {
            signal: controller.signal,
          }
        );
        if (controller.signal.aborted) {
          return;
        }

        const items = Array.isArray(data)
          ? data
          : [];

        const uniqueDepartments = Array.from(
          new Map(
            items.map((item) => [
              item.id,
              item,
            ])
          ).values()
        );

        // Keep the server-authorized options and narrow SAP access
        // further for employees and agents using their assigned IDs.
        const authorizedDepartments = uniqueDepartments.flatMap((department) => {
          if (!isSAPDepartment(department) || !["employee", "agent"].includes(role)) {
            return [department];
          }
          if (!user?.sub_department_id || !user?.department_id ||
              String(department.id) !== String(user.department_id)) {
            return [];
          }
          const modules = (Array.isArray(department.sub_departments)
            ? department.sub_departments : []).filter((module) =>
              String(module.id) === String(user.sub_department_id)
            );
          return modules.length ? [{ ...department, sub_departments: modules }] : [];
        });

        setDepartments(authorizedDepartments);

        /* Automatically select when only
           one department is authorized. */

        if (authorizedDepartments.length === 1) {
          const department =
            authorizedDepartments[0];

          setDepartmentId(
            String(department.id)
          );

          if (isSAPDepartment(department)) {
            const modules =
              department.sub_departments || [];

            if (modules.length === 1) {
              setSubDepartmentId(
                String(modules[0].id)
              );
            }
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(errorMessage(err));
        }
      }
    }

    loadDepartments();

    return () => controller.abort();
  }, [
    attempt,
    user?.id,
    user?.role,
    user?.department_id,
    user?.sub_department_id,
  ]);

  /* =======================================
     DEPARTMENT CHANGE
  ======================================= */

  function handleDepartmentChange(event) {
    const value = event.target.value;

    setDepartmentId(value);
    setSubDepartmentId("");
    setCategory("");
    setError("");

    const department = departments?.find(
      (item) => String(item.id) === value
    );

    if (isSAPDepartment(department)) {
      const modules =
        department?.sub_departments || [];

      if (modules.length === 1) {
        setSubDepartmentId(
          String(modules[0].id)
        );
      }
    }
  }

  /* =======================================
     SUB-DEPARTMENT CHANGE
  ======================================= */

  function handleSubDepartmentChange(event) {
    setSubDepartmentId(event.target.value);
    setCategory("");
    setError("");
  }

  /* =======================================
     FORM VALIDATION
  ======================================= */

  const canSubmit =
    Boolean(selected) &&
    (!isSAP || Boolean(selectedSubDepartment)) &&
    Boolean(category) &&
    categories.includes(category) &&
    !saving;

  /* =======================================
     CREATE TICKET
  ======================================= */

  async function submit(event) {
    event.preventDefault();

    if (busy.current) return;

    const form = event.currentTarget;

    const values = Object.fromEntries(
      new FormData(form)
    );

    if (!selected) {
      setError(
        "Please select a support department."
      );

      return;
    }

    if (isSAP && !selectedSubDepartment) {
      setError(
        "Please select a SAP sub-department."
      );

      return;
    }

    if (!category || !categories.includes(category)) {
      setError(
        "Please select a valid category."
      );

      return;
    }

    const subject = String(
      values.subject || ""
    ).trim();

    const description = String(
      values.description || ""
    ).trim();

    if (!subject || !description) {
      setError(
        "Enter a subject and description."
      );

      return;
    }

    busy.current = true;

    setSaving(true);
    setError("");

    try {
      const payload = {
        subject,
        description,

        category,

        impact: values.impact,

        urgency: values.urgency,

        department_id: Number(departmentId),

        sub_department_id: isSAP
          ? Number(subDepartmentId)
          : null,
      };

      await api.post("/tickets", payload);

      navigate(
        isEmployee
          ? "/employee/tickets"
          : "/tickets",
        {
          replace: true,
          state: {
            ticketCreated: true,
          },
        }
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  /* =======================================
     RENDER
  ======================================= */

  return (
    <section className="glass panel create-ticket-panel">

      {/* PAGE HEADING */}

      <div className="create-ticket-heading">

        <div>

          <h1>Create Ticket</h1>

          <p>
            Submit a support request to the
            appropriate department.
          </p>

        </div>

      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {/* LOADING DEPARTMENTS */}

      {!departments && (
        error ? (
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              setAttempt(
                (previous) => previous + 1
              )
            }
          >
            Retry loading departments
          </button>
        ) : (
          <p role="status">
            Loading departments...
          </p>
        )
      )}

      {/* NO DEPARTMENTS */}

      {departments?.length === 0 && (
        <p>
          No authorized support departments
          are available. Contact your
          administrator.
        </p>
      )}

      {/* CREATE TICKET FORM */}

      {departments?.length > 0 && (

        <form
          className="create-ticket-form"
          onSubmit={submit}
        >

          <div className="create-ticket-grid">

            {/* SUPPORT DEPARTMENT */}

            <label className="create-ticket-field">

              <span>Support Department *</span>

              <select
                name="department_id"
                value={departmentId}
                onChange={handleDepartmentChange}
                disabled={
                  saving ||
                  departments.length === 1 ||
                  isAgent ||
                  isManager
                }
                required
              >

                <option value="">
                  Select department
                </option>

                {departments.map((department) => (

                  <option
                    key={department.id}
                    value={department.id}
                  >
                    {department.name}
                  </option>

                ))}

              </select>

            </label>

            {/* SAP SUB-DEPARTMENT */}

            {isSAP && (

              <label className="create-ticket-field">

                <span>Sub-Department *</span>

                <select
                  name="sub_department_id"
                  value={subDepartmentId}
                  onChange={
                    handleSubDepartmentChange
                  }
                  disabled={
                    saving ||
                    subDepartments.length <= 1 ||
                    isAgent || isEmployee
                  }
                  required
                >

                  <option value="">
                    Select SAP module
                  </option>

                  {subDepartments.map((item) => (

                    <option
                      key={item.id}
                      value={item.id}
                    >
                      {item.name}
                    </option>

                  ))}

                </select>

                {subDepartments.length === 0 && (
                  <small className="error">
                    No authorized SAP modules
                    are available.
                  </small>
                )}

              </label>

            )}

            {/* CATEGORY */}

            <label className="create-ticket-field">

              <span>Category *</span>

              <select
                name="category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value)
                }
                required
                disabled={
                  saving ||
                  !selected ||
                  (isSAP && !subDepartmentId) ||
                  categories.length === 0
                }
              >

                <option value="">
                  {isSAP && !subDepartmentId
                    ? "Select SAP module first"
                    : "Select category"}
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

            </label>

            {/* IMPACT */}

            <label className="create-ticket-field">

              <span>Impact</span>

              <select
                name="impact"
                defaultValue="Medium"
                disabled={saving}
              >

                {["Low", "Medium", "High"].map(
                  (level) => (

                    <option
                      key={level}
                      value={level}
                    >
                      {level}
                    </option>

                  )
                )}

              </select>

            </label>

            {/* URGENCY */}

            <label className="create-ticket-field">

              <span>Urgency</span>

              <select
                name="urgency"
                defaultValue="Medium"
                disabled={saving}
              >

                {["Low", "Medium", "High"].map(
                  (level) => (

                    <option
                      key={level}
                      value={level}
                    >
                      {level}
                    </option>

                  )
                )}

              </select>

            </label>

            {/* SUBJECT */}

            <label className="create-ticket-field full-width">

              <span>Subject *</span>

              <input
                type="text"
                name="subject"
                placeholder="Enter ticket subject"
                maxLength={500}
                disabled={saving}
                required
              />

            </label>

            {/* DESCRIPTION */}

            <label className="create-ticket-field full-width">

              <span>Description *</span>

              <textarea
                name="description"
                placeholder="Describe your issue in detail..."
                rows={6}
                maxLength={20000}
                disabled={saving}
                required
              />

            </label>

          </div>

          {/* FORM ACTIONS */}

          <div className="create-ticket-actions">

            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={() =>
                navigate("/dashboard")
              }
            >
              Cancel
            </button>

            <button
              type="submit"
              className="primary-button"
              disabled={!canSubmit}
            >
              {saving
                ? "Submitting..."
                : "Submit Ticket"}
            </button>

          </div>

        </form>

      )}

    </section>
  );
}