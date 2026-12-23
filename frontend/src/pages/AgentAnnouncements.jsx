import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  CalendarDays,
  Megaphone,
  X,
  Eye,
  Clock,
  RotateCcw,
} from "lucide-react";

import {
  ResourceHeader,
  ResourceSearch,
  ResourceState,
  formatResourceDate,
  isAgentResourceUser,
  normalizeResource,
  useResources,
} from "./AgentKnowledgeBase";

import "./AgentAnnouncements.css";

// ============================================================
// ANNOUNCEMENT TYPES
// ============================================================

const TONES = {
  critical: "critical",
  warning: "warning",
  maintenance: "maintenance",
  information: "info",
  info: "info",
};

function getTone(type) {
  return TONES[
    String(type || "").trim().toLowerCase()
  ] || "info";
}

// ============================================================
// NORMALIZE VALUE
// ============================================================

function normalizeValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// ============================================================
// NORMALIZE DATE
// ============================================================

function normalizeDate(value) {
  if (!value) return "";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value).trim()
    : date.toISOString();
}

// ============================================================
// REMOVE DUPLICATE ANNOUNCEMENTS
// ============================================================

function removeDuplicateAnnouncements(items) {
  if (!Array.isArray(items)) return [];

  const seenIds = new Set();
  const seenCodes = new Set();
  const seenContent = new Set();

  const unique = [];

  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const id = String(item.id ?? "").trim();

    const code = normalizeValue(
      item.announcement_code
    );

    const contentKey = JSON.stringify([
      normalizeValue(item.title),
      normalizeValue(item.description),
      getTone(item.announcement_type),
      normalizeDate(item.start_at),
      normalizeDate(item.end_at),
    ]);

    const duplicate =
      (id && seenIds.has(id)) ||
      (code && seenCodes.has(code)) ||
      seenContent.has(contentKey);

    if (id) seenIds.add(id);
    if (code) seenCodes.add(code);

    seenContent.add(contentKey);

    if (duplicate) continue;

    unique.push({
      ...item,

      resourceKey: id
        ? `id-${id}`
        : code
          ? `code-${code}`
          : `content-${contentKey}`,
    });
  }

  return unique;
}

// ============================================================
// FORMAT ANNOUNCEMENT DATE
// ============================================================

function displayDate(value) {
  if (!value) return "Not specified";

  return `${formatResourceDate(value)} IST`;
}

// ============================================================
// AGENT ANNOUNCEMENTS
// ============================================================

