import React from "react";
import OrganizationManager from "./OrganizationManager.jsx";
import ORGANIZATION_CONFIG from "./OrganizationSettings.js";

export default function SubDepartments() {
  return (
    <OrganizationManager
      key="sub-departments"
      config={ORGANIZATION_CONFIG.subDepartments}
    />
  );
}