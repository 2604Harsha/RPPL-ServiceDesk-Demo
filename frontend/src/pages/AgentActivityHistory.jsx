import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, CheckCircle, ChevronLeft,
  ChevronRight, ClipboardList, History, MessageSquare, Paperclip,
  RefreshCw, Search, UserCheck,
} from "lucide-react";
import api from "../api";
import "./AgentSLAAlerts.css"; // Shared, scoped performance layout
import "./AgentActivityHistory.css";

const PAGE_SIZE = 20;
const ACTIONS = [
  "Ticket Resolved", "Ticket Reopened", "Ticket Assigned", "Status Updated",
  "Work Note Added", "Attachment Added", "Ticket Updated",
];
const STAT_CARDS = [
  { label: "Total Activities", kind: "", tone: "blue", icon: Activity },
  { label: "Status Updates", kind: "Status Updated", tone: "purple", icon: RefreshCw },
  { label: "Tickets Resolved", kind: "Ticket Resolved", tone: "green", icon: CheckCircle },
  { label: "Work Notes", kind: "Work Note Added", tone: "amber", icon: MessageSquare },
];
const ACTION_STYLE = {
  "Ticket Resolved": [CheckCircle, "green"],
  "Ticket Reopened": [RefreshCw, "orange"],
  "Ticket Assigned": [UserCheck, "blue"],
  "Status Updated": [RefreshCw, "purple"],
  "Work Note Added": [MessageSquare, "amber"],
  "Attachment Added": [Paperclip, "blue"],
  "Ticket Updated": [ClipboardList, "gray"],
};

function toDate(value) {
  if (!value) return null;
  const raw = String(value);
  const iso = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw) &&
    !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw.replace(" ", "T") + "Z" : raw;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateLabel(value) {
  const d = toDate(value);
  return d ? d.toLocaleDateString("en-IN", {
    timeZone:"Asia/Kolkata", weekday:"long", day:"numeric", month:"short", year:"numeric",
  }) : "Date unavailable";
}

function timeLabel(value) {
  const d = toDate(value);
  return d ? d.toLocaleTimeString("en-IN", { timeZone:"Asia/Kolkata", hour:"2-digit", minute:"2-digit" }) : "—";
}

function getError(error) {
  const detail = error?.response?.data?.detail;
  return typeof detail === "string" ? detail : "Unable to load activity history. Please try again.";
}