export default function AgentAnnouncements({ user }) {
  const allowed = isAgentResourceUser(user);

  const {
    items,
    loading,
    error,
    reload,
  } = useResources(
    "/agent/announcements",
    allowed,
    user?.id
  );

  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [openedId, setOpenedId] = useState(null);

  const readerRef = useRef(null);

  // ==========================================================
  // UNIQUE ANNOUNCEMENTS
  // ==========================================================

  const uniqueItems = useMemo(() => {
    return removeDuplicateAnnouncements(items);
  }, [items]);

  // ==========================================================
  // UNIQUE ANNOUNCEMENT TYPES
  // ==========================================================

  const types = useMemo(() => {
    const uniqueTypes = new Map();

    uniqueItems.forEach((item) => {
      const label = String(
        item.announcement_type || "Information"
      ).trim();

      const key = getTone(label);

      if (!uniqueTypes.has(key)) {
        uniqueTypes.set(key, label);
      }
    });

    return Array.from(uniqueTypes.entries())
      .map(([value, label]) => ({
        value,
        label,
      }))
      .sort((a, b) =>
        a.label.localeCompare(b.label)
      );
  }, [uniqueItems]);

  // ==========================================================
  // FILTER ANNOUNCEMENTS
  // ==========================================================

  const filtered = useMemo(() => {
    const searchValue = normalizeResource(search);

    return uniqueItems.filter((item) => {
      const matchesType =
        !type ||
        getTone(item.announcement_type) === type;

      const searchableText = normalizeResource(
        [
          item.title,
          item.description,
          item.announcement_code,
          item.announcement_type,
        ].join(" ")
      );

      const matchesSearch =
        !searchValue ||
        searchableText.includes(searchValue);

      return matchesType && matchesSearch;
    });
  }, [uniqueItems, search, type]);

  // ==========================================================
  // OPENED ANNOUNCEMENT
  // ==========================================================

  const opened = useMemo(() => {
    return filtered.find(
      (item) => item.resourceKey === openedId
    );
  }, [filtered, openedId]);

  // ==========================================================
  // SCROLL TO OPENED ANNOUNCEMENT
  // ==========================================================

  useEffect(() => {
    if (!openedId || !readerRef.current) return;

    readerRef.current.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [openedId]);

  // ==========================================================
  // RESET WHEN USER CHANGES
  // ==========================================================

  useEffect(() => {
    setSearch("");
    setType("");
    setOpenedId(null);
  }, [user?.id]);

  // ==========================================================
  // RESET FILTERS
  // ==========================================================

  function handleReset() {
    setSearch("");
    setType("");
    setOpenedId(null);
  }

  function handleSearch(value) {
    setSearch(value);
    setOpenedId(null);
  }

  function handleTypeChange(event) {
    setType(event.target.value);
    setOpenedId(null);
  }

  // ==========================================================
  // ACCESS CONTROL
  // ==========================================================

  if (!allowed) {
    return (
      <section className="rsv-page rsv-announcements">
        <div className="rsv-state rsv-error">
          <Megaphone size={24} />

          <strong>Access Restricted</strong>

          <p role="alert">
            Agent access required.
          </p>
        </div>
      </section>
    );
  }

  // ==========================================================
  // PAGE
  // ==========================================================

  return (
    <section className="rsv-page rsv-announcements">

      {/* PAGE HEADER */}

      <ResourceHeader
        title="Announcements"
        description="Active, published updates for your department or assigned SAP module."
        icon={Megaphone}
        loading={loading}
        onRefresh={reload}
      />

      {/* FILTER TOOLBAR */}

      <div className="rsv-toolbar rsv-filters">

        <ResourceSearch
          search={search}
          setSearch={handleSearch}
          placeholder="Search announcements..."
        />

        <select
          value={type}
          aria-label="Announcement type"
          onChange={handleTypeChange}
        >
          <option value="">All Types</option>

          {types.map((item) => (
            <option
              key={item.value}
              value={item.value}
            >
              {item.label}
            </option>
          ))}
        </select>

        <button
          className="rsv-btn rsv-reset-btn"
          type="button"
          onClick={handleReset}
        >
          <RotateCcw size={14} />
          Reset
        </button>

        <span
          className="rsv-count"
          aria-live="polite"
        >
          {filtered.length}{" "}
          {filtered.length === 1
            ? "Announcement"
            : "Announcements"}
        </span>

      </div>

      {/* LOADING / ERROR / EMPTY STATE */}

      <ResourceState
        loading={loading}
        error={error}
        empty={!filtered.length}
        message="No active published announcements match your filters."
        onRetry={reload}
      />

      {/* ANNOUNCEMENTS LIST */}

      {!loading && !error && filtered.length > 0 && (
        <div className="rsv-ann-list">

          {filtered.map((announcement) => {
            const tone = getTone(
              announcement.announcement_type
            );

            const isOpened =
              opened?.resourceKey ===
              announcement.resourceKey;

            const description = String(
              announcement.description || ""
            );

            return (
              <article
                key={announcement.resourceKey}
                ref={isOpened ? readerRef : null}
                className={[
                  "rsv-card",
                  "rsv-ann-item",
                  `rsv-ann-${tone}`,
                  isOpened ? "rsv-ann-expanded" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >

                {/* ANNOUNCEMENT ICON */}

                <span className="rsv-card-icon">
                  <Megaphone size={22} />
                </span>

                {/* ANNOUNCEMENT CONTENT */}

                <div className="rsv-ann-main">

                  <div className="rsv-ann-top">

                    <span className="rsv-tag">
                      {announcement.announcement_type ||
                        "Information"}
                    </span>

                    <small>
                      <CalendarDays size={13} />

                      {displayDate(
                        announcement.start_at
                      )}
                    </small>

                  </div>

                  <h2>
                    {announcement.title ||
                      "Untitled Announcement"}
                  </h2>

                  {/* SHOW CONTENT ONLY ONCE */}

                  {isOpened ? (
                    <div className="rsv-content-text">
                      {description ||
                        "No description available."}
                    </div>
                  ) : (
                    <p className="rsv-preview">
                      {description.slice(0, 240)}

                      {description.length > 240
                        ? "..."
                        : ""}
                    </p>
                  )}

                  {/* ANNOUNCEMENT EXPIRY */}

                  <small className="rsv-ann-expiry">
                    <Clock size={13} />

                    Active until{" "}
                    {displayDate(
                      announcement.end_at
                    )}
                  </small>

                </div>

                {/* VIEW / CLOSE BUTTON */}

                <button
                  type="button"
                  className="rsv-btn rsv-ann-view-btn"
                  aria-expanded={isOpened}
                  onClick={() =>
                    setOpenedId(
                      isOpened
                        ? null
                        : announcement.resourceKey
                    )
                  }
                >
                  {isOpened ? (
                    <>
                      <X size={15} />
                      Close
                    </>
                  ) : (
                    <>
                      <Eye size={15} />
                      View
                    </>
                  )}
                </button>

              </article>
            );
          })}

        </div>
      )}

    </section>
  );
}