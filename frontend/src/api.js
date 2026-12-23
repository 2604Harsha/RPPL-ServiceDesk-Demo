import axios from "axios";

/* =========================================
   API CONFIGURATION
========================================= */

const DEFAULT_TIMEOUT = 30000;
const ATTACHMENT_TIMEOUT = 120000;

const defaultApiUrl = import.meta.env.PROD
  ? "https://rppl-service.onrender.com/api"
  : "http://localhost:8000/api";

const api = axios.create({
  baseURL: (
    import.meta.env.VITE_API_URL?.trim() || defaultApiUrl
  ).replace(/\/+$/, ""),

  timeout: DEFAULT_TIMEOUT,
});

/* =========================================
   REQUEST INTERCEPTOR
========================================= */

api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Allow additional time for attachment uploads
    // and binary downloads.
    const isAttachmentRequest =
      /\/attachments(?:\/|$|\?)/.test(config.url || "");

    if (
      isAttachmentRequest &&
      config.timeout === DEFAULT_TIMEOUT
    ) {
      config.timeout = ATTACHMENT_TIMEOUT;
    }

    return config;
  },

  (error) => Promise.reject(error)
);

/* =========================================
   RESPONSE INTERCEPTOR
========================================= */

api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (
      error.response?.status === 401 &&
      sessionStorage.getItem("token")
    ) {
      sessionStorage.clear();

      if (window.location.pathname !== "/login") {
        window.location.replace("/login");
      }
    }

    return Promise.reject(error);
  }
);

/* =========================================
   API ERROR MESSAGE
========================================= */

export function errorMessage(error) {
  const response = error?.response;
  const detail = response?.data?.detail;
  const status = response?.status;

  // Backend error message
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }

  // FastAPI validation errors
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        const field = Array.isArray(item?.loc)
          ? item.loc
              .filter(
                (part) =>
                  !["body", "query", "path"].includes(part)
              )
              .join(".")
          : "";

        const message = item?.msg || "";

        return message
          ? field
            ? `${field}: ${message}`
            : message
          : "";
      })
      .filter(Boolean);

    if (messages.length) {
      return messages.join(", ");
    }
  }

  // Alternative backend response message
  if (typeof response?.data?.message === "string") {
    return response.data.message;
  }

  // Request timeout
  if (
    error?.code === "ECONNABORTED" ||
    error?.code === "ETIMEDOUT"
  ) {
    return "Request timed out. Please try again.";
  }

  // Network or server connectivity error
  if (error?.request && !response) {
    return "Unable to reach the service desk. Please try again.";
  }

  /* =======================================
     HTTP STATUS ERRORS
  ======================================= */

  switch (status) {
    case 400:
      return "Invalid request. Please check the entered details.";

    case 401:
      return "Session expired or invalid credentials.";

    case 403:
      return "You do not have permission to perform this action.";

    case 404:
      return "The requested record or attachment was not found.";

    case 409:
      return "This record already exists or conflicts with existing data.";

    case 413:
      return "Attachment exceeds the permitted file size.";

    case 415:
      return "Unsupported attachment file type.";

    case 422:
      return "Please check the required fields and selected category.";

    case 429:
      return "Too many requests. Please try again later.";

    case 500:
      return "Internal server error. Please contact the administrator.";

    case 502:
    case 503:
    case 504:
      return "The service desk is temporarily unavailable.";
  }

  // Locally generated validation errors
  if (
    !response &&
    typeof error?.message === "string"
  ) {
    return error.message;
  }

  return "Unable to complete the request.";
}

export default api;