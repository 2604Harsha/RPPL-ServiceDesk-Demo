import {
  Building2,
  Layers,
  MapPin,
  ShieldCheck,
} from "lucide-react";

const ORGANIZATION_CONFIG = {
  /* =====================================
     ALL DEPARTMENTS
  ===================================== */

 departments: {
  title: "All Departments",

  singular: "Department",

  description:
    "Create and manage RPPL departments.",

  endpoint: "/admin/departments",

  icon: Building2,

  fields: [
    {
      name: "dept_id",
      label: "Department ID",
      type: "text",
      placeholder: "RPPL-DEPT-001",
      required: true,
      immutable: true,
    },
    {
      name: "name",
      label: "Department Name",
      type: "text",
      placeholder: "Enter department name",
      required: true,
    },
    {
      name: "code",
      label: "Department Code",
      type: "text",
      placeholder: "IT",
      required: true,
      immutable: true,
    },
    {
      name: "email",
      label: "Department Email",
      type: "email",
      placeholder: "itsupport@rithwikprojects.com",
      required: true,
    },
    {
      name: "role_ids",
      label: "Roles",
      type: "multiple",
      source: "/admin/roles",
      required: true,
    },
    {
      name: "is_active",
      label: "Status",
      type: "status",
      required: true,
    },
  ],

  columns: [
    ["dept_id", "Department ID"],
    ["name", "Department Name"],
    ["code", "Department Code"],
    ["email", "Department Email"],
    ["role_ids", "Roles"],
    ["is_active", "Status"],
  ],
},
  /* =====================================
     SUB-DEPARTMENTS
  ===================================== */

  subDepartments: {
    title: "Sub-Departments",
    singular: "Sub-Department",
    description: "Manage department-wise subdivisions.",
    endpoint: "/admin/sub-departments",
    icon: Layers,

    fields: [
      {
        name: "sub_department_id",
        label: "Sub-Department ID",
        type: "text",
        placeholder: "RPPL-SUB-001",
        required: true,
        immutable: true,
      },
      {
        name: "department_id",
        label: "Department",
        type: "select",
        source: "/admin/departments",
        required: true,
      },
      {
        name: "name",
        label: "Sub-Department Name",
        type: "text",
        placeholder: "Enter sub-department name",
        required: true,
      },
      {
        name: "is_active",
        label: "Status",
        type: "status",
        required: true,
      },
    ],

    columns: [
      ["sub_department_id", "Sub-Department ID"],
      ["department_id", "Department"],
      ["name", "Sub-Department Name"],
      ["is_active", "Status"],
    ],
  },

  /* =====================================
     SITE MANAGEMENT
  ===================================== */

  sites: {
    title: "Site Management",
    singular: "Site",
    description: "Manage project sites and office locations.",
    endpoint: "/admin/sites",
    icon: MapPin,

    fields: [
      {
        name: "site_id",
        label: "Site ID",
        type: "text",
        placeholder: "RPPL-SITE-001",
        required: true,
        immutable: true,
      },
      {
        name: "name",
        label: "Site Name",
        type: "text",
        placeholder: "Enter site name",
        required: true,
      },
      {
        name: "location",
        label: "Site Location",
        type: "text",
        placeholder: "Enter site location",
        required: true,
      },
      {
        name: "site_type",
        label: "Site Type",
        type: "select",
        required: true,

        options: [
          { id: "Head Office", name: "Head Office" },
          { id: "Project Site", name: "Project Site" },
          { id: "Regional Office", name: "Regional Office" },
          { id: "Branch Office", name: "Branch Office" },
          { id: "Warehouse", name: "Warehouse" },
        ],
      },
      {
        name: "is_active",
        label: "Status",
        type: "status",
        required: true,
      },
    ],

    columns: [
      ["site_id", "Site ID"],
      ["name", "Site Name"],
      ["location", "Location"],
      ["site_type", "Site Type"],
      ["is_active", "Status"],
    ],
  },

  /* =====================================
     ROLES AND PERMISSIONS
  ===================================== */

  roles: {
    title: "Roles & Permissions",
    singular: "Role",
    description: "Manage roles and access permissions.",
    endpoint: "/admin/roles",
    icon: ShieldCheck,

    fields: [
      {
        name: "role_id",
        label: "Role ID",
        type: "text",
        placeholder: "RPPL-ROLE-001",
        required: true,
        immutable: true,
      },
      {
        name: "name",
        label: "Role Name",
        type: "text",
        placeholder: "Enter role name",
        required: true,
      },
      {
        name: "permission_ids",
        label: "Permissions",
        type: "multiple",
        source: "/admin/permissions",
        required: true,
      },
      {
        name: "is_active",
        label: "Status",
        type: "status",
        required: true,
      },
    ],

    columns: [
      ["role_id", "Role ID"],
      ["name", "Role Name"],
      ["permission_ids", "Permissions"],
      ["is_active", "Status"],
    ],
  },
};

/* =====================================
   EXPORT CONFIGURATION
===================================== */

export { ORGANIZATION_CONFIG };

export default ORGANIZATION_CONFIG;