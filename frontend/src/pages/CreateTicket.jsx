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
   SAP ATTACHMENT SETTINGS
========================================= */

const MAX_ATTACHMENTS = 10;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ATTACHMENT_TYPES = [
  ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp",
  ".txt", ".csv", ".xls", ".xlsx", ".doc", ".docx",
  ".ppt", ".pptx", ".log",
];

function validateAttachment(file) {
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];

  if (!extension || !ATTACHMENT_TYPES.includes(extension)) {
    return "Unsupported file type: " + file.name;
  }
  if (file.name.length > 255) {
    return "Filename is too long: " + file.name;
  }
  if (!file.size || file.size > MAX_ATTACHMENT_BYTES) {
    return file.name + " must be greater than 0 bytes and no larger than 10 MB.";
  }
  return "";
}

function attachmentKey(file) {
  return JSON.stringify([file.name, file.size, file.lastModified]);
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

  const [attachmentFiles, setAttachmentFiles] = useState([]);
  const [createdTicket, setCreatedTicket] = useState(null);
  const [uploadingFile, setUploadingFile] = useState("");
  const [uploadCount, setUploadCount] = useState(0);

  const busy = useRef(false);

  /* =======================================
     USER ROLE
  ======================================= */

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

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
    setAttachmentFiles([]);
    setCreatedTicket(null);
    setUploadCount(0);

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

        // The authenticated backend is the source of authorized options.
        const authorizedDepartments = uniqueDepartments;

        setDepartments(authorizedDepartments);

        /* Automatically select when only
           one department is authorized. */

        if (authorizedDepartments.length === 1 && !isEmployee) {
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
    setAttachmentFiles([]);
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
    setAttachmentFiles([]);
    setError("");
  }

  /* =======================================
     SAP ATTACHMENT SELECTION
  ======================================= */

  function handleAttachmentSelection(event) {
    const incoming = Array.from(event.target.files || []);
    event.target.value = "";

    if (saving || createdTicket || !isSAP) return;

    const unique = new Map(
      attachmentFiles.map(file => [attachmentKey(file), file])
    );
    for (const file of incoming) {
      const validationError = validateAttachment(file);
      if (validationError) {
        setError(validationError);
        return;
      }
      unique.set(attachmentKey(file), file);
    }
    if (unique.size > MAX_ATTACHMENTS) {
      setError("You can upload a maximum of 10 attachments per ticket.");
      return;
    }

    setAttachmentFiles([...unique.values()]);
    setError("");
  }

  function removeAttachment(key) {
    if (saving) return;
    setAttachmentFiles(previous =>
      previous.filter(file => attachmentKey(file) !== key)
    );
    setError("");
  }

  function finishTicket(ticket, skipped = false) {
    navigate(
      isEmployee ? "/employee/tickets" : "/tickets",
      {
        replace: true,
        state: {
          ticketCreated: true,
          ticketId: ticket?.id,
          ticketNumber: ticket?.ticket_number,
          attachmentUploadIncomplete: skipped,
        },
      }
    );
  }

  // Uses the authenticated raw-file API in the updated main.py.
  // Successfully uploaded files leave the pending list immediately.
  // Retries never call POST /tickets again.
  async function uploadPendingAttachments(ticket, files) {
    if (!ticket?.id) {
      throw new Error("The ticket was created, but the response did not include a ticket ID.");
    }

    for (const file of files) {
      setUploadingFile(file.name);
      await api.post(
        `/tickets/${ticket.id}/attachments`,
        file,
        {
          params: { filename: file.name },
          headers: {
            "Content-Type": file.type || "application/octet-stream",
          },
        }
      );
      setAttachmentFiles(previous =>
        previous.filter(item => attachmentKey(item) !== attachmentKey(file))
      );
      setUploadCount(previous => previous + 1);
    }
    setUploadingFile("");
  }

  async function retryAttachments() {
    if (!createdTicket?.id || busy.current) return;

    busy.current = true;
    setSaving(true);
    setError("");
    try {
      await uploadPendingAttachments(createdTicket, attachmentFiles);
      finishTicket(createdTicket);
    } catch (err) {
      setError(
        "Your ticket has already been created. Attachment upload failed: " +
        (err?.response ? errorMessage(err) : (err?.message || "Please try again."))
      );
    } finally {
      busy.current = false;
      setSaving(false);
      setUploadingFile("");
    }
  }

  /* =======================================
     FORM VALIDATION
  ======================================= */

  const canSubmit =
    Boolean(selected) &&
    (!isSAP || Boolean(selectedSubDepartment)) &&
    Boolean(category) &&
    categories.includes(category) &&
    !createdTicket &&
    !saving;

  /* =======================================
     CREATE TICKET
  ======================================= */

  async function submit(event) {
    event.preventDefault();

    if (busy.current || createdTicket) return;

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

    const files = isSAP ? [...attachmentFiles] : [];

    // Check again before creating a ticket, not only at file selection.
    if (files.length > MAX_ATTACHMENTS) {
      setError("You can upload a maximum of 10 attachments per ticket.");
      return;
    }
    for (const file of files) {
      const validationError = validateAttachment(file);
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    busy.current = true;

    setSaving(true);
    setError("");
    setUploadCount(0);

    let submittedTicket = null;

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

      const { data } = await api.post("/tickets", payload);

      // Ticket creation succeeded; preserve this state even if files fail.
      submittedTicket = data || {};
      setCreatedTicket(submittedTicket);

      if (files.length) {
        await uploadPendingAttachments(submittedTicket, files);
      }

      finishTicket(submittedTicket);
    } catch (err) {
      if (submittedTicket) {
        setError(
          "Your ticket has already been created. Attachment upload failed: " +
          (err?.response ? errorMessage(err) : (err?.message || "Please try again."))
        );
      } else {
        setError(errorMessage(err));
      }
    } finally {
      busy.current = false;
      setSaving(false);
      setUploadingFile("");
    }
  }

  /* =======================================
     RENDER
  ======================================= */

  if (createdTicket) {
    return (
      <section className="glass panel create-ticket-panel">
        <div className="create-ticket-heading">
          <div>
            <h1>Ticket Created</h1>
            <p>
              Ticket {createdTicket.ticket_number || createdTicket.id || "submitted"}
            </p>
          </div>
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <div role="status">
          <p>{uploadCount} attachment(s) uploaded successfully.</p>
          {uploadingFile && <p>Uploading: {uploadingFile}</p>}
          {attachmentFiles.length > 0 && (
            <p>{attachmentFiles.length} attachment(s) remaining.</p>
          )}
        </div>

        {attachmentFiles.length > 0 && (
          <ul>
            {attachmentFiles.map(file => (
              <li key={attachmentKey(file)}>
                <span>{file.name}</span>{" "}
                <button
                  type="button"
                  className="secondary-button"
                  disabled={saving}
                  onClick={() => removeAttachment(attachmentKey(file))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="create-ticket-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={saving}
            onClick={() => finishTicket(createdTicket, attachmentFiles.length > 0)}
          >
            {attachmentFiles.length ? "Continue without remaining attachments" : "Go to Tickets"}
          </button>
          {attachmentFiles.length > 0 && (
            <button
              type="button"
              className="primary-button"
              disabled={saving || !createdTicket.id}
              onClick={retryAttachments}
            >
              {saving ? "Uploading..." : "Retry remaining attachments"}
            </button>
          )}
        </div>
      </section>
    );
  }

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
                  (!isEmployee && departments.length === 1) ||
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

            {/* SAP-ONLY ATTACHMENTS */}
            {isSAP && (
              <div className="create-ticket-field full-width">
                <label htmlFor="sap-ticket-attachments">
                  <span>Attachments (optional)</span>
                </label>
                <input
                  id="sap-ticket-attachments"
                  type="file"
                  multiple
                  accept={ATTACHMENT_TYPES.join(",")}
                  disabled={saving || !selectedSubDepartment}
                  onChange={handleAttachmentSelection}
                />
                <small>
                  Add SAP screenshots or supporting documents.
                  Maximum 10 files, 10 MB per file.
                </small>
                {attachmentFiles.length > 0 && (
                  <>
                    <p>{attachmentFiles.length} / {MAX_ATTACHMENTS} files selected</p>
                    <ul>
                      {attachmentFiles.map(file => (
                        <li key={attachmentKey(file)}>
                          <span>{file.name} ({(file.size / 1024).toFixed(1)} KB)</span>{" "}
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={saving}
                            onClick={() => removeAttachment(attachmentKey(file))}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}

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