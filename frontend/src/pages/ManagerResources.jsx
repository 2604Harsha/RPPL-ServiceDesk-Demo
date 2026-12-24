import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, BookOpen, CalendarDays, ChevronLeft, ChevronRight, Download,
  Eye, History, Megaphone, Plus, RefreshCw, Search, SquarePen, X,
} from "lucide-react";
import api from "../api";
import "./ManagerResources.css";

const BASE = "/manager/resources";
const LIMIT = 20;
const AUDIENCES = ["All", "Employees", "Agents", "Managers"];
const ARTICLE_STATES = ["Draft", "Published", "Archived"];
const ANN_STATES = ["Draft", "Active", "Scheduled", "Expired", "Archived"];
const ANN_TYPES = ["Information", "Warning", "Maintenance", "Critical"];
const AUDIT_ACTIONS = ["Ticket Created", "Ticket Resolved", "Ticket Reopened", "Ticket Assigned", "Status Updated", "Attachment Added", "Work Note Added", "Ticket Updated", "Created", "Created and published", "Updated", "Published", "Archived"];
const EMPTY_AUDIT_FILTERS = { search: "", area: "", action: "", actor: "", from_date: "", to_date: "" };

function errorText(error, fallback) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg || "Invalid field").join("; ");
  return fallback;
}

function displayDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
  });
}

function localInputDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function scopeName(options, moduleId) {
  if (!moduleId) return options?.is_sap ? "All SAP modules" : options?.department || "Department";
  return options?.modules?.find((module) => Number(module.id) === Number(moduleId))?.name || `Module #${moduleId}`;
}

function Status({ value }) {
  const tone = ["Published", "Active"].includes(value) ? "green" :
    ["Draft", "Scheduled", "Warning", "Maintenance"].includes(value) ? "amber" :
    value === "Critical" ? "red" : ["Information"].includes(value) ? "blue" : "slate";
  return <span className={`mr-status mr-status--${tone}`}>{value || "—"}</span>;
}

function SelectField({ value, onChange, options, placeholder, label, required = false, disabled = false }) {
  return (
    <label className="mr-field">
      {label && <span>{label}</span>}
      <select aria-label={label || placeholder} value={value} onChange={(event) => onChange(event.target.value)}
        required={required} disabled={disabled}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => typeof option === "string"
          ? <option key={option} value={option}>{option}</option>
          : <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

function SearchField({ value, setValue, placeholder }) {
  return (
    <label className="mr-search">
      <Search size={17} aria-hidden="true" />
      <input type="search" aria-label={placeholder} placeholder={placeholder}
        value={value} maxLength={100} onChange={(event) => setValue(event.target.value)} />
    </label>
  );
}

function ActionButton({ icon: Icon, label, onClick, disabled, danger = false }) {
  return <button type="button" className={`mr-icon-button ${danger ? "mr-icon-button--danger" : ""}`}
    aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon size={17} /></button>;
}

function Stats({ values }) {
  return (
    <div className="mr-stats">
      {values.map(({ label, value, icon: Icon, tone = "blue" }) => (
        <div className="mr-stat" key={label}>
          <div className={`mr-stat-icon mr-stat-icon--${tone}`}><Icon size={20} /></div>
          <div><p>{label}</p><strong>{typeof value === "number" ? value.toLocaleString("en-IN") : value}</strong></div>
        </div>
      ))}
    </div>
  );
}

function Pagination({ page, total, onChange, loading = false }) {
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  return (
    <div className="mr-pagination">
      <span>{total ? `Showing ${(page - 1) * LIMIT + 1}–${Math.min(page * LIMIT, total)} of ${total}` : "No records"}</span>
      <div>
        <ActionButton icon={ChevronLeft} label="Previous page" disabled={page <= 1 || loading} onClick={() => onChange(page - 1)} />
        <span>Page {page} of {pages}</span>
        <ActionButton icon={ChevronRight} label="Next page" disabled={page >= pages || loading} onClick={() => onChange(page + 1)} />
      </div>
    </div>
  );
}

function Modal({ title, close, children, busy = false }) {
  const panelRef = useRef(null);
  const closeRef = useRef(close);
  const busyRef = useRef(busy);
  closeRef.current = close;
  busyRef.current = busy;

  useEffect(() => {
    const previous = document.activeElement;
    const panel = panelRef.current;
    panel?.querySelector("button")?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
      if (event.key === "Tab" && panel) {
        const elements = [...panel.querySelectorAll("button, input, textarea, select, a[href], [tabindex]")]
          .filter((element) => !element.disabled && element.tabIndex >= 0);
        if (!elements.length) return;
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previous?.focus?.(); };
  }, []);

  return (
    <div className="mr-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) close();
    }}>
      <section ref={panelRef} className="mr-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="mr-modal-header"><h2>{title}</h2><ActionButton icon={X} label="Close dialog" disabled={busy} onClick={close} /></header>
        {children}
      </section>
    </div>
  );
}

