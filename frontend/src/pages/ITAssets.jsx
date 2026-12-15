
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useSearchParams,
} from "react-router-dom";

import { Database } from "lucide-react";

import * as XLSX from "xlsx";

import api, { errorMessage } from "../api";

import "../pages/ITAssets.css";

/* =========================================
   ASSET FIELDS
========================================= */

const FIELDS = [
  ["employee_id", "Employee ID"],
  ["name", "Name"],
  ["mail", "Mail"],
  ["asset", "Asset"],
  ["site", "Site Name"],
  ["department", "Department"],
  ["role", "Role"],
];

/* =========================================
   EXISTING PDF ASSET TYPES
========================================= */

const EXISTING_ASSET_TYPES = [
  "Laptops",
  "Desktops / Server",
  "Printers",
  "Copier",
  "Plotter",
  "Televisions",
  "UPS (3 KVA above)",
  "Biometric",
  "Conference Mic/Speaker",
  "Conference Camera",
  "NVR",
  "PTZ Cameras",
  "EPBX",
];

/* =========================================
   EXISTING PDF ASSET COUNTS
========================================= */

const EXISTING_ASSET_COUNTS = {
  "Head Office": [
    168, 72, 29, 8, 1, 25, 2, 8, 2, 4, 3, 0, 1,
  ],

  "RVNL - RPL": [
    25, 53, 18, 4, 0, 4, 62, 0, 4, 0, 0, 5, 31,
  ],

  "RVNL - PMC": [
    11, 8, 7, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],

  "Dhaulasidh": [
    15, 22, 10, 1, 1, 8, 1, 8, 1, 1, 2, 5, 1,
  ],

  "Sunni Dam": [
    15, 18, 5, 1, 0, 6, 1, 5, 2, 1, 1, 4, 1,
  ],

  "UP Water Works": [
    9, 7, 1, 2, 0, 0, 1, 0, 2, 0, 0, 2, 2,
  ],

  "RMBR": [
    3, 17, 3, 1, 0, 4, 3, 4, 1, 1, 1, 6, 0,
  ],

  "Bihar Road Work": [
    2, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0,
  ],

  "CBCMPL": [
    35, 51, 25, 2, 1, 10, 1, 18, 1, 1, 4, 4, 1,
  ],

  "CMR House": [
    4, 8, 4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],

  "Gandhi Sagar Project": [
    8, 17, 4, 1, 0, 2, 0, 3, 1, 1, 0, 0, 0,
  ],

  "Shyolar Dam Project": [
    1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 5,
  ],

  "Kasheli": [
    11, 23, 5, 2, 0, 1, 0, 2, 1, 2, 2, 0, 0,
  ],

  "Kalyan Ring Road": [
    16, 14, 5, 1, 0, 1, 1, 3, 1, 1, 2, 6, 0,
  ],

  "KTLR Project": [
    23, 47, 8, 3, 0, 5, 0, 6, 2, 2, 3, 2, 0,
  ],

  "KTLR Project (PMC)": [
    9, 8, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0,
  ],

  "Dongri Project": [
    4, 7, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0,
  ],

  "Gandikota PSP": [
    17, 16, 1, 1, 0, 3, 2, 2, 2, 1, 1, 9, 0,
  ],

  "Tarali": [
    9, 5, 3, 1, 0, 3, 0, 1, 2, 1, 1, 0, 0,
  ],

  "RR Jets": [
    6, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],

  "Kuppam": [
    0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 3, 0, 0,
  ],

  "Kadiri": [
    1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],

  "Future City - FCR": [
    5, 11, 2, 1, 0, 1, 0, 2, 0, 0, 0, 0, 0,
  ],

  "K-Ride - Bangalore": [
    11, 18, 1, 0, 0, 1, 1, 3, 0, 0, 1, 0, 0,
  ],

  "Kosi Cana - Bihar": [
    5, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],

  "Tokisud": [
    3, 6, 2, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0,
  ],

  "Anakapalli": [
    1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
};

const EXISTING_SITES = Object.keys(
  EXISTING_ASSET_COUNTS
);

/* =========================================
   IT SUPPORT PERMISSION
========================================= */

export function isITSupport(user) {
  return [
    user?.department_code,
    user?.department,
  ].some((value) => {
    const department = String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/[-_\s]+/g, " ");

    return (
      department === "it" ||
      department === "it support"
    );
  });
}

