import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen, Monitor, Library, Megaphone, Headphones,
  RefreshCw, Search, Ticket, Folder, MessageSquare, Mail, KeyRound,
} from "lucide-react";
import api, { errorMessage } from "../api";
import "./EmployeeServices.css";

export const SERVICE_PAGES = [
  { label: "Service Catalog", view: "service-catalog", icon: BookOpen, endpoint: "/employee/services/catalog", empty: "No services are available." },
  { label: "My IT Assets", view: "my-it-assets", icon: Monitor, endpoint: "/employee/services/assets", empty: "No IT asset assignment records found for your employee ID." },
  { label: "Knowledge Base", view: "knowledge-base", icon: Library, endpoint: "/employee/services/knowledge-base", empty: "No knowledge articles are available." },
  { label: "Announcements", view: "announcements", icon: Megaphone, endpoint: "/employee/services/announcements", empty: "No active announcements." },
  { label: "Help & Support", view: "help-support", icon: Headphones, endpoint: "/employee/services/support", empty: "No support mailbox is configured for your authorized department or workspace. You can still use the ticket links above." },
].map((page) => ({ ...page, path: `/employee/${page.view}` }));

const SUPPORT_LINKS = [
  { label: "Create Ticket", description: "Request assistance from your support team.", icon: Ticket, path: "/tickets/create" },
  { label: "Track My Tickets", description: "View your ticket status and updates.", icon: Folder, path: "/employee/tickets" },
  { label: "Knowledge Base", description: "Find troubleshooting guides and answers.", icon: Library, path: "/employee/knowledge-base" },
  { label: "Give Feedback", description: "Share feedback on resolved tickets.", icon: MessageSquare, path: "/employee/feedback" },
  { label: "Service Catalog", description: "Browse services available for your department.", icon: BookOpen, path: "/employee/service-catalog" },
  { label: "Change Password", description: "Manage your account password.", icon: KeyRound, path: "/employee/password" },
];

const SUPPORT_FAQS = [
  {
    question: "How do I raise a support ticket?",
    answer: "Open Create Ticket, select an available department and service category, enter your subject and issue description, then submit the form.",
    path: "/tickets/create",
    link: "Create Ticket",
  },
  {
    question: "Where can I check my ticket status?",
    answer: "Open All Tickets to view your own requests. Use Pending User, In Progress, On Hold, Resolved, Closed or Reopened to view a particular status.",
    path: "/employee/tickets",
    link: "View My Tickets",
  },
  {
    question: "What does Pending User mean?",
    answer: "The support team is waiting for information or confirmation from you. Review the ticket details and contact the support team if clarification is needed.",
    path: "/employee/pending",
    link: "View Pending User Tickets",
  },
  {
    question: "What if my issue was not resolved?",
    answer: "For a resolved ticket, submit feedback and select No when asked whether the issue was resolved. This reopens the ticket for support.",
    path: "/employee/feedback",
    link: "Submit Feedback",
  },
  {
    question: "How do I check my assigned IT assets?",
    answer: "Open My IT Assets to review the register records associated with your Employee ID.",
    path: "/employee/my-it-assets",
    link: "My IT Assets",
  },
  {
    question: "Where can I find troubleshooting instructions?",
    answer: "Search the Knowledge Base for published articles available to your department or SAP module.",
    path: "/employee/knowledge-base",
    link: "Knowledge Base",
  },
];

