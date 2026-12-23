import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, ArrowLeft, ArrowRight, CheckCircle, ChevronLeft,
  ChevronRight, Clock, Eye, PauseCircle, RefreshCw, Search, Ticket, Timer,
} from "lucide-react";
import api from "../api";
import "./AgentSLAAlerts.css";

const PAGE_SIZE = 10;
const PRIORITIES = ["Critical", "High", "Medium", "Low"];
const STATES = ["Within SLA", "Due Soon", "Breached", "Paused"];
const SUMMARY = [
  { label: "Within SLA", key: "within_sla", tone: "green", icon: CheckCircle },
  { label: "Due Soon", key: "due_soon", tone: "amber", icon: Timer },
  { label: "Breached", key: "breached", tone: "red", icon: AlertCircle },
  { label: "Paused", key: "paused", tone: "gray", icon: PauseCircle },
];

const norm = (value) => String(value ?? "").trim().toLowerCase();

function formatDate(value) {
  if (!value) return "—";
  const text = String(value);
  const utc = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text)
    && !/(Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text.replace(" ", "T") + "Z" : text;
  const date = new Date(utc);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "2-digit", month: "short",
    year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function minutesText(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const min = Math.max(0, Math.ceil(Number(value)));
  const h = Math.floor(min / 60);
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}

function timeText(ticket) {
  if (ticket.sla_status === "Breached") {
    return ticket.overdue_minutes == null
      ? "Breached" : ticket.overdue_minutes === 0
      ? "Target reached" : `${minutesText(ticket.overdue_minutes)} overdue`;
  }
  if (ticket.sla_status === "Paused") return "Clock paused";
  return ticket.remaining_minutes == null
    ? "—" : `${minutesText(ticket.remaining_minutes)} remaining`;
}

function message(error) {
  const detail = error?.response?.data?.detail;
  return typeof detail === "string" ? detail : "Unable to load SLA alerts. Please try again.";
}

export default function AgentSLAAlerts({ user }) {
  const allowed = norm(user?.role) === "agent" && user?.is_active !== false;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!allowed) return undefined;
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const { data: result } = await api.get("/agent/sla-alerts", { signal: controller.signal });
        if (!active) return;
        if (!Array.isArray(result?.items) || !result?.summary) throw new Error("Invalid SLA response");
        setData(result);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setData(null);
        setError(message(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; controller.abort(); };
  }, [allowed, user?.id, refresh]);

  const tickets = useMemo(() => data?.items ?? [], [data]);
  const filtered = useMemo(() => tickets.filter((t) => {
    const query = norm(search);
    return (!query || norm(`${t.ticket_number ?? ""} ${t.subject ?? ""}`).includes(query))
      && (!priority || norm(t.priority) === norm(priority))
      && (!state || t.sla_status === state);
  }), [tickets, search, priority, state]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const displayed = filtered.slice(start, start + PAGE_SIZE);

  function change(setter, value) { setter(value); setPage(1); }
  function reset() { setSearch(""); setPriority(""); setState(""); setPage(1); }

  if (!allowed) return <section className="apv-page"><div className="apv-state" role="alert">Agent access required.</div></section>;

  return (
    <section className="apv-page asa-page" aria-label="Agent SLA alerts">
      <header className="apv-header">
        <div>
          <Link className="apv-back" to="/dashboard"><ArrowLeft size={15} /> Back to dashboard</Link>
          <div className="apv-title">
            <span className="apv-heading-icon"><Timer size={24} /></span>
            <div><h1>SLA Alerts</h1><p>Monitor resolution deadlines for your assigned tickets.</p></div>
          </div>
        </div>
        <div className="apv-refresh">
          <button className="apv-btn" type="button" disabled={loading} onClick={() => setRefresh((n) => n + 1)}>
            <RefreshCw size={16} className={loading ? "apv-spin" : ""} /> {loading ? "Refreshing…" : "Refresh"}
          </button>
          {data?.generated_at && <small>Updated {formatDate(data.generated_at)} IST</small>}
        </div>
      </header>

      <section className="apv-stats" aria-label="SLA summary">
        {SUMMARY.map(({ label, key, tone, icon: Icon }) => (
          <button type="button" key={key} aria-pressed={state === label}
            className={`apv-stat apv-tone-${tone}${state === label ? " apv-stat-selected" : ""}`}
            onClick={() => change(setState, state === label ? "" : label)}>
            <div><span>{label}</span><strong>{data ? data.summary[key] ?? 0 : "—"}</strong></div>
            <span className="apv-stat-icon"><Icon size={21} /></span>
          </button>
        ))}
      </section>

      {data && (data.summary.breached > 0 || data.summary.due_soon > 0) && (
        <aside className="apv-notice apv-notice-warning">
          <AlertCircle size={20} /><div><strong>Tickets require attention</strong>
            <p>{data.summary.breached} breached · {data.summary.due_soon} due soon</p>
          </div>
          <button type="button" className="apv-btn" onClick={() => change(setState, data.summary.breached ? "Breached" : "Due Soon")}>Review</button>
        </aside>
      )}

      <section className="apv-panel" aria-busy={loading}>
        <div className="apv-panel-heading">
          <div><h2>My ticket SLA status</h2><p>Active tickets with an initialized resolution SLA clock.</p></div>
          {data && <span className="apv-count">{filtered.length} tickets</span>}
        </div>
        <div className="apv-filters">
          <label className="apv-search"><Search size={17} />
            <input aria-label="Search SLA tickets" placeholder="Search ticket ID or subject…" value={search}
              onChange={(e) => change(setSearch, e.target.value)} />
          </label>
          <select value={priority} aria-label="Filter priority" onChange={(e) => change(setPriority, e.target.value)}>
            <option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select value={state} aria-label="Filter SLA status" onChange={(e) => change(setState, e.target.value)}>
            <option value="">All SLA statuses</option>{STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="apv-btn" type="button" onClick={reset}>Reset</button>
        </div>

        {error ? (
          <div className="apv-state" role="alert"><AlertCircle size={28} /><strong>Unable to load SLA alerts</strong><span>{error}</span>
            <button type="button" className="apv-btn" onClick={() => setRefresh((n) => n + 1)}>Try again</button>
          </div>
        ) : loading && !data ? (
          <div className="apv-state" role="status"><RefreshCw size={26} className="apv-spin" /> Loading SLA alerts…</div>
        ) : !filtered.length ? (
          <div className="apv-state" role="status"><Ticket size={30} /><strong>{tickets.length ? "No matching tickets" : "No active SLA tickets"}</strong>
            <span>{tickets.length ? "Change the selected filters." : "Your active assigned tickets with an initialized SLA will appear here."}</span>
            {!!tickets.length && <button className="apv-btn" type="button" onClick={reset}>Clear filters</button>}
          </div>
        ) : (
          <>
            <div className="apv-table-wrap">
              <table className="apv-table asa-table">
                <thead><tr>
                  <th>Ticket / subject</th><th>Priority</th><th>Ticket status</th><th>SLA progress</th>
                  <th>Deadline (IST)</th><th>SLA time</th><th>Action</th>
                </tr></thead>
                <tbody>{displayed.map((t) => {
                  const tone = SUMMARY.find((s) => s.label === t.sla_status)?.tone || "gray";
                  const pct = t.sla_percentage == null ? null : Math.max(0, Number(t.sla_percentage));
                  const validPct = pct != null && Number.isFinite(pct);
                  const priorityTone = ({ critical:"red", high:"orange", medium:"amber", low:"green" })[norm(t.priority)] || "gray";
                  return (
                    <tr key={t.id}>
                      <td className="apv-ticket"><Link to={`/tickets/${t.id}`}>{t.ticket_number || `#${t.id}`}</Link><strong>{t.subject || "Untitled ticket"}</strong></td>
                      <td><span className={`apv-badge apv-tone-${priorityTone}`}>{t.priority || "—"}</span></td>
                      <td><span className="apv-badge apv-tone-blue">{t.status || "—"}</span></td>
                      <td className={`asa-progress apv-tone-${tone}`}>
                        <span className="apv-badge">{t.sla_status}</span>
                        {validPct && <><div className="asa-track" role="progressbar" aria-label="SLA consumed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}><i style={{width:`${Math.min(100,pct)}%`}} /></div><small>{pct.toFixed(1)}% consumed</small></>}
                      </td>
                      <td>{formatDate(t.sla_deadline)}{t.sla_paused && t.sla_status !== "Breached" && <small className="apv-muted">Estimated while paused</small>}</td>
                      <td className={`asa-time apv-tone-${tone}`}><strong>{timeText(t)}</strong>{t.sla_paused && t.sla_status === "Breached" && <small className="apv-muted">Clock paused</small>}</td>
                      <td><Link className="apv-view" to={`/tickets/${t.id}`} aria-label={`View ticket ${t.ticket_number || t.id}`}><Eye size={15} /> View <ArrowRight size={13} /></Link></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            <footer className="apv-pagination">
              <span>Showing {start+1}–{start+displayed.length} of {filtered.length}</span>
              <div><button type="button" aria-label="Previous page" className="apv-btn" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={17}/></button>
                <span>Page {currentPage} of {pageCount}</span>
                <button type="button" aria-label="Next page" className="apv-btn" disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}><ChevronRight size={17}/></button></div>
            </footer>
          </>
        )}
      </section>
      <aside className="apv-notice">
        <Clock size={19}/><div><p>SLA time uses the configured ticket clock, including business hours and pauses. Due Soon means at least 75% of resolution SLA consumed.</p>
          {data?.summary.not_started > 0 && <p>{data.summary.not_started} active assigned ticket(s) do not have an initialized SLA clock and are excluded above.</p>}</div>
      </aside>
    </section>
  );
}