function ResourceForm({ article, record, options, close, onSaved }) {
  const now = Date.now();
  const [form, setForm] = useState(() => ({
    title: record?.title || "", content: record?.content || "", description: record?.description || "",
    sub_department_id: String(record?.sub_department_id ?? options.restricted_module_id ?? ""),
    category: record?.category || "",
    visibility: record?.visibility || "All", target_audience: record?.target_audience || "All",
    announcement_type: record?.announcement_type || "Information",
    status: record?.status || "Draft",
    start_at: localInputDate(record?.start_at || now),
    end_at: localInputDate(record?.end_at || now + 7 * 24 * 60 * 60 * 1000),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const moduleId = form.sub_department_id ? Number(form.sub_department_id) : null;
  const categories = [...new Set((options.categories || [])
    .filter((category) => category.sub_department_id === moduleId)
    .map((category) => category.name))].sort();

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (form.title.trim().length < 3 || (article ? form.content : form.description).trim().length < 5) {
      setError("Enter a title of at least 3 characters and content of at least 5 characters."); return;
    }
    if (!article && (!form.start_at || !form.end_at || new Date(form.end_at) <= new Date(form.start_at))) {
      setError("The expiry date must be after the publish date."); return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(), department_id: options.department_id,
        sub_department_id: moduleId, status: form.status,
        ...(article ? {
          category: form.category.trim() || null, content: form.content.trim(), visibility: form.visibility,
        } : {
          description: form.description.trim(), target_audience: form.target_audience,
          announcement_type: form.announcement_type,
          start_at: new Date(form.start_at).toISOString(), end_at: new Date(form.end_at).toISOString(),
        }),
      };
      const endpoint = `${BASE}/${article ? "knowledge-base" : "announcements"}`;
      const result = record ? await api.put(`${endpoint}/${record.id}`, payload) : await api.post(endpoint, payload);
      onSaved(result.data);
    } catch (requestError) {
      setError(errorText(requestError, "Unable to save. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`${record ? "Edit" : "Create"} ${article ? "article" : "announcement"}`} close={close} busy={saving}>
      <form onSubmit={submit} className="mr-form">
        {error && <div className="mr-error" role="alert">{error}</div>}
        <label className="mr-field"><span>Title *</span><input value={form.title} onChange={(event) => change("title", event.target.value)} required minLength={3} maxLength={250} /></label>
        <div className="mr-form-grid">
          <label className="mr-field"><span>Department</span><input value={options.department || ""} disabled /></label>
          {options.is_sap && (
            <label className="mr-field"><span>SAP module</span>
              <select value={form.sub_department_id} disabled={Boolean(record || options.restricted_module_id)}
                onChange={(event) => setForm((current) => ({ ...current, sub_department_id: event.target.value, category: "" }))}>
                {!options.restricted_module_id && <option value="">All SAP modules</option>}
                {options.modules.filter((module) => module.is_active || Number(module.id) === moduleId)
                  .map((module) => <option key={module.id} value={module.id}>{module.name}{module.is_active ? "" : " (Inactive)"}</option>)}
              </select>
            </label>
          )}
          {article ? (
            <label className="mr-field"><span>Category</span>
              <input list="mr-category-list" value={form.category} maxLength={150} onChange={(event) => change("category", event.target.value)} placeholder="Select or enter a category" />
              <datalist id="mr-category-list">{categories.map((category) => <option key={category} value={category} />)}</datalist>
            </label>
          ) : (
            <SelectField label="Announcement type" options={ANN_TYPES} value={form.announcement_type} onChange={(value) => change("announcement_type", value)} />
          )}
          <SelectField label="Target audience" options={AUDIENCES}
            value={article ? form.visibility : form.target_audience}
            onChange={(value) => change(article ? "visibility" : "target_audience", value)} />
          <SelectField label="Status" options={ARTICLE_STATES} value={form.status} onChange={(value) => change("status", value)} />
          {!article && <>
            <label className="mr-field"><span>Publish date and time *</span><input type="datetime-local" required value={form.start_at} onChange={(event) => change("start_at", event.target.value)} /></label>
            <label className="mr-field"><span>Expiry date and time *</span><input type="datetime-local" required value={form.end_at} onChange={(event) => change("end_at", event.target.value)} /></label>
          </>}
        </div>
        {!article && <p className="mr-help">Published announcements are active only between their start and end times. Dates above use your browser’s local time.</p>}
        <label className="mr-field"><span>{article ? "Article content" : "Description"} *</span>
          <textarea required minLength={5} maxLength={article ? 50000 : 20000} rows={8}
            value={article ? form.content : form.description}
            onChange={(event) => change(article ? "content" : "description", event.target.value)} />
        </label>
        <footer className="mr-form-actions">
          <button type="button" className="mr-button" onClick={close} disabled={saving}>Cancel</button>
          <button type="submit" className="mr-button mr-button--primary" disabled={saving}>{saving ? "Saving…" : record ? "Save changes" : "Create"}</button>
        </footer>
      </form>
    </Modal>
  );
}

function ResourcePreview({ article, record, options, close }) {
  return (
    <Modal title={article ? "Knowledge article" : "Announcement"} close={close}>
      <div className="mr-preview">
        <div className="mr-preview-top">
          <span className="mr-code">{article ? record.article_code : record.announcement_code}</span>
          <Status value={article ? record.status : record.effective_status} />
        </div>
        <h2>{record.title}</h2>
        <div className="mr-meta-grid">
          <div><span>Scope</span><strong>{scopeName(options, record.sub_department_id)}</strong></div>
          <div><span>{article ? "Category" : "Type"}</span><strong>{article ? record.category || "Uncategorized" : record.announcement_type}</strong></div>
          <div><span>Audience</span><strong>{article ? record.visibility : record.target_audience}</strong></div>
          <div><span>{article ? "Updated" : "Publish date"}</span><strong>{displayDate(article ? record.updated_at : record.start_at)}</strong></div>
          {!article && <div><span>Expiry date</span><strong>{displayDate(record.end_at)}</strong></div>}
        </div>
        <div className="mr-body-text">{article ? record.content : record.description}</div>
      </div>
    </Modal>
  );
}

function ResourceList({ mode, options }) {
  const article = mode === "knowledge-base";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [archiving, setArchiving] = useState(null);
  const endpoint = `${BASE}/${mode}`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setItems(Array.isArray(data?.items) ? data.items : []);
    }).catch((requestError) => {
      if (!controller.signal.aborted) { setItems([]); setError(errorText(requestError, "Unable to load resources.")); }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, refresh]);

  const stats = article ? [
    { label: "Total articles", value: items.length, icon: BookOpen },
    { label: "Published", value: items.filter((item) => item.status === "Published").length, icon: BookOpen, tone: "green" },
    { label: "Drafts", value: items.filter((item) => item.status === "Draft").length, icon: SquarePen, tone: "amber" },
    { label: "Archived", value: items.filter((item) => item.status === "Archived").length, icon: Archive, tone: "slate" },
  ] : [
    { label: "Total announcements", value: items.length, icon: Megaphone },
    { label: "Active", value: items.filter((item) => item.effective_status === "Active").length, icon: Megaphone, tone: "green" },
    { label: "Scheduled", value: items.filter((item) => item.effective_status === "Scheduled").length, icon: CalendarDays, tone: "amber" },
    { label: "Expired", value: items.filter((item) => item.effective_status === "Expired").length, icon: History, tone: "slate" },
  ];

  const categories = useMemo(() => (article
    ? [...new Set([
        ...items.map((item) => item.category).filter(Boolean),
        ...(options.categories || []).map((item) => item.name),
      ])].sort()
    : ANN_TYPES), [article, items, options]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const itemStatus = article ? item.status : item.effective_status;
      const itemCategory = article ? item.category : item.announcement_type;
      const fields = article ? [item.title, item.article_code, item.category, item.content] :
        [item.title, item.announcement_code, item.description, item.announcement_type];
      return (!term || fields.some((field) => String(field || "").toLowerCase().includes(term))) &&
        (!status || itemStatus === status) && (!category || itemCategory === category) &&
        (!moduleFilter || (moduleFilter === "department" ? !item.sub_department_id : String(item.sub_department_id) === moduleFilter));
    });
  }, [items, article, search, status, category, moduleFilter]);
  const actualPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / LIMIT)));
  const visible = filtered.slice((actualPage - 1) * LIMIT, actualPage * LIMIT);
  const filterChange = (setter) => (value) => { setter(value); setPage(1); };
  const resetFilters = () => { setSearch(""); setStatus(""); setCategory(""); setModuleFilter(""); setPage(1); };

  function onSaved(record) {
    setItems((current) => [record, ...current.filter((item) => item.id !== record.id)]);
    setDialog(null); resetFilters(); setNotice(article ? "Article saved successfully." : "Announcement saved successfully.");
    setRefresh((value) => value + 1);
  }

  async function archive(record) {
    if (!window.confirm(`Archive "${record.title}"? It will no longer be published.`)) return;
    setArchiving(record.id); setError(""); setNotice("");
    try {
      const { data } = await api.post(`${endpoint}/${record.id}/archive`);
      setItems((current) => current.map((item) => item.id === data.id ? data : item));
      setNotice("Resource archived successfully.");
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setError(errorText(requestError, "Unable to archive resource."));
    } finally { setArchiving(null); }
  }

  function actions(record) {
    return <div className="mr-actions">
      <ActionButton icon={Eye} label="View" onClick={() => setDialog({ kind: "view", record })} />
      <ActionButton icon={SquarePen} label="Edit" disabled={archiving === record.id} onClick={() => setDialog({ kind: "edit", record })} />
      <ActionButton icon={Archive} label="Archive" danger disabled={record.status === "Archived" || archiving !== null} onClick={() => archive(record)} />
    </div>;
  }

  return (
    <>
      <div className="mr-page-heading">
        <div><h1>{article ? "Knowledge Base" : "Announcements"}</h1>
          <p>{article ? "Manage knowledge articles and troubleshooting guides" : "Manage scheduled updates and department communications"} · {scopeName(options, options.restricted_module_id)}</p>
        </div>
        <div className="mr-actions">
          <button className="mr-button" type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={17} /> Refresh</button>
          <button className="mr-button mr-button--primary" type="button" onClick={() => setDialog({ kind: "create" })}><Plus size={18} /> {article ? "Create Article" : "Create Announcement"}</button>
        </div>
      </div>
      <Stats values={stats.map((item) => ({ ...item, value: loading || (error && !items.length) ? "—" : item.value }))} />
      {error && <div className="mr-error" role="alert">{error}</div>}
      {notice && <div className="mr-success" role="status">{notice}</div>}
      <section className="mr-panel">
        <div className="mr-filters">
          <SearchField value={search} setValue={filterChange(setSearch)} placeholder={article ? "Search articles..." : "Search announcements..."} />
          <SelectField value={category} onChange={filterChange(setCategory)} options={categories} placeholder={article ? "All Categories" : "All Types"} />
          <SelectField value={status} onChange={filterChange(setStatus)} options={article ? ARTICLE_STATES : ANN_STATES} placeholder="All Statuses" />
          {options.is_sap && !options.restricted_module_id && <SelectField value={moduleFilter} onChange={filterChange(setModuleFilter)} placeholder="All scopes"
            options={[{ value: "department", label: "Department-wide" }, ...options.modules.map((item) => ({ value: String(item.id), label: item.name }))]} />}
          <button type="button" className="mr-button mr-button--subtle" onClick={resetFilters}>Clear filters</button>
        </div>
        {loading ? <div className="mr-empty" role="status">Loading {article ? "articles" : "announcements"}…</div> :
          !visible.length ? <div className="mr-empty">{error && !items.length ? "Resources could not be loaded." : "No matching resources found."}</div> :
          article ? (
            <div className="mr-table-scroll">
              <table className="mr-table">
                <thead><tr><th>Article</th><th>Category</th><th>Scope</th><th>Audience</th><th>Status</th><th>Updated (IST)</th><th>Actions</th></tr></thead>
                <tbody>{visible.map((record) => (
                  <tr key={record.id}>
                    <td><strong>{record.title}</strong><small>{record.article_code}</small></td>
                    <td>{record.category || "Uncategorized"}</td>
                    <td>{scopeName(options, record.sub_department_id)}</td>
                    <td>{record.visibility}</td>
                    <td><Status value={record.status} /></td>
                    <td>{displayDate(record.updated_at)}</td>
                    <td>{actions(record)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <div className="mr-announcements">
              {visible.map((record) => (
                <article className="mr-announcement" key={record.id}>
                  <div className="mr-announcement-top">
                    <div className="mr-announcement-icon"><Megaphone size={21} /></div>
                    <div className="mr-announcement-title"><span className="mr-code">{record.announcement_code}</span><h3>{record.title}</h3>
                      <div className="mr-badges"><Status value={record.announcement_type} /><Status value={record.effective_status} /></div>
                    </div>
                    {actions(record)}
                  </div>
                  <p className="mr-announcement-description">{record.description}</p>
                  <div className="mr-announcement-footer"><span><CalendarDays size={15} /> {displayDate(record.start_at)} – {displayDate(record.end_at)}</span>
                    <span>{scopeName(options, record.sub_department_id)} · {record.target_audience}</span></div>
                </article>
              ))}
            </div>
          )}
        <Pagination page={actualPage} total={filtered.length} onChange={setPage} loading={loading} />
      </section>
      {dialog?.kind === "view" && <ResourcePreview article={article} record={dialog.record} options={options} close={() => setDialog(null)} />}
      {dialog && dialog.kind !== "view" && <ResourceForm article={article} record={dialog.record} options={options} close={() => setDialog(null)} onSaved={onSaved} />}
    </>
  );
}

function AuditDetails({ record, close }) {
  let parsed = null;
  if (record.source === "resource") {
    try { parsed = JSON.parse(record.details); } catch { /* Legacy plain text. */ }
  }
  const displayValue = (value) => value === null || value === undefined || value === "" ? "—" : String(value);
  return (
    <Modal title="Audit activity details" close={close}>
      <div className="mr-preview">
        <div className="mr-preview-top"><span className="mr-code">{record.record_code}</span><Status value={record.action} /></div>
        <h2>{record.title}</h2>
        <div className="mr-meta-grid">
          <div><span>User</span><strong>{record.actor}</strong></div>
          <div><span>Area</span><strong>{record.area}</strong></div>
          <div><span>Date and time (IST)</span><strong>{displayDate(record.created_at)}</strong></div>
          <div><span>Previous status</span><strong>{record.old_status || "—"}</strong></div>
          <div><span>Updated status</span><strong>{record.new_status || "—"}</strong></div>
        </div>
        {parsed?.created ? <div className="mr-body-text">
          <h3>Created with</h3>
          {Object.entries(parsed.created).map(([field, value]) => <p key={field}><strong>{field.replaceAll("_", " ")}:</strong> {displayValue(value)}</p>)}
        </div> : parsed?.changes ? <div className="mr-body-text">
          <h3>Changes</h3>
          {Object.entries(parsed.changes).map(([field, change]) => <p key={field}><strong>{field.replaceAll("_", " ")}:</strong> {displayValue(change.from)} → {displayValue(change.to)}</p>)}
          {parsed.content_changed && <p>Content or description was updated.</p>}
          {!parsed.content_changed && !Object.keys(parsed.changes).length && <p>No tracked field changes.</p>}
        </div> : <div className="mr-body-text">{record.details || "No additional details recorded."}</div>}
      </div>
    </Modal>
  );
}

function AuditHistory({ options }) {
  const [draft, setDraft] = useState(EMPTY_AUDIT_FILTERS);
  const [filters, setFilters] = useState(EMPTY_AUDIT_FILTERS);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get(`${BASE}/audit-history`, {
      params: { ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page, limit: LIMIT },
      signal: controller.signal,
    }).then(({ data: result }) => {
      if (!controller.signal.aborted) setData(result);
    }).catch((requestError) => {
      if (!controller.signal.aborted) { setData(null); setError(errorText(requestError, "Unable to load audit history.")); }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, page, refresh]);

  const change = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  function apply(event) {
    event.preventDefault();
    if (draft.from_date && draft.to_date && draft.from_date > draft.to_date) {
      setFilterError("The start date must be before or equal to the end date."); return;
    }
    setFilterError(""); setPage(1); setFilters({ ...draft });
  }
  function clear() { setFilterError(""); setDraft({ ...EMPTY_AUDIT_FILTERS }); setFilters({ ...EMPTY_AUDIT_FILTERS }); setPage(1); }

  async function exportExcel() {
    setExporting(true); setError("");
    try {
      const result = await api.get(`${BASE}/audit-history/export`, {
        params: Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
        responseType: "blob",
      });
      const url = URL.createObjectURL(result.data);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "Manager_Audit_History.xlsx";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      let message = errorText(requestError, "Unable to export audit history.");
      try {
        if (requestError?.response?.data instanceof Blob) {
          const parsed = JSON.parse(await requestError.response.data.text());
          if (typeof parsed.detail === "string") message = parsed.detail;
        }
      } catch { /* Preserve the fallback for non-JSON errors. */ }
      setError(message);
    } finally { setExporting(false); }
  }

  const summary = data?.summary;
  const actualPage = data?.page || page;
  return (
    <>
      <div className="mr-page-heading">
        <div><h1>Audit History</h1><p>Read-only ticket and resource activity · {scopeName(options, options.restricted_module_id)}</p></div>
        <div className="mr-actions">
          <button type="button" className="mr-button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={17} /> Refresh</button>
          <button type="button" className="mr-button mr-button--primary" disabled={loading || exporting || !data?.total} onClick={exportExcel}><Download size={17} /> {exporting ? "Exporting…" : "Export Excel"}</button>
        </div>
      </div>
      <Stats values={[
        { label: "Total activities", value: loading || !summary ? "—" : summary.total, icon: History },
        { label: "Ticket activities", value: loading || !summary ? "—" : summary.tickets, icon: History, tone: "slate" },
        { label: "Knowledge Base", value: loading || !summary ? "—" : summary.knowledge_base, icon: BookOpen, tone: "green" },
        { label: "Announcements", value: loading || !summary ? "—" : summary.announcements, icon: Megaphone, tone: "amber" },
      ]} />
      {error && <div className="mr-error" role="alert">{error}</div>}
      <section className="mr-panel">
        <form className="mr-filters mr-audit-filters" onSubmit={apply}>
          <SearchField value={draft.search} setValue={(value) => change("search", value)} placeholder="Search activities..." />
          <SelectField value={draft.area} onChange={(value) => change("area", value)} options={["Tickets", "Knowledge Base", "Announcements"]} placeholder="All Areas" />
          <SelectField value={draft.action} onChange={(value) => change("action", value)} options={AUDIT_ACTIONS} placeholder="All Actions" />
          <label className="mr-field"><span>User</span><input value={draft.actor} maxLength={150} placeholder="Name" onChange={(event) => change("actor", event.target.value)} /></label>
          <label className="mr-field"><span>From date</span><input type="date" value={draft.from_date} onChange={(event) => change("from_date", event.target.value)} /></label>
          <label className="mr-field"><span>To date</span><input type="date" value={draft.to_date} onChange={(event) => change("to_date", event.target.value)} /></label>
          <button className="mr-button mr-button--primary" type="submit">Apply filters</button>
          <button className="mr-button mr-button--subtle" type="button" onClick={clear}>Clear</button>
        </form>
        {filterError && <div className="mr-error" role="alert">{filterError}</div>}
        {loading ? <div className="mr-empty" role="status">Loading audit history…</div> :
          !data?.items?.length ? <div className="mr-empty">{error ? "Audit history could not be loaded." : "No matching audit activities found."}</div> :
            <div className="mr-table-scroll">
              <table className="mr-table">
                <thead><tr><th>Date &amp; time (IST)</th><th>User</th><th>Activity</th><th>Area</th><th>Record</th><th>Status</th><th>Details</th></tr></thead>
                <tbody>{data.items.map((record) => <tr key={`${record.source}-${record.id}`}>
                  <td>{displayDate(record.created_at)}</td><td>{record.actor}</td><td><strong>{record.action}</strong></td>
                  <td>{record.area}</td><td><strong>{record.record_code}</strong><small>{record.title}</small></td>
                  <td>{record.old_status || "—"} → {record.new_status || "—"}</td>
                  <td><ActionButton icon={Eye} label="View activity" onClick={() => setSelected(record)} /></td>
                </tr>)}</tbody>
              </table>
            </div>}
        <Pagination total={data?.total || 0} page={actualPage} onChange={setPage} loading={loading} />
      </section>
      {selected && <AuditDetails record={selected} close={() => setSelected(null)} />}
    </>
  );
}

export default function ManagerResources({ mode }) {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setOptions(null); setError("");
    api.get(`${BASE}/options`, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setOptions(data);
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(errorText(requestError, "Unable to load manager resource permissions."));
    });
    return () => controller.abort();
  }, [retry]);
  return (
    <div className="mr-page">
      {error ? <div className="mr-error" role="alert">{error} <button type="button" className="mr-button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div> :
        !options ? <div className="mr-panel mr-empty" role="status">Loading resources…</div> :
          mode === "audit-history" ? <AuditHistory options={options} /> :
            <ResourceList key={mode} mode={mode} options={options} />}
    </div>
  );
}
