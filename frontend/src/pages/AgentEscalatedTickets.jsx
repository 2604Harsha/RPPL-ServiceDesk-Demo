import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  Ticket,
} from "lucide-react";
import api from "../api";
import "./AgentEscalatedTickets.css";

const PAGE_SIZE = 10;
const PRIORITIES = ["Critical", "High", "Medium", "Low"];
const LEVELS = [1, 2, 3];

const normalize = (value) => String(value ?? "").trim().toLowerCase();

function levelOf(ticket) {
  const value = String(ticket?.escalation_level ?? "")
    .trim().toUpperCase().replace(/^LEVEL\s*/, "").replace(/^L/, "");
  const level = Number(value);
  return LEVELS.includes(level) ? level : null;
}

function dateFrom(value) {
  if (!value) return null;
  // FastAPI may serialize a naive UTC datetime without a timezone suffix.
  const raw = String(value);
  const iso = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw)
    && !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    ? raw.replace(" ", "T") + "Z" : raw;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  const date = dateFrom(value);
  return date ? date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }) : "—";
}

function durationSince(value, reference) {
  const start = dateFrom(value);
  const now = dateFrom(reference);
  if (!start || !now || start > now) return "—";
  const minutes = Math.floor((now.getTime() - start.getTime()) / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return days + "d " + hours + "h";
  if (hours) return hours + "h " + rest + "m";
  return rest + "m";
}

function recipientFor(level) {
  return ({
    1: "Assigned agent",
    2: "Department manager",
    3: "Admin + manager",
  })[level] || "—";
}

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail;
  if (error?.response?.status === 403) return "You do not have agent access to escalated tickets.";
  return typeof detail === "string" ? detail : "Could not load your escalated tickets. Please try again.";
}

