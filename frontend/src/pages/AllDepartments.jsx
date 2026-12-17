import React from "react";
import OrganizationManager from "./OrganizationManager.jsx";
import ORGANIZATION_CONFIG from "./OrganizationSettings.js";

export default function AllDepartments() {
  return (
    <OrganizationManager
      key="departments"
      config={ORGANIZATION_CONFIG.departments}
    />
  );
}