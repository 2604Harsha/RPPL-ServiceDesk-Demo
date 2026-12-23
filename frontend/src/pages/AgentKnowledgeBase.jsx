import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, BookOpen, RefreshCw, Search, X } from "lucide-react";
import api from "../api";
import "./AgentKnowledgeBase.css";

export const normalizeResource = (value) => String(value ?? "").trim().toLowerCase();
export const isAgentResourceUser = (user) => normalizeResource(user?.role) === "agent" && user?.is_active !== false;
export const resourceError = (err, fallback = "Unable to load resources. Please try again.") =>
  typeof err?.response?.data?.detail === "string" ? err.response.data.detail : fallback;

export function formatResourceDate(value) {
  if (!value) return "—";
  const raw = String(value);
  const v = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    ? raw.replace(" ", "T") + "Z" : raw;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export function useResources(endpoint, enabled = true, identity = "") {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!enabled) { setItems([]); setLoading(false); return undefined; }
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError(""); setItems([]);
    async function load() {
      try {
        const { data } = await api.get(endpoint, { signal: controller.signal });
        if (!Array.isArray(data?.items)) throw new Error("Unexpected resource response");
        if (active) setItems(data.items);
      } catch (e) {
        if (active && !controller.signal.aborted) { setItems([]); setError(resourceError(e)); }
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; controller.abort(); };
  }, [endpoint, enabled, identity, refresh]);
  return { items, loading, error, reload: () => setRefresh((n) => n + 1) };
}

export function ResourceHeader({ title, description, icon: Icon, loading, onRefresh, children }) {
  return <header className="rsv-header">
    <div><Link to="/dashboard" className="rsv-back"><ArrowLeft size={15}/> Back to dashboard</Link>
      <div className="rsv-title"><span className="rsv-heading-icon"><Icon size={25}/></span>
        <div><h1>{title}</h1><p>{description}</p></div></div></div>
    <div className="rsv-header-actions">{children}
      <button className="rsv-btn" type="button" disabled={loading} onClick={onRefresh}>
        <RefreshCw size={16} className={loading?"rsv-spin":""}/> {loading?"Loading…":"Refresh"}
      </button></div>
  </header>;
}

export function ResourceState({ loading, error, empty, message, onRetry }) {
  if (error) return <div className="rsv-state" role="alert"><AlertCircle size={28}/><strong>Unable to load resources</strong><span>{error}</span><button type="button" className="rsv-btn" onClick={onRetry}>Try again</button></div>;
  if (loading) return <div className="rsv-state" role="status"><RefreshCw size={25} className="rsv-spin"/> Loading resources…</div>;
  if (empty) return <div className="rsv-state" role="status"><BookOpen size={30}/><strong>No resources found</strong><span>{message}</span></div>;
  return null;
}

export function ResourceSearch({ search, setSearch, placeholder }) {
  return <label className="rsv-search"><Search size={18}/><input aria-label={placeholder} placeholder={placeholder} value={search} onChange={(e)=>setSearch(e.target.value)}/></label>;
}

export default function AgentKnowledgeBase({ user }) {
  const allowed = isAgentResourceUser(user);
  const {items, loading, error, reload} = useResources("/agent/knowledge-base", allowed, user?.id);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [openedId, setOpenedId] = useState(null);
  const categories = useMemo(()=>[...new Set(items.map((i)=>i.category).filter(Boolean))].sort(),[items]);
  const filtered = useMemo(()=>items.filter((i)=>
    (!category || i.category===category) && normalizeResource([i.title,i.category,i.article_code,i.content].join(" ")).includes(normalizeResource(search))
  ),[items,category,search]);
  const selected = items.find((i)=>i.id===openedId);
  if (!allowed) return <section className="rsv-page"><div role="alert">Agent access required.</div></section>;
  return <section className="rsv-page rsv-knowledge">
    <ResourceHeader title="Knowledge Base" description="Find published support guides for your workspace." icon={BookOpen} loading={loading} onRefresh={reload}/>
    <div className="rsv-toolbar"><ResourceSearch search={search} setSearch={setSearch} placeholder="Search knowledge articles…"/>
      <select aria-label="Knowledge category" value={category} onChange={(e)=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c)=><option key={c}>{c}</option>)}</select>
      <button className="rsv-btn" type="button" onClick={()=>{setCategory("");setSearch("");setOpenedId(null)}}>Reset</button>
      <span className="rsv-count">{filtered.length} articles</span>
    </div>
    {selected && <article className="rsv-reader" tabIndex={-1}>
      <div className="rsv-reader-heading"><div><span className="rsv-tag">{selected.category || "General"}</span><h2>{selected.title}</h2><small>{selected.article_code} · {formatResourceDate(selected.published_at || selected.updated_at)} IST</small></div>
        <button type="button" className="rsv-btn" aria-label="Close article" onClick={()=>setOpenedId(null)}><X size={18}/></button></div>
      <div className="rsv-content-text">{selected.content}</div>
    </article>}
    <ResourceState loading={loading} error={error} empty={!filtered.length} message="No published articles match your workspace or filters." onRetry={reload}/>
    {!loading && !error && <div className="rsv-grid">{filtered.map((article)=><article className="rsv-card" key={article.id}>
      <div className="rsv-card-top"><span className="rsv-card-icon"><BookOpen size={21}/></span><span className="rsv-tag">{article.category || "General"}</span></div>
      <h2>{article.title}</h2><p className="rsv-preview">{String(article.content || "").slice(0,190)}{String(article.content||"").length>190?"…":""}</p>
      <small>{article.article_code || ""}</small>
      <button type="button" className="rsv-btn rsv-primary" onClick={()=>{setOpenedId(article.id);requestAnimationFrame(()=>document.querySelector(".rsv-reader")?.scrollIntoView({block:"nearest",behavior:"smooth"}));}}>Read Article <ArrowRight size={16}/></button>
    </article>)}</div>}
  </section>;
}
