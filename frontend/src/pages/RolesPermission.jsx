import React from "react";
import OrganizationManager from "./OrganizationManager.jsx";
import ORGANIZATION_CONFIG from "./OrganizationSettings.js";

export default function RolesPermissions() {
  return (
    <OrganizationManager
      key="roles"
      config={ORGANIZATION_CONFIG.roles}
    />
  );
}