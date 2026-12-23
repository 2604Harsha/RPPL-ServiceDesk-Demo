import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  RefreshCw,
  Search,
  Star,
  MessageSquare,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  AlertCircle,
} from "lucide-react";

import api from "../api";

import "../styles/index.css";

const PAGE_SIZE = 20;

// ============================================================
// RATING HELPERS
// ============================================================

function ratingLabel(value) {
  switch (Number(value)) {
    case 5:
      return "Excellent";
    case 4:
      return "Good";
    case 3:
      return "Average";
    case 2:
      return "Poor";
    case 1:
      return "Very Poor";
    default:
      return "Not Rated";
  }
}

function RatingStars({ rating }) {
  const value = Math.min(
    5,
    Math.max(0, Number(rating) || 0)
  );

  return (
    <div
      className="fr-stars"
      aria-label={`${value} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={15}
          className={
            star <= value
              ? "fr-star-filled"
              : "fr-star-empty"
          }
        />
      ))}
    </div>
  );
}

// ============================================================
// RESOLUTION BADGE
// ============================================================

function ResolutionBadge({ value }) {
  if (value === true) {
    return (
      <span className="fr-badge fr-resolved">
        <CheckCircle2 size={13} />
        Resolved
      </span>
    );
  }

  if (value === false) {
    return (
      <span className="fr-badge fr-not-resolved">
        <XCircle size={13} />
        Not Resolved
      </span>
    );
  }

  return (
    <span className="fr-badge fr-unknown">
      Not Specified
    </span>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function FeedbackResults() {
  const [page, setPage] = useState(1);
  const [refreshCount, setRefreshCount] = useState(0);

  const [result, setResult] = useState(null);

  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [resolutionFilter, setResolutionFilter] =
    useState("all");

  const requestKey = `${refreshCount}`;

  // ==========================================================
  // FETCH FEEDBACK
  // ==========================================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadFeedback() {
      try {
        const { data } = await api.get(
          "/feedback-results",
          {
            params: {
              page: 1,
              limit: PAGE_SIZE,
            },
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (
          !Array.isArray(data?.items) ||
          !(data.page_size > 0)
        ) {
          throw new Error(
            "The feedback API returned an unexpected response."
          );
        }

        const items = [...data.items];

        const totalPages = Math.max(
          1,
          Math.ceil(data.total / data.page_size)
        );

        // Fetch remaining pages so filters search all feedback.
        for (
          let nextPage = 2;
          nextPage <= totalPages;
          nextPage++
        ) {
          const response = await api.get(
            "/feedback-results",
            {
              params: {
                page: nextPage,
                limit: PAGE_SIZE,
              },
              signal: controller.signal,
            }
          );

          if (controller.signal.aborted) return;

          if (!Array.isArray(response.data?.items)) {
            throw new Error(
              "Unable to load all feedback responses."
            );
          }

          items.push(...response.data.items);
        }

        // Prevent duplicate feedback rows.
        const uniqueItems = Array.from(
          new Map(
            items.map((item) => [item.id, item])
          ).values()
        );

        setResult({
          key: requestKey,
          data: {
            ...data,
            items: uniqueItems,
          },
        });

        setPage(1);
      } catch (error) {
        if (controller.signal.aborted) return;

        const status = error.response?.status;
        const detail = error.response?.data?.detail;

        let message =
          "Unable to load feedback. Please try again.";

        if (status === 404) {
          message =
            "The backend could not find GET /api/feedback-results.";
        } else if (typeof detail === "string") {
          message = detail;
        } else if (error.message) {
          message = error.message;
        }

        setResult({
          key: requestKey,
          error: message,
        });
      }
    }

    loadFeedback();

    return () => controller.abort();
  }, [requestKey]);

  const current =
    result?.key === requestKey ? result : null;

  const data = current?.data;
  const loading = current === null;

  // ==========================================================
  // SEARCH AND FILTERS
  // ==========================================================

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return (data?.items || []).filter((item) => {
      const searchableText = [
        item.ticket_number,
        item.subject,
        item.comments,
        ratingLabel(item.rating),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !keyword || searchableText.includes(keyword);

      const matchesRating =
        ratingFilter === "all" ||
        (
          item.rating != null &&
          Number(item.rating) === Number(ratingFilter)
        );

      const matchesResolution =
        resolutionFilter === "all" ||
        (
          resolutionFilter === "resolved" &&
          item.issue_resolved === true
        ) ||
        (
          resolutionFilter === "not-resolved" &&
          item.issue_resolved === false
        ) ||
        (
          resolutionFilter === "unknown" &&
          item.issue_resolved == null
        );

      return (
        matchesSearch &&
        matchesRating &&
        matchesResolution
      );
    });
  }, [
    data,
    search,
    ratingFilter,
    resolutionFilter,
  ]);

  // ==========================================================
  // PAGINATION
  // ==========================================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / PAGE_SIZE)
  );

  const currentPage = Math.min(page, totalPages);

  const startIndex =
    (currentPage - 1) * PAGE_SIZE;

  const visibleItems = filteredItems.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  // ==========================================================
  // STATISTICS
  // ==========================================================

  const totalFeedback = data?.total || 0;

  const averageRating =
    data?.average_rating != null
      ? Number(data.average_rating)
      : null;

  const hasFilters =
    search !== "" ||
    ratingFilter !== "all" ||
    resolutionFilter !== "all";

  function clearFilters() {
    setSearch("");
    setRatingFilter("all");
    setResolutionFilter("all");
    setPage(1);
  }

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <section className="feedback-results fr-page">

      {/* PAGE HEADER */}

      <div className="fr-page-header">
        <div>
          <h1>Ticket Feedback</h1>

          <p>
            Monitor employee satisfaction and ticket
            resolution feedback.
          </p>
        </div>

        <button
          type="button"
          className="fr-refresh-btn"
          disabled={loading}
          onClick={() =>
            setRefreshCount((value) => value + 1)
          }
        >
          <RefreshCw
            size={16}
            className={loading ? "fr-spinning" : ""}
          />

          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {/* SUMMARY CARDS */}

      <div className="fr-summary-grid">

        <div className="fr-summary-card">
          <div className="fr-summary-content">
            <span>Total Feedback</span>

            <h2>
              {loading || current?.error
                ? "—"
                : totalFeedback}
            </h2>

            <small>Employee responses</small>
          </div>

          <div className="fr-summary-icon fr-purple-icon">
            <MessageSquare size={23} />
          </div>
        </div>

        <div className="fr-summary-card">
          <div className="fr-summary-content">
            <span>Average Rating</span>

            <h2>
              {averageRating != null
                ? `${averageRating.toFixed(2)}/5`
                : "—"}
            </h2>

            <RatingStars rating={averageRating} />
          </div>

          <div className="fr-summary-icon fr-yellow-icon">
            <Star size={24} />
          </div>
        </div>

      </div>

      {/* MAIN PANEL */}

      <div className="fr-panel">

        {/* SEARCH AND FILTER TOOLBAR */}

        <div className="fr-toolbar">

          <div className="fr-filter-group">

            <div className="fr-search-box">
              <Search size={17} />

              <input
                type="search"
                placeholder="Search ticket ID, subject..."
                aria-label="Search feedback"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className="fr-select"
              aria-label="Filter by rating"
              value={ratingFilter}
              onChange={(event) => {
                setRatingFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Ratings</option>
              <option value="5">5 Stars - Excellent</option>
              <option value="4">4 Stars - Good</option>
              <option value="3">3 Stars - Average</option>
              <option value="2">2 Stars - Poor</option>
              <option value="1">1 Star - Very Poor</option>
            </select>

            <select
              className="fr-select"
              aria-label="Filter by resolution"
              value={resolutionFilter}
              onChange={(event) => {
                setResolutionFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">
                All Resolutions
              </option>

              <option value="resolved">
                Resolved
              </option>

              <option value="not-resolved">
                Not Resolved
              </option>

              <option value="unknown">
                Not Specified
              </option>
            </select>

            {hasFilters && (
              <button
                type="button"
                className="fr-clear-btn"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            )}

          </div>

          <span className="fr-response-count">
            {loading
              ? "Loading..."
              : `${filteredItems.length} Responses`}
          </span>

        </div>

        {/* LOADING */}

        {loading ? (
          <div className="fr-empty-state" role="status">
            <RefreshCw
              size={30}
              className="fr-spinning"
            />

            <h3>Loading Feedback</h3>
            <p>Please wait...</p>
          </div>

        ) : current?.error ? (

          <div className="fr-empty-state" role="alert">
            <AlertCircle size={36} />

            <h3>Unable to Load Feedback</h3>
            <p>{current.error}</p>

            <button
              type="button"
              className="fr-refresh-btn"
              onClick={() =>
                setRefreshCount((value) => value + 1)
              }
            >
              Try Again
            </button>
          </div>

        ) : visibleItems.length === 0 ? (

          <div className="fr-empty-state">
            <Inbox size={40} />

            <h3>No Feedback Found</h3>

            <p>
              {hasFilters
                ? "Try changing your search or filters."
                : "No employee feedback has been submitted yet."}
            </p>

            {hasFilters && (
              <button
                type="button"
                className="fr-clear-btn"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>

        ) : (

          <>
            {/* FEEDBACK TABLE */}

            <div className="fr-table-wrapper">
              <table className="fr-table">

                <thead>
                  <tr>
                    <th scope="col">Ticket ID</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Employee Rating</th>
                    <th scope="col">Resolution</th>
                    <th scope="col">Employee Comments</th>
                  </tr>
                </thead>

                <tbody>
                  {visibleItems.map((item) => (
                    <tr key={item.id}>

                      <td>
                        <Link
                          className="fr-ticket-link"
                          to={`/tickets/${item.ticket_id}`}
                        >
                          {item.ticket_number}
                        </Link>
                      </td>

                      <td>
                        <span className="fr-subject">
                          {item.subject || "—"}
                        </span>
                      </td>

                      <td>
                        <div className="fr-rating-cell">

                          <RatingStars
                            rating={item.rating}
                          />

                          <span className="fr-rating-text">
                            {item.rating == null
                              ? "Not Rated"
                              : `${item.rating}/5 - ${ratingLabel(
                                  item.rating
                                )}`}
                          </span>

                        </div>
                      </td>

                      <td>
                        <ResolutionBadge
                          value={item.issue_resolved}
                        />
                      </td>

                      <td>
                        <div className="fr-comments">
                          {item.comments?.trim() || (
                            <span className="fr-no-comments">
                              No comments provided
                            </span>
                          )}
                        </div>
                      </td>

                    </tr>
                  ))}
                </tbody>

              </table>
            </div>

            {/* PAGINATION */}

            <div className="fr-pagination">

              <span className="fr-pagination-info">
                Showing {startIndex + 1}–
                {Math.min(
                  startIndex + PAGE_SIZE,
                  filteredItems.length
                )}{" "}
                of {filteredItems.length} responses
              </span>

              <div className="fr-pagination-controls">

                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    setPage(currentPage - 1)
                  }
                >
                  <ChevronLeft size={17} />
                </button>

                <span className="fr-active-page">
                  {currentPage}
                </span>

                <span className="fr-page-total">
                  of {totalPages}
                </span>

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setPage(currentPage + 1)
                  }
                >
                  <ChevronRight size={17} />
                </button>

              </div>

            </div>
          </>
        )}

      </div>
    </section>
  );
}