function StatCard({ label, value, selected, tone, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      className={`aet-stat aet-stat--${tone}${selected ? " aet-stat--selected" : ""}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span className="aet-stat-label">{label}</span>
      <span className="aet-stat-icon"><Icon size={20} aria-hidden="true" /></span>
      <strong>{value}</strong>
    </button>
  );
}

export default function AgentEscalatedTickets({ user }) {
  const allowed = normalize(user?.role) === "agent" && user?.is_active !== false;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!allowed) return undefined;
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const { data: result } = await api.get("/agent/escalated-tickets", {
          signal: controller.signal,
        });
        if (!active) return;
        if (!Array.isArray(result?.escalated_tickets)) {
          throw new Error("Unexpected escalation response");
        }
        setData(result);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        // Do not continue displaying old data after a failed or forbidden request.
        setData(null);
        setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [allowed, user?.id, refresh]);

  const tickets = useMemo(() => data?.escalated_tickets ?? [], [data]);
  const counts = useMemo(() => {
    const result = { total: tickets.length, 1: 0, 2: 0, 3: 0 };
    tickets.forEach((ticket) => {
      const current = levelOf(ticket);
      if (current) result[current] += 1;
    });
    return result;
  }, [tickets]);

  const statuses = useMemo(() => [...new Set(tickets
    .map((ticket) => ticket.status).filter(Boolean))].sort(), [tickets]);

  const filtered = useMemo(() => {
    const query = normalize(search);
    return tickets.filter((ticket) => {
      const haystack = [
        ticket.ticket_number, ticket.subject, ticket.category,
        ticket.requester_name, ticket.escalation_reason,
      ].map(normalize).join(" ");
      return (!query || haystack.includes(query))
        && (!priority || normalize(ticket.priority) === normalize(priority))
        && (!level || String(levelOf(ticket)) === level)
        && (!status || normalize(ticket.status) === normalize(status));
    });
  }, [tickets, search, priority, level, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const displayed = filtered.slice(start, start + PAGE_SIZE);
  const changeFilter = (setter, value) => { setter(value); setPage(1); };

  function resetFilters() {
    setSearch("");
    setPriority("");
    setLevel("");
    setStatus("");
    setPage(1);
  }

  if (!allowed) {
    return <section className="aet-page"><div className="aet-state" role="alert">Agent access required.</div></section>;
  }

  return (
    <section className="aet-page" aria-label="Agent escalated tickets">
      <header className="aet-header">
        <div>
          <Link className="aet-back" to="/dashboard"><ArrowLeft size={16} /> Back to dashboard</Link>
          <div className="aet-title-row">
            <span className="aet-heading-icon"><Siren size={23} aria-hidden="true" /></span>
            <div>
              <h1>Escalated Tickets</h1>
              <p>Monitor escalations and resolve tickets assigned to you.</p>
            </div>
          </div>
        </div>
        <div className="aet-refresh">
          <button type="button" className="aet-btn" disabled={loading} onClick={() => setRefresh((n) => n + 1)}>
            <RefreshCw size={17} className={loading ? "aet-spin" : ""} aria-hidden="true" />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          {data?.generated_at && <small>Updated {formatDate(data.generated_at)} IST</small>}
        </div>
      </header>

      <section className="aet-stats" aria-label="Escalation summary">
        <StatCard label="Total Escalated" value={data ? counts.total : "—"} selected={!level} tone="total"
          icon={Ticket} onClick={() => changeFilter(setLevel, "")} />
        <StatCard label="Level 1" value={data ? counts[1] : "—"} selected={level === "1"} tone="l1"
          icon={Clock} onClick={() => changeFilter(setLevel, "1")} />
        <StatCard label="Level 2" value={data ? counts[2] : "—"} selected={level === "2"} tone="l2"
          icon={AlertCircle} onClick={() => changeFilter(setLevel, "2")} />
        <StatCard label="Level 3" value={data ? counts[3] : "—"} selected={level === "3"} tone="l3"
          icon={ShieldAlert} onClick={() => changeFilter(setLevel, "3")} />
      </section>

      <section className="aet-panel" aria-busy={loading}>
        <div className="aet-panel-header">
          <div><h2>My escalated tickets</h2><p>Highest currently applicable level per ticket.</p></div>
          {data && <span className="aet-count">{filtered.length} tickets</span>}
        </div>
        <div className="aet-filters">
          <label className="aet-search">
            <Search size={18} aria-hidden="true" />
            <input aria-label="Search escalated tickets" placeholder="Search ticket ID, subject or requester…" value={search}
              onChange={(e) => changeFilter(setSearch, e.target.value)} />
          </label>
          <select aria-label="Filter by priority" value={priority} onChange={(e) => changeFilter(setPriority, e.target.value)}>
            <option value="">All priorities</option>
            {PRIORITIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by escalation level" value={level} onChange={(e) => changeFilter(setLevel, e.target.value)}>
            <option value="">All levels</option>
            {LEVELS.map((item) => <option key={item} value={String(item)}>Level {item}</option>)}
          </select>
          <select aria-label="Filter by status" value={status} onChange={(e) => changeFilter(setStatus, e.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <button type="button" className="aet-btn aet-reset" onClick={resetFilters}>Reset</button>
        </div>

        {error ? (
          <div className="aet-state aet-error" role="alert">
            <AlertCircle size={28} /><strong>Unable to load tickets</strong><span>{error}</span>
            <button type="button" className="aet-btn" onClick={() => setRefresh((n) => n + 1)}>Try again</button>
          </div>
        ) : loading && !data ? (
          <div className="aet-state" role="status"><RefreshCw className="aet-spin" size={25} /><span>Loading escalated tickets…</span></div>
        ) : filtered.length === 0 ? (
          <div className="aet-state" role="status">
            <Ticket size={30} />
            <strong>{tickets.length ? "No matching tickets" : "No active escalations"}</strong>
            <span>{tickets.length ? "Try changing your filters." : "Your assigned tickets have no currently applicable escalation."}</span>
            {tickets.length > 0 && <button type="button" className="aet-btn" onClick={resetFilters}>Clear filters</button>}
          </div>
        ) : (
          <>
            <div className="aet-table-wrap">
              <table className="aet-table">
                <thead><tr>
                  <th scope="col">Ticket / subject</th><th scope="col">Priority</th><th scope="col">Status</th>
                  <th scope="col">Escalation</th><th scope="col">Reason</th><th scope="col">Eligible since (IST)</th>
                  <th scope="col">Action</th>
                </tr></thead>
                <tbody>
                  {displayed.map((ticket) => {
                    const current = levelOf(ticket);
                    const tone = PRIORITIES.map(normalize).includes(normalize(ticket.priority)) ? normalize(ticket.priority) : "other";
                    return (
                      <tr key={ticket.id}>
                        <td className="aet-ticket-cell">
                          <Link className="aet-ticket-id" to={`/tickets/${ticket.id}`}>{ticket.ticket_number || `#${ticket.id}`}</Link>
                          <strong className="aet-subject">{ticket.subject || "Untitled ticket"}</strong>
                          {ticket.category && <small>{ticket.category}</small>}
                          {ticket.requester_name && <small>Requester: {ticket.requester_name}</small>}
                        </td>
                        <td><span className={`aet-badge aet-priority--${tone}`}>{ticket.priority || "—"}</span></td>
                        <td><span className="aet-badge aet-status">{ticket.status || "—"}</span></td>
                        <td>
                          <span className={`aet-badge aet-level--${current || "unknown"}`}>{current ? `Level ${current}` : "—"}</span>
                          <small className="aet-recipient">Target: {recipientFor(current)}</small>
                        </td>
                        <td className="aet-reason">{ticket.escalation_reason || "Escalation rule triggered"}</td>
                        <td>
                          <strong className="aet-duration">{durationSince(ticket.escalated_at, data?.generated_at)}</strong>
                          <small className="aet-date">{formatDate(ticket.escalated_at)}</small>
                        </td>
                        <td>
                          <Link className="aet-view" to={`/tickets/${ticket.id}`} aria-label={`View ticket ${ticket.ticket_number || ticket.id}`}>
                            <Eye size={16} aria-hidden="true" /> View <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <footer className="aet-pagination">
              <span>Showing {start + 1}–{start + displayed.length} of {filtered.length}</span>
              <div>
                <button type="button" className="aet-btn" disabled={currentPage <= 1} aria-label="Previous page" onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>
                <span>Page {currentPage} of {pageCount}</span>
                <button type="button" className="aet-btn" disabled={currentPage >= pageCount} aria-label="Next page" onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button>
              </div>
            </footer>
          </>
        )}
      </section>

      <aside className="aet-guidance">
        <AlertCircle size={19} aria-hidden="true" />
        <p><strong>Notification targets:</strong> Level 1 – agent only · Level 2 – manager only · Level 3 – admin and manager only.
          The list shows all current levels on your assigned tickets, regardless of which role receives the notification.</p>
      </aside>
    </section>
  );
}
