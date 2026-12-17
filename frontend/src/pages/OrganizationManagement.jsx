import React from "react";
import { Link } from "react-router-dom";

import {
  Building2,
  Layers,
  MapPin,
  ShieldCheck,
  FolderTree,
  ArrowRight,
  ArrowUpRight,
} from "lucide-react";

import "../styles/index.css";

const modules = [
  {
    title: "All Departments",
    description:
      "Create, update and manage organizational departments.",
    path: "/admin/departments",
    icon: Building2,
    color: "purple",
  },
  {
    title: "Sub-Departments",
    description:
      "Manage department-wise organizational subdivisions.",
    path: "/admin/sub-departments",
    icon: Layers,
    color: "blue",
  },
  {
    title: "Site Management",
    description:
      "Manage project sites, locations and offices.",
    path: "/admin/site-management",
    icon: MapPin,
    color: "orange",
  },
  {
    title: "Roles & Permissions",
    description:
      "Manage organizational roles and access permissions.",
    path: "/admin/roles-permissions",
    icon: ShieldCheck,
    color: "green",
  },
];

export  function OrganizationManagement() {
  return (
    <section className="ad-panel om-dashboard-panel">

      <div className="om-section-header">

        <div className="om-heading">

          <span className="om-heading-icon">
            <FolderTree size={24} />
          </span>

          <div>
            <h2>Organization Management</h2>

            <p>
              Manage RPPL organizational structure
              and access controls
            </p>
          </div>

        </div>

        <span className="om-admin-badge">
          <ShieldCheck size={15} />
          Admin Only
        </span>

      </div>

      <div className="om-module-grid">

        {modules.map((module) => {

          const Icon = module.icon;

          return (
            <Link
              key={module.path}
              to={module.path}
              className={`om-module-card ${module.color}`}
            >

              <div className="om-module-top">

                <span className="om-module-icon">
                  <Icon size={26} />
                </span>

                <ArrowUpRight size={19} />

              </div>

              <h3>{module.title}</h3>

              <p>{module.description}</p>

              <div className="om-module-footer">

                <span>Manage</span>

                <ArrowRight size={17} />

              </div>

            </Link>
          );
        })}

      </div>

    </section>
  );
}