export function canManageITAssets(user) {
  return Boolean(
    user?.role &&
    user.role !== "employee" &&
    user.is_active !== false &&
    isITSupport(user)
  );
}

/* =========================================
   NORMALIZE SITE AND ASSET NAMES
========================================= */

function normalizeName(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeAsset(value) {
  const name = normalizeName(value);

  const aliases = {
    laptop: "laptops",
    laptops: "laptops",

    desktop: "desktopsserver",
    desktops: "desktopsserver",
    server: "desktopsserver",
    desktopsserver: "desktopsserver",

    printer: "printers",
    printers: "printers",
    prineters: "printers",

    copier: "copier",
    copiers: "copier",

    plotter: "plotter",
    plotters: "plotter",

    television: "televisions",
    televisions: "televisions",
    tv: "televisions",

    ups3kvaabove: "ups3kvaabove",

    biometric: "biometric",
    biomateric: "biometric",
    biometrics: "biometric",

    conferencemicspeaker: "conferencemicspeaker",

    conferencecamera: "conferencecamera",
    conferencecameras: "conferencecamera",

    nvr: "nvr",

    ptz: "ptzcameras",
    ptzcamera: "ptzcameras",
    ptzcameras: "ptzcameras",

    epbx: "epbx",
    epabx: "epbx",
  };

  return aliases[name] || name;
}

/* =========================================
   REMOVE DUPLICATE SITE AND ASSET NAMES
========================================= */

function uniqueNames(values, normalize) {
  const result = new Map();

  for (const value of values) {
    const key = normalize(value);

    if (key && !result.has(key)) {
      result.set(key, value);
    }
  }

  return Array.from(result.values());
}

/* =========================================
   GROUP KEY
========================================= */

function groupKey(site, asset) {
  return JSON.stringify([
    site == null ? null : normalizeName(site),
    asset == null ? null : normalizeAsset(asset),
  ]);
}

/* =========================================
   GET EXISTING PDF COUNT
========================================= */

function getExistingCount(site, asset) {
  const siteName = EXISTING_SITES.find(
    (name) =>
      normalizeName(name) === normalizeName(site)
  );

  const assetIndex = EXISTING_ASSET_TYPES.findIndex(
    (type) =>
      normalizeAsset(type) === normalizeAsset(asset)
  );

  if (!siteName || assetIndex === -1) {
    return 0;
  }

  return (
    EXISTING_ASSET_COUNTS[siteName][assetIndex] || 0
  );
}

/* =========================================
   ERROR HANDLING
========================================= */

function assetError(err) {
  const detail = err.response?.data?.detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = item.loc
          ?.filter((part) => part !== "body")
          .join(".");

        return field
          ? `${field}: ${item.msg}`
          : item.msg;
      })
      .join(" · ");
  }

  return errorMessage(err);
}

/* =========================================
   EXCEL FILE NAME
========================================= */

function safeFileName(value) {
  return (
    String(value || "")
      .trim()
      .replace(/[^a-z0-9_-]+/gi, "_")
      .replace(/^_+|_+$/g, "") || "All"
  );
}

/* =========================================
   MAIN IT ASSETS COMPONENT
========================================= */