function SupportFAQs() {
  return (
    <section className="es-faq-section" aria-labelledby="es-faq-heading">
      <h2 id="es-faq-heading" className="es-section-title">Frequently asked questions</h2>
      <div className="es-grid">
        {SUPPORT_FAQS.map(({ question, answer, path, link }) => (
          <article className="es-card" key={question}>
            <details>
              <summary>{question}</summary>
              <p className="es-article">{answer}</p>
              <Link className="es-link" to={path}>{link}</Link>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}

function useServiceItems(endpoint) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setItems([]);
    async function load() {
      try {
        const { data } = await api.get(endpoint, { signal: controller.signal });
        const records = Array.isArray(data) ? data : data?.items;
        if (!Array.isArray(records) || records.some((record) => !record || typeof record !== "object" || Array.isArray(record))) {
          throw new Error("Unexpected service data format.");
        }
        if (!controller.signal.aborted) setItems(records);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.response?.status === 404
            ? "This employee service is not available from the server yet."
            : String(errorMessage(err) || err.message || "Unable to load this service."));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [endpoint, revision]);

  const reload = useCallback(() => setRevision((n) => n + 1), []);
  return { items, loading, error, reload };
}

function label(item) {
  return item.title || item.name || item.asset_name || item.service_name || "Untitled";
}

function field(value) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function displayPublishedDate(value) {
  if (!value) return null;
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleDateString("en-IN", {
        day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
      });
}

function displayAnnouncementTime(value) {
  if (!value) return null;
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return value;
  return timestamp.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
  }) + " IST";
}

function RecordDetails({ rows }) {
  return <dl className="es-details">{rows.map(([name, value]) => (
    <div key={name}><dt>{name}</dt><dd>{field(value)}</dd></div>
  ))}</dl>;
}

function ServiceRecord({ item, view }) {
  if (view === "my-it-assets") {
    return (
      <article className="es-card">
        <div className="es-card-top"><Monitor size={22} /><h3>{label(item)}</h3></div>
        <RecordDetails rows={[
          ["Assignment reference", item.id],
          ["Site", item.site],
          ["Department", item.department],
          ["Issued on", item.issue_date],
          ["End / return date", item.end_date],
          ["Assignment status", item.status],
        ]} />
        <Link className="es-link" to="/tickets/create">Request support</Link>
      </article>
    );
  }

  if (view === "help-support") {
    const email = typeof item.email === "string" ? item.email.trim() : "";
    // Only an email address, never user-supplied URL schemes or mail headers.
    const isEmail = /^[^\s@?&#:]+@[^\s@?&#:]+$/.test(email);
    const mailto = isEmail ? `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}` : null;
    return (
      <article className="es-card">
        <div className="es-card-top"><Mail size={22} aria-hidden="true"/><h3>{label(item)}</h3></div>
        <RecordDetails rows={[
          ["Department", item.department_name ?? item.department],
          ...(item.sap_module ? [["SAP module", item.sap_module]] : []),
          ["Support email", email || null],
        ]} />
        {item.sap_module && <small>Shared department support mailbox</small>}
        {mailto && <a className="es-link" href={mailto}>Email support</a>}
        <Link className="es-link" to="/tickets/create">Create a support ticket</Link>
      </article>
    );
  }

  if (view === "knowledge-base") {
    return (
      <article className="es-card">
        <div className="es-card-top"><Library size={22} aria-hidden="true"/><h3>{label(item)}</h3></div>
        <small>{item.category || "General"} · {item.department_name || "All Departments"}{item.sap_module ? ` · SAP ${item.sap_module}` : ""}</small>
        <RecordDetails rows={[
          ["Article code", item.article_code],
          ["Published", displayPublishedDate(item.published_at)],
        ]} />
        {item.content && (
          <details><summary>Read article</summary>
            <div className="es-article">{String(item.content)}</div>
          </details>
        )}
      </article>
    );
  }

  if (view === "announcements") {
    return (
      <article className="es-card">
        <div className="es-card-top"><Megaphone size={20} aria-hidden="true"/><h3>{label(item)}</h3></div>
        <span className="es-tag">{item.announcement_type || "Information"}</span>
        <small>{item.department_name || "All Departments"}{item.sap_module ? ` · SAP ${item.sap_module}` : ""}</small>
        <p className="es-article">{item.description || ""}</p>
        <RecordDetails rows={[
          ["Announcement code", item.announcement_code],
          ["Starts", displayAnnouncementTime(item.start_at)],
          ["Expires", displayAnnouncementTime(item.end_at)],
        ]} />
      </article>
    );
  }

  return (
    <article className="es-card">
      <div className="es-card-top"><BookOpen size={21}/><h3>{label(item)}</h3></div>
      <small>{field(item.department_name ?? item.department)}{item.sap_module ? ` · SAP ${item.sap_module}` : ""}</small>
      <RecordDetails rows={[
        ["Service code", item.service_code],
        ["Default priority", item.default_priority],
      ]} />
      <p>{item.description || ""}</p>
      <Link className="es-link" to="/tickets/create">Create ticket</Link>
    </article>
  );
}

export default function EmployeeServices({ page }) {
  const { items, loading, error, reload } = useServiceItems(page.endpoint);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (page.view !== "announcements") return;
    const interval = window.setInterval(() => {
      if (!document.hidden) reload();
    }, 60000);
    function onVisible() {
      if (!document.hidden) reload();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [page.view, reload]);

  const term = search.trim().toLowerCase();
  const filtered = items.filter((item) =>
    [label(item), item.description, item.summary, item.category, item.department_name,
      item.asset_id, item.asset_code, item.serial_number, item.status, item.sap_module,
      item.content, item.message, item.email, item.service_code, item.default_priority,
      item.sub_department_name, item.site, item.department, item.issue_date,
      item.end_date, item.id, item.article_code, item.announcement_code,
      item.announcement_type, item.department_code].some((value) =>
      String(value ?? "").toLowerCase().includes(term)
    )
  );
  const Icon = page.icon;

  return (
    <div className="admin-dashboard es-page">
      <header className="page-heading employee-page-heading">
        <div className="es-heading"><Icon size={25} aria-hidden="true"/><h1>{page.label}</h1></div>
        <button type="button" className="employee-top-refresh" disabled={loading} onClick={reload} aria-label="Refresh services" title="Refresh services">
          <RefreshCw size={19} className={loading ? "employee-refresh-spinning" : ""}/>
        </button>
      </header>

      {page.view === "help-support" && (
        <section className="es-grid es-support-links" aria-label="Support options">
          {SUPPORT_LINKS.map(({ label, description, icon: LinkIcon, path }) => (
            <Link key={path} className="es-card es-support-card" to={path}>
              <LinkIcon size={24} aria-hidden="true"/><h3>{label}</h3><p>{description}</p>
            </Link>
          ))}
        </section>
      )}

      {page.view === "help-support" && <h2 className="es-section-title">Support contacts</h2>}
      <div className="es-toolbar">
        <label className="es-search">
          <Search size={18} aria-hidden="true"/>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${page.label.toLowerCase()}...`} aria-label={`Search ${page.label}`}/>
        </label>
        {!loading && !error && <span>{filtered.length} results</span>}
      </div>

      {loading ? (
        <p className="es-state" role="status">Loading {page.label.toLowerCase()}...</p>
      ) : error ? (
        <div className="es-state es-error" role="alert"><p>{error}</p><button type="button" onClick={reload}>Retry</button></div>
      ) : filtered.length ? (
        <section className="es-grid">
          {filtered.map((item, i) => <ServiceRecord key={item.id ?? i} item={item} view={page.view}/>)}
        </section>
      ) : (
        <p className="es-state">{term ? "No matching results." : page.empty}</p>
      )}

      {page.view === "help-support" && <SupportFAQs />}
    </div>
  );
}