export default function AgentActivityHistory({ user }) {
  const allowed = String(user?.role || "").trim().toLowerCase() === "agent" && user?.is_active !== false;
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [actor, setActor] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState("");

  const invalidDates = Boolean(from && to && from > to);
  useEffect(() => {
    if (!allowed || invalidDates) {
      setData(null); setLoading(false); return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    // Debounce text/filter edits and cancel obsolete requests.
    const timer = setTimeout(async () => {
      try {
        const {data: result} = await api.get("/agent/activity-history", {
          params: {
            page, limit: PAGE_SIZE,
            search: search.trim() || undefined,
            activity_type: kind || undefined,
            actor, from_date: from || undefined, to_date: to || undefined,
          },
          signal: controller.signal,
        });
        if (!active) return;
        if (!Array.isArray(result?.items) || !result?.summary) throw new Error("Unexpected response");
        setData(result);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(getError(err));
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [allowed, user?.id, invalidDates, search, kind, actor, from, to, page, refresh]);

  function change(setter, value) { setter(value); setPage(1); }
  function reset() {
    setSearch(""); setKind(""); setActor("all"); setFrom(""); setTo(""); setPage(1);
  }

  const items = data?.items || [];
  const currentPage = Number(data?.page) || 1;
  const pageCount = Math.max(1, Math.ceil((data?.total || 0) / PAGE_SIZE));
  const start = (currentPage - 1) * PAGE_SIZE;

  if (!allowed) return <section className="apv-page"><div className="apv-state" role="alert">Agent access required.</div></section>;

  return (
    <section className="apv-page aah-page" aria-label="Agent activity history">
      <header className="apv-header">
        <div>
          <Link to="/dashboard" className="apv-back"><ArrowLeft size={15}/> Back to dashboard</Link>
          <div className="apv-title">
            <span className="apv-heading-icon aah-heading-icon"><History size={24}/></span>
            <div><h1>Activity History</h1><p>Review recorded activity on your currently assigned tickets.</p></div>
          </div>
        </div>
        <div className="apv-refresh">
          <button type="button" className="apv-btn" disabled={loading || invalidDates} onClick={()=>setRefresh((n)=>n+1)}>
            <RefreshCw size={16} className={loading?"apv-spin":""}/> {loading?"Loading…":"Refresh"}
          </button>
          {data?.generated_at && <small>Updated {timeLabel(data.generated_at)} IST</small>}
        </div>
      </header>

      <section className="apv-stats" aria-label="Activity summary">
        {STAT_CARDS.map(({label,kind: filter,tone,icon:Icon}) => (
          <button key={label} type="button" aria-pressed={kind===filter}
            className={`apv-stat apv-tone-${tone}${kind===filter?" apv-stat-selected":""}`}
            onClick={()=>change(setKind,kind===filter?"":filter)}>
            <div><span>{label}</span><strong>{data ? data.summary[filter || "total"] ?? 0 : "—"}</strong></div>
            <span className="apv-stat-icon"><Icon size={21}/></span>
          </button>
        ))}
      </section>

      <section className="apv-panel" aria-busy={loading}>
        <div className="apv-panel-heading">
          <div><h2>Ticket activity timeline</h2><p>Most recent events first · All times in IST</p></div>
          {data && <span className="apv-count">{data.total} activities</span>}
        </div>
        <div className="apv-filters aah-filters">
          <label className="apv-search"><Search size={17}/>
            <input aria-label="Search activity" maxLength={100} placeholder="Search ticket ID, subject or remarks…" value={search}
              onChange={(e)=>change(setSearch,e.target.value)}/>
          </label>
          <select aria-label="Activity type" value={kind} onChange={(e)=>change(setKind,e.target.value)}>
            <option value="">All activity types</option>{ACTIONS.map((a)=><option key={a}>{a}</option>)}
          </select>
          <select aria-label="Actor" value={actor} onChange={(e)=>change(setActor,e.target.value)}>
            <option value="all">All actors</option><option value="mine">My actions</option><option value="others">Other actors</option>
          </select>
          <button className="apv-btn" type="button" onClick={reset}>Reset</button>
        </div>
        <div className="aah-date-filters">
          <label>From date <input type="date" value={from} onChange={(e)=>change(setFrom,e.target.value)}/></label>
          <label>To date <input type="date" value={to} onChange={(e)=>change(setTo,e.target.value)}/></label>
        </div>

        {invalidDates ? (
          <div className="apv-state" role="alert"><AlertCircle size={26}/><strong>Invalid date range</strong><span>From date must not be later than To date.</span></div>
        ) : error ? (
          <div className="apv-state" role="alert"><AlertCircle size={28}/><strong>Unable to load activity</strong><span>{error}</span>
            <button type="button" className="apv-btn" onClick={()=>setRefresh((n)=>n+1)}>Try again</button></div>
        ) : loading ? (
          <div className="apv-state" role="status"><RefreshCw className="apv-spin" size={26}/> Loading activity history…</div>
        ) : !items.length ? (
          <div className="apv-state" role="status"><History size={30}/><strong>No recorded activities found</strong><span>Try changing your filters or date range.</span>
            <button className="apv-btn" type="button" onClick={reset}>Clear filters</button></div>
        ) : (
          <>
            <div className="aah-timeline">
              {items.map((item,index)=>{
                const [Icon,tone] = ACTION_STYLE[item.activity_type] || [Activity,"gray"];
                const date = dateLabel(item.created_at);
                const showDate = index===0 || date!==dateLabel(items[index-1]?.created_at);
                const changed = item.old_status && item.new_status && item.old_status!==item.new_status;
                return (
                  <React.Fragment key={item.id}>
                    {showDate && <h3 className="aah-date-heading">{date}</h3>}
                    <article className="aah-event">
                      <span className={`aah-event-icon apv-tone-${tone}`}><Icon size={19}/></span>
                      <div className="aah-event-body">
                        <div className="aah-event-top">
                          <strong>{item.activity_type || "Ticket Updated"}</strong>
                          <span className="aah-time">{timeLabel(item.created_at)}</span>
                        </div>
                        <div className="aah-ticket-title">
                          <Link to={`/tickets/${item.ticket_id}`}>{item.ticket_number || `#${item.ticket_id}`}</Link>
                          <span>{item.subject || "Untitled ticket"}</span>
                        </div>
                        {changed && <div className="aah-transition"><span className="apv-badge apv-tone-gray">{item.old_status}</span><ArrowRight size={14}/><span className="apv-badge apv-tone-blue">{item.new_status}</span></div>}
                        {item.remarks && <p className="aah-remarks">{item.remarks}</p>}
                        <div className="aah-event-bottom"><span>By: {item.actor || "Unknown"}</span><Link to={`/tickets/${item.ticket_id}`}>View ticket <ArrowRight size={14}/></Link></div>
                      </div>
                    </article>
                  </React.Fragment>
                );
              })}
            </div>
            <footer className="apv-pagination">
              <span>Showing {start+1}–{start+items.length} of {data.total}</span>
              <div><button type="button" className="apv-btn" aria-label="Previous page" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={17}/></button>
                <span>Page {currentPage} of {pageCount}</span>
                <button type="button" className="apv-btn" aria-label="Next page" disabled={currentPage>=pageCount} onClick={()=>setPage(currentPage+1)}><ChevronRight size={17}/></button></div>
            </footer>
          </>
        )}
      </section>
      <aside className="apv-notice"><History size={19}/><p>Shows existing ticket history records. Generic updates are not counted as work notes or attachment events unless the record explicitly identifies them.</p></aside>
    </section>
  );
}