export default function ITAssets({
  readOnly = false,
}) {
  const [params, setParams] = useSearchParams();

  const showRegister =
    readOnly || params.get("view") === "register";

  const [data, setData] = useState(null);

  const [loadAttempt, setLoadAttempt] = useState(0);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const [busy, setBusy] = useState("");

  const [file, setFile] = useState(null);

  const [selection, setSelection] = useState(null);

  const pending = useRef(false);

  const dialog = useRef(null);

  /* =====================================
     LOAD ASSET DATA
  ===================================== */

  useEffect(() => {
    const controller = new AbortController();

    setError("");

    async function load() {
      try {
        const response = await api.get("/it-assets", {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setData(response.data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(assetError(err));
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [loadAttempt]);

  /* =====================================
     OPEN ASSET DETAILS DIALOG
  ===================================== */

  useEffect(() => {
    if (
      selection &&
      dialog.current &&
      !dialog.current.open
    ) {
      dialog.current.showModal();
    }
  }, [selection]);

  /* =====================================
     GROUP DATABASE ASSET RECORDS
  ===================================== */

  const groups = useMemo(() => {
    const result = new Map();

    for (const row of data?.records || []) {
      const keys = [
        groupKey(row.site, row.asset),
        groupKey(row.site, null),
        groupKey(null, row.asset),
        groupKey(null, null),
      ];

      for (const key of new Set(keys)) {
        if (!result.has(key)) {
          result.set(key, []);
        }

        result.get(key).push(row);
      }
    }

    return result;
  }, [data]);

  /* =====================================
     REGISTER SITE NAMES
  ===================================== */

  const registerSites = useMemo(() => {
    return uniqueNames(
      [
        ...EXISTING_SITES,
        ...(data?.sites || []),
        ...(data?.records || []).map(
          (row) => row.site
        ),
      ],
      normalizeName
    );
  }, [data]);

  /* =====================================
     REGISTER ASSET TYPES
  ===================================== */

 const registerTypes = useMemo(() => {
  return uniqueNames(
    [
      ...EXISTING_ASSET_TYPES,
      ...(data?.types || []),
      ...(data?.records || []).map(
        (row) => row.asset
      ),
    ],
    normalizeAsset
  );
}, [data]);

  /* =====================================
     CALCULATE DISPLAY COUNTS

     Existing PDF count is the baseline.

     Uploaded records are considered details
     of the existing inventory.
  ===================================== */

  const displayCounts = useMemo(() => {
    const result = new Map();

    function addCount(site, asset, count) {
      const key = groupKey(site, asset);

      result.set(
        key,
        (result.get(key) || 0) + count
      );
    }

    for (const site of registerSites) {
      for (const asset of registerTypes) {
        const existingCount = getExistingCount(
          site,
          asset
        );

        const databaseCount = (
          groups.get(groupKey(site, asset)) || []
        ).length;

        const count = Math.max(
          existingCount,
          databaseCount
        );

        addCount(site, asset, count);

        addCount(site, null, count);

        addCount(null, asset, count);

        addCount(null, null, count);
      }
    }

    return result;
  }, [
    registerSites,
    registerTypes,
    groups,
  ]);

  /* =====================================
     GET DISPLAY COUNT
  ===================================== */

  function getDisplayCount(site, asset) {
    return (
      displayCounts.get(groupKey(site, asset)) || 0
    );
  }

  /* =====================================
     SELECTED ASSET RECORDS
  ===================================== */

  const selectedRows = selection
    ? groups.get(
        groupKey(selection.site, selection.asset)
      ) || []
    : [];

  const selectedCount = selection
    ? getDisplayCount(
        selection.site,
        selection.asset
      )
    : 0;

  const pendingDetailsCount = Math.max(
    0,
    selectedCount - selectedRows.length
  );

  /* =====================================
     SAVE ASSET OR UPLOAD EXCEL
  ===================================== */

  async function save(event, mode) {
    event.preventDefault();

    if (readOnly || pending.current) return;

    const form = event.currentTarget;

    const upload = mode === "upload";

    if (upload && !file) {
      setError("Choose an Excel workbook.");

      return;
    }

    const body = new FormData(form);

    pending.current = true;

    setBusy(mode);

    setError("");

    setNotice("");

    try {
      const response = upload
        ? await api.post(
            "/it-assets/import",
            body
          )
        : await api.post(
            "/it-assets",
            Object.fromEntries(body)
          );

      const added = upload
        ? response.data.records
        : [response.data];

      setData((previous) => ({
        ...previous,
        records: [
          ...added,
          ...(previous?.records || []),
        ],
      }));

      setNotice(
        upload
          ? `${added.length} asset record(s) imported.`
          : `${added[0].asset} added to ${added[0].site}.`
      );

      form.reset();

      setFile(null);

      setParams({
        view: "register",
      });
    } catch (err) {
      setError(assetError(err));
    } finally {
      pending.current = false;

      setBusy("");
    }
  }

  /* =====================================
     RENDER CLICKABLE ASSET COUNT
  ===================================== */

  function renderCount(site, asset) {
    const count = getDisplayCount(site, asset);

    if (!count) {
      return (
        <span className="asset-zero-count">
          0
        </span>
      );
    }

    return (
      <button
        type="button"
        className="asset-count"
        aria-label={`${site || "All sites"}, ${
          asset || "All assets"
        }, ${count} assets`}
        onClick={() => {
          setError("");

          setSelection({
            site,
            asset,
          });
        }}
      >
        {count}
      </button>
    );
  }

  /* =====================================
     EXPORT SELECTED RECORDS TO EXCEL
  ===================================== */

  function exportSelectedRows() {
    if (!selectedRows.length) {
      return;
    }

    const exportData = selectedRows.map(
      (row, index) => ({
        "Sl. No.": index + 1,
        "Employee ID": row.employee_id || "",
        "Name": row.name || row.username || "",
        "Mail": row.mail || "",
        "Asset": row.asset || "",
        "Site Name": row.site || "",
        "Department": row.department || "",
        "Role": row.role || "",
        "Issue Date": row.issue_date || "",
      })
    );

    const worksheet =
      XLSX.utils.json_to_sheet(exportData);

    worksheet["!cols"] = [
      { wch: 10 },
      { wch: 18 },
      { wch: 25 },
      { wch: 30 },
      { wch: 20 },
      { wch: 22 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Asset Details"
    );

    const siteName = safeFileName(
      selection?.site
    );

    const assetName = safeFileName(
      selection?.asset
    );

    XLSX.writeFile(
      workbook,
      `IT_Assets_${siteName}_${assetName}.xlsx`
    );
  }

  /* =====================================
     LOADING AND ERROR SCREEN
  ===================================== */

  if (!data) {
    return (
      <section className="agent-panel it-assets">
        <h2>IT Assets</h2>

        {error ? (
          <>
            <p
              className="asset-error"
              role="alert"
            >
              {error}
            </p>

            <button
              type="button"
              className="asset-action"
              onClick={() =>
                setLoadAttempt((n) => n + 1)
              }
            >
              Retry
            </button>
          </>
        ) : (
          <p>Loading asset register…</p>
        )}
      </section>
    );
  }

  /* =====================================
     MAIN PAGE
  ===================================== */

  return (
    <section className="agent-panel it-assets">

      {/* PAGE HEADER */}

      <header className="asset-heading">
        <h2>
          {showRegister
            ? "IT Asset Register"
            : "IT Assets"}
        </h2>

        {/* HIDE CREATE AND UPLOAD IN READ-ONLY VIEW */}

        {!readOnly && (
          <Link
            className="asset-link"
            to={
              showRegister
                ? "/it-assets"
                : "/it-assets?view=register"
            }
            onClick={() => {
              setError("");

              setNotice("");

              setFile(null);
            }}
          >
            {showRegister
              ? "Create or upload assets"
              : "View asset register"}
          </Link>
        )}
      </header>

      {/* ERROR MESSAGE */}

      {error && (
        <p
          className="asset-error"
          role="alert"
        >
          {error}
        </p>
      )}

      {!showRegister ? (

        /* =================================
           CREATE ASSET AND EXCEL UPLOAD
        ================================= */

        <div className="asset-entry-grid">

          {/* CREATE ASSET */}

          <section className="asset-box">
            <h3>Create Asset</h3>

            <form
              className="asset-form"
              onSubmit={(event) =>
                save(event, "create")
              }
            >
              {FIELDS.map(([key, label]) => (
                <label key={key}>
                  {label}

                  {key === "asset" ||
                  key === "site" ? (
                    <select
                      name={key}
                      required
                      defaultValue=""
                    >
                      <option
                        value=""
                        disabled
                      >
                        Select {label.toLowerCase()}
                      </option>

                      {(key === "site"
                        ? data.sites || []
                        : data.types || []
                      ).map((option) => (
                        <option
                          key={option}
                          value={option}
                        >
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      name={key}
                      type={
                        key === "mail"
                          ? "email"
                          : "text"
                      }
                      required
                      maxLength={
                        key === "mail"
                          ? 254
                          : 120
                      }
                    />
                  )}
                </label>
              ))}

              <div className="asset-form-actions">
                <button
                  type="submit"
                  className="asset-action"
                  disabled={Boolean(busy)}
                >
                  {busy === "create"
                    ? "Creating…"
                    : "Create"}
                </button>
              </div>
            </form>
          </section>

          {/* EXCEL UPLOAD */}

          <section className="asset-box">
            <h3>Excel Upload</h3>

            <p>
              Use one row per asset in the first
              worksheet. Use the site and asset names
              shown in the dropdowns.
            </p>

            <p>
              Required headers, in any order
            </p>

            <code>
              employee_id, name, mail, asset, site,
              department, role
            </code>

            {/* DOWNLOAD DEMO EXCEL */}

            <div className="asset-demo-section">
              <a
                href="/Asset%20Data.xlsx"
                download="Asset_Data_Demo.xlsx"
                className="asset-action asset-demo-download"
              >
                <span aria-hidden="true">
                  ↓
                </span>

                Download Demo Excel
              </a>

              <p className="asset-demo-note">
                Download the sample Excel template
                before uploading asset records.
              </p>
            </div>

            {/* UPLOAD EXCEL */}

            <form
              className="asset-upload"
              onSubmit={(event) =>
                save(event, "upload")
              }
            >
              <label>
                Excel workbook (.xlsx)

                <input
                  type="file"
                  name="file"
                  accept=".xlsx"
                  required
                  onChange={(event) => {
                    setFile(
                      event.target.files[0] || null
                    );

                    setError("");
                  }}
                />
              </label>

              <button
                type="submit"
                className="asset-action"
                disabled={
                  Boolean(busy) || !file
                }
              >
                {busy === "upload"
                  ? "Uploading…"
                  : "Upload Excel"}
              </button>
            </form>
          </section>

        </div>

      ) : (

        /* =================================
           IT ASSET ABSTRACT REGISTER
        ================================= */

        <>

          {/* SUCCESS MESSAGE */}

          {notice && (
            <p role="status">
              {notice}
            </p>
          )}

          {/* ASSET SUMMARY CARDS */}

          <div className="asset-register-summary">

            <div className="asset-register-card">
              <span>Total Sites</span>

              <strong>
                {registerSites.length}
              </strong>
            </div>

            <div className="asset-register-card">
              <span>Total Asset Types</span>

              <strong>
                {registerTypes.length}
              </strong>
            </div>

            <div className="asset-register-card">
              <span>Total Assets</span>

              <strong>
                {getDisplayCount(null, null)}
              </strong>
            </div>

            <div className="asset-register-card">
              <span>Available Asset Details</span>

              <strong>
                {(data.records || []).length}
              </strong>
            </div>

          </div>

          {/* ASSET ABSTRACT TABLE */}

          <div
            className="asset-scroll"
            tabIndex={0}
            aria-label="Asset counts by site"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    Sl. No.
                  </th>

                  <th scope="col">
                    Site Name
                  </th>

                  {registerTypes.map((type) => (
                    <th
                      scope="col"
                      key={type}
                    >
                      {type}
                    </th>
                  ))}

                  <th scope="col">
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>
                {registerSites.map(
                  (site, index) => (
                    <tr key={site}>

                      <td>
                        {index + 1}
                      </td>

                      <th scope="row">
                        {site}
                      </th>

                      {registerTypes.map((type) => (
                        <td key={type}>
                          {renderCount(site, type)}
                        </td>
                      ))}

                      <td className="asset-total-cell">
                        {renderCount(site, null)}
                      </td>

                    </tr>
                  )
                )}
              </tbody>

              <tfoot>
                <tr>
                  <th
                    colSpan={2}
                    scope="row"
                  >
                    Total
                  </th>

                  {registerTypes.map((type) => (
                    <td key={type}>
                      {renderCount(null, type)}
                    </td>
                  ))}

                  <td className="asset-grand-total">
                    {renderCount(null, null)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

        </>

      )}

      {/* =================================
          ASSET DETAILS POPUP
      ================================= */}

      <dialog
        ref={dialog}
        className="asset-dialog"
        aria-labelledby="asset-detail-title"
        onClose={() => setSelection(null)}
      >

        {/* POPUP HEADER */}

        <header className="asset-heading asset-dialog-heading">

          <h3 id="asset-detail-title">
            {selection?.site || "All sites"}

            {" · "}

            {selection?.asset || "All assets"}

            {" "}

            ({selectedCount})
          </h3>

          <div className="asset-dialog-actions">

            {/* EXPORT EXCEL */}

            <button
              type="button"
              className="asset-action asset-export-btn"
              onClick={exportSelectedRows}
              disabled={!selectedRows.length}
            >
              <span aria-hidden="true">
                ↓
              </span>

              Export Excel
            </button>

            {/* CLOSE BUTTON */}

            <button
              type="button"
              className="asset-close-btn"
              onClick={() =>
                dialog.current?.close()
              }
            >
              Close
            </button>

          </div>

        </header>

        {/* =================================
            NO ASSET DETAILS AVAILABLE
        ================================= */}

        {!selectedRows.length ? (

          <div className="asset-empty-wrapper">

            <div className="asset-empty-card">

              <div className="asset-empty-icon">
                <Database
                  size={38}
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>

              <h3>
                Data will be available soon
              </h3>

              <p>
                Asset details have not been
                uploaded yet.
              </p>

              <div className="asset-empty-count">

                <span>
                  Total Existing Assets
                </span>

                <strong>
                  {selectedCount}
                </strong>

              </div>

            </div>

          </div>

        ) : (

          /* =================================
             AVAILABLE ASSET DETAILS
          ================================= */

          <>

            {/* DETAILS SUMMARY */}

            <div className="asset-details-summary">

              <div className="asset-summary-item">
                <span>Total Assets</span>

                <strong>
                  {selectedCount}
                </strong>
              </div>

              <div className="asset-summary-item">
                <span>Available Details</span>

                <strong>
                  {selectedRows.length}
                </strong>
              </div>

              <div className="asset-summary-item">
                <span>Pending Details</span>

                <strong>
                  {pendingDetailsCount}
                </strong>
              </div>

            </div>

            {/* PENDING DETAILS MESSAGE */}

            {pendingDetailsCount > 0 && (
              <div className="asset-pending-message">
                Details for the remaining{" "}
                {pendingDetailsCount} asset(s)
                will be available soon.
              </div>
            )}

            {/* ASSET DETAILS TABLE */}

            <div className="asset-scroll">

              <table>

                <thead>
                  <tr>

                    <th>Sl. No.</th>

                    {FIELDS.map(([key, label]) => (
                      <th key={key}>
                        {label}
                      </th>
                    ))}

                    <th>Issue Date</th>

                  </tr>
                </thead>

                <tbody>

                  {selectedRows.map(
                    (row, index) => (
                      <tr key={row.id}>

                        <td>
                          {index + 1}
                        </td>

                        {FIELDS.map(([key]) => (
                          <td key={key}>
                            {key === "name"
                              ? row.name ||
                                row.username ||
                                "—"
                              : row[key] || "—"}
                          </td>
                        ))}

                        <td>
                          {row.issue_date || "—"}
                        </td>

                      </tr>
                    )
                  )}

                </tbody>

              </table>

            </div>

          </>

        )}

      </dialog>

    </section>
  );
